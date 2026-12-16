// Apple Calendar on this Mac, for the crew's main session.
// It talks to the Mac's own calendar store (EventKit). Nothing goes over the network.
//
//   swift apple-calendar.swift calendars
//   swift apple-calendar.swift list [--days 7] [--calendar NAME]
//   swift apple-calendar.swift search "text" [--past 365] [--ahead 365] [--calendar NAME]
//   swift apple-calendar.swift add --title T --start "YYYY-MM-DD HH:mm" [--minutes 60] [--calendar NAME]
//                                  [--location L] [--notes N] [--reminders 48,24,1] [--repeat weekly] [--all-day]
//   swift apple-calendar.swift change --match "title contains" --on YYYY-MM-DD [--at HH:mm] [--calendar NAME]
//                                  [--title T] [--start "YYYY-MM-DD HH:mm"] [--minutes N] [--location L]
//                                  [--notes N] [--reminders 48,24,1 | none] [--future]
//   swift apple-calendar.swift remove --match "title contains" --on YYYY-MM-DD [--at HH:mm] [--calendar NAME] [--future]
//
// The first word decides what it does. "calendars", "list" and "search" only read.
// "add", "change" and "remove" change the calendar, and the crew's guard asks the person before each one.
// "--reminders" is hours before the start. "--future" means this event and the later ones of a repeating event.
// "change" and "remove" act only when exactly one event matches; otherwise they list what they found and stop.

import EventKit
import Foundation

func fail(_ message: String, code: Int32 = 1) -> Never {
    print(message)
    exit(code)
}

func makeFormatter(_ pattern: String) -> DateFormatter {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone.current
    f.dateFormat = pattern
    return f
}

// The answer to "may this program use the calendar", set from the system's callback.
final class Answer: @unchecked Sendable { var granted = false }

func requestAccess(_ store: EKEventStore) -> Bool {
    let answer = Answer()
    let done = DispatchSemaphore(value: 0)
    if #available(macOS 14.0, *) {
        store.requestFullAccessToEvents { granted, _ in
            answer.granted = granted
            done.signal()
        }
    } else {
        store.requestAccess(to: .event) { granted, _ in
            answer.granted = granted
            done.signal()
        }
    }
    done.wait()
    return answer.granted
}

final class Tool {
    let verb: String
    var flags: [String: String] = [:]
    var positional: [String] = []
    let store = EKEventStore()
    let calendar = Calendar.current
    let dayTime = makeFormatter("yyyy-MM-dd HH:mm")
    let dayOnly = makeFormatter("yyyy-MM-dd")
    let timeOnly = makeFormatter("HH:mm")
    var allCalendars: [EKCalendar] = []

    init(arguments: [String]) {
        verb = arguments.first ?? "help"
        let switches: Set<String> = ["--all-day", "--future"]
        var index = 1
        while index < arguments.count {
            let word = arguments[index]
            if switches.contains(word) {
                flags[word] = "yes"
            } else if word.hasPrefix("--") {
                guard index + 1 < arguments.count else { fail("Missing a value after \(word).") }
                flags[word] = arguments[index + 1]
                index += 1
            } else {
                positional.append(word)
            }
            index += 1
        }
    }

    // ---------- small helpers

    func flag(_ name: String) -> String? { flags["--" + name] }

    func number(_ name: String, _ fallback: Int) -> Int {
        guard let text = flag(name) else { return fallback }
        guard let value = Int(text), value >= 0 else { fail("--\(name) must be a whole number, not \"\(text)\".") }
        return value
    }

    func parseStart(_ text: String, allDay: Bool) -> Date {
        if let d = dayTime.date(from: text) { return d }
        if allDay, let d = dayOnly.date(from: text) { return d }
        fail("Could not read the date \"\(text)\". Write it as YYYY-MM-DD HH:mm\(allDay ? " or YYYY-MM-DD" : "").")
    }

    func line(_ event: EKEvent) -> String {
        let when: String
        if event.isAllDay {
            when = "\(dayOnly.string(from: event.startDate)) all day"
        } else {
            when = "\(dayTime.string(from: event.startDate))-\(timeOnly.string(from: event.endDate))"
        }
        var parts = [when, event.calendar.title, event.title ?? "(no title)"]
        if let place = event.location, !place.isEmpty { parts.append(place) }
        if event.hasRecurrenceRules { parts.append("repeats") }
        return parts.joined(separator: " | ")
    }

    func reminderText(_ event: EKEvent) -> String {
        let hours = (event.alarms ?? []).map { -$0.relativeOffset / 3600 }.sorted(by: >)
        if hours.isEmpty { return "none" }
        return hours.map { $0 == $0.rounded() ? String(Int($0)) : String($0) }.joined(separator: ", ") + " hours before"
    }

    func describe(_ event: EKEvent) {
        print("  \(line(event))")
        print("  Reminders: \(reminderText(event))")
        if let notes = event.notes, !notes.isEmpty { print("  Notes: \(notes.prefix(200))") }
        print("  Time zone: \(TimeZone.current.identifier)")
    }

    func contains(_ text: String?, _ needle: String) -> Bool {
        (text ?? "").range(of: needle, options: [.caseInsensitive, .diacriticInsensitive]) != nil
    }

    func pickCalendar(required: Bool) -> EKCalendar? {
        guard let name = flag("calendar") else {
            return required ? store.defaultCalendarForNewEvents : nil
        }
        let matches = allCalendars.filter { $0.title.caseInsensitiveCompare(name) == .orderedSame }
        if matches.count == 1 { return matches[0] }
        let names = allCalendars.map { "\($0.title) (\($0.source.title))" }.joined(separator: ", ")
        if matches.isEmpty { fail("No calendar named \"\(name)\". This Mac has: \(names)") }
        fail("More than one calendar is named \"\(name)\": \(names). Rename one of them first.")
    }

    func events(from start: Date, to end: Date, in one: EKCalendar?) -> [EKEvent] {
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: one.map { [$0] })
        return store.events(matching: predicate).sorted { $0.startDate < $1.startDate }
    }

    func setReminders(_ event: EKEvent, _ text: String) {
        for alarm in event.alarms ?? [] { event.removeAlarm(alarm) }
        if text.lowercased() == "none" { return }
        for piece in text.split(separator: ",") {
            guard let hours = Double(piece.trimmingCharacters(in: .whitespaces)), hours >= 0 else {
                fail("--reminders takes hours before the start, separated by commas, for example 48,24,1. Or none.")
            }
            event.addAlarm(EKAlarm(relativeOffset: -hours * 3600))
        }
    }

    // The one event a change or a removal is about.
    func findOne() -> EKEvent {
        guard let needle = flag("match"), !needle.isEmpty else { fail("Say which event: --match \"part of its title\".") }
        guard let dayText = flag("on"), let day = dayOnly.date(from: dayText) else { fail("Say which day: --on YYYY-MM-DD.") }
        let dayStart = calendar.startOfDay(for: day)
        let dayEnd = calendar.date(byAdding: .day, value: 1, to: dayStart)!
        var found = events(from: dayStart, to: dayEnd, in: pickCalendar(required: false)).filter { contains($0.title, needle) }
        if let at = flag("at") {
            guard let wanted = dayTime.date(from: "\(dayText) \(at)") else { fail("Could not read the time \"\(at)\". Write it as HH:mm.") }
            found = found.filter { abs($0.startDate.timeIntervalSince(wanted)) < 60 }
        }
        if found.count == 1 { return found[0] }
        if found.isEmpty { fail("No event on \(dayText) has \"\(needle)\" in its title. Nothing was changed.") }
        print("\(found.count) events match. Nothing was changed. Say which one with --at HH:mm or --calendar NAME:")
        for event in found { print("  \(line(event))") }
        exit(2)
    }

    // ---------- the commands

    func showCalendars() {
        let usual = store.defaultCalendarForNewEvents?.calendarIdentifier
        for one in allCalendars.sorted(by: { $0.title < $1.title }) {
            var parts = [one.title, one.source.title, one.allowsContentModifications ? "can be changed" : "read only"]
            if one.calendarIdentifier == usual { parts.append("the Mac's default for new events") }
            print(parts.joined(separator: " | "))
        }
    }

    func list() {
        let days = max(1, number("days", 7))
        let start = calendar.startOfDay(for: Date())
        let end = calendar.date(byAdding: .day, value: days, to: start)!
        let found = events(from: start, to: end, in: pickCalendar(required: false))
        if found.isEmpty { print("No events in the next \(days) day\(days == 1 ? "" : "s").") }
        for event in found.prefix(200) { print(line(event)) }
    }

    func search() {
        guard let needle = positional.first, !needle.isEmpty else { fail("Say what to look for: search \"dentist\".") }
        let past = min(number("past", 365), 1400)
        let ahead = min(number("ahead", 365), 1400 - past)
        let today = calendar.startOfDay(for: Date())
        let start = calendar.date(byAdding: .day, value: -past, to: today)!
        let end = calendar.date(byAdding: .day, value: ahead + 1, to: today)!
        let found = events(from: start, to: end, in: pickCalendar(required: false)).filter {
            contains($0.title, needle) || contains($0.location, needle) || contains($0.notes, needle)
        }
        let now = Date()
        let coming = found.filter { $0.endDate >= now }
        let before = Array(found.filter { $0.endDate < now }.reversed())
        print("\"\(needle)\": \(coming.count) coming up, \(before.count) in the past (looked \(past) days back and \(ahead) days ahead).")
        if !coming.isEmpty {
            print("Coming up, soonest first:")
            for event in coming.prefix(50) { print("  \(line(event))") }
        }
        if !before.isEmpty {
            print("Past, most recent first:")
            for event in before.prefix(50) { print("  \(line(event))") }
        }
    }

    func add() {
        guard let title = flag("title"), !title.isEmpty else { fail("An event needs a title: --title \"...\".") }
        guard let startText = flag("start") else { fail("An event needs a start: --start \"YYYY-MM-DD HH:mm\".") }
        let allDay = flag("all-day") != nil
        let start = parseStart(startText, allDay: allDay)
        guard let target = pickCalendar(required: true) else { fail("This Mac has no calendar for new events.") }
        guard target.allowsContentModifications else { fail("The calendar \"\(target.title)\" is read only. Choose another with --calendar NAME.") }
        let event = EKEvent(eventStore: store)
        event.calendar = target
        event.title = title
        event.isAllDay = allDay
        event.startDate = allDay ? calendar.startOfDay(for: start) : start
        event.endDate = allDay ? event.startDate : start.addingTimeInterval(TimeInterval(max(1, number("minutes", 60)) * 60))
        if let place = flag("location"), !place.isEmpty { event.location = place }
        if let notes = flag("notes"), !notes.isEmpty { event.notes = notes }
        if let reminders = flag("reminders") { setReminders(event, reminders) }
        if let every = flag("repeat") {
            let table: [String: EKRecurrenceFrequency] = ["daily": .daily, "weekly": .weekly, "monthly": .monthly, "yearly": .yearly]
            guard let frequency = table[every.lowercased()] else { fail("--repeat takes daily, weekly, monthly or yearly.") }
            event.addRecurrenceRule(EKRecurrenceRule(recurrenceWith: frequency, interval: 1, end: nil))
        }
        do { try store.save(event, span: .thisEvent, commit: true) } catch { fail("Could not save the event: \(error.localizedDescription)") }
        guard let id = event.eventIdentifier, let saved = store.event(withIdentifier: id) else {
            fail("The event was saved, but it could not be read back. Check it in Calendar.")
        }
        print("Added and read back:")
        describe(saved)
    }

    func change() {
        let event = findOne()
        let span: EKSpan = flag("future") != nil ? .futureEvents : .thisEvent
        var changed: [String] = []
        if let title = flag("title"), !title.isEmpty {
            event.title = title
            changed.append("title")
        }
        let length = event.endDate.timeIntervalSince(event.startDate)
        if let startText = flag("start") {
            let start = parseStart(startText, allDay: event.isAllDay)
            event.startDate = event.isAllDay ? calendar.startOfDay(for: start) : start
            event.endDate = event.startDate.addingTimeInterval(length)
            changed.append("start")
        }
        if flag("minutes") != nil {
            guard !event.isAllDay else { fail("An all-day event has no length in minutes. Nothing was changed.") }
            event.endDate = event.startDate.addingTimeInterval(TimeInterval(max(1, number("minutes", 60)) * 60))
            changed.append("length")
        }
        if let place = flag("location") {
            event.location = place
            changed.append("location")
        }
        if let notes = flag("notes") {
            event.notes = notes
            changed.append("notes")
        }
        if let reminders = flag("reminders") {
            setReminders(event, reminders)
            changed.append("reminders")
        }
        guard !changed.isEmpty else { fail("Nothing to change was given. Use --title, --start, --minutes, --location, --notes or --reminders.") }
        do { try store.save(event, span: span, commit: true) } catch { fail("Could not save the change: \(error.localizedDescription)") }
        print("Changed (\(changed.joined(separator: ", ")))\(span == .futureEvents ? ", for this event and the later ones" : ""):")
        describe(event)
    }

    func remove() {
        let event = findOne()
        let span: EKSpan = flag("future") != nil ? .futureEvents : .thisEvent
        let was = line(event)
        let repeats = event.hasRecurrenceRules
        do { try store.remove(event, span: span, commit: true) } catch { fail("Could not remove the event: \(error.localizedDescription)") }
        let scope = span == .futureEvents ? " this event and the later ones" : (repeats ? " this one occurrence; the others stay" : "")
        print("Removed\(scope):")
        print("  \(was)")
    }

    func run() {
        if verb == "help" || verb == "--help" || verb == "-h" {
            print("Usage: swift apple-calendar.swift calendars | list | search | add | change | remove")
            print("Read the comment at the top of this file for the options of each.")
            return
        }
        guard ["calendars", "list", "search", "add", "change", "remove"].contains(verb) else {
            fail("Unknown command \"\(verb)\". Use calendars, list, search, add, change or remove.", code: 2)
        }
        guard requestAccess(store) else {
            fail("Calendar access denied. Allow it for the app this runs in (your terminal or editor) in System Settings > Privacy & Security > Calendars, then try again.")
        }
        allCalendars = store.calendars(for: .event)
        switch verb {
        case "calendars": showCalendars()
        case "list": list()
        case "search": search()
        case "add": add()
        case "change": change()
        default: remove()
        }
    }
}

Tool(arguments: Array(CommandLine.arguments.dropFirst())).run()
