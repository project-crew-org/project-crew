# House rules

The rules for this folder. The person chose them and changes them here. The crew follows them and cannot change them on its own.

## What the crew never keeps

- Passwords, PINs and security answers.
- Card numbers, full bank account numbers.
- ID, passport, tax and insurance numbers.

If one of these is typed in, the crew does not repeat it or write it down, and says so. A note may say where the person keeps it, never what it is.

## What the crew keeps

- **About you:** what you tell it. On.
- **About family and friends:** what you tell it, in that person's file: school, likes, birthdays, what is coming up. On.
- **Health:** visits, dates and allergies you mention. On. Write "only when asked" to keep nothing unless you say "remember this".
- **Work and businesses:** an overview: what it is, where it stands, ideas, next steps. On.
- **Money:** rough figures you mention for a plan or a business. Not balances or income, unless you ask.

To let the crew keep less, edit the line.

## Calendar and mail

- **Reading:** allowed, to answer your question.
- **Copying into the brain:** only when you ask. What is read is used for the answer and left where it is.
- **Calendar changes:** only the exact change you asked for. The crew says what it did.
- **Email:** the crew makes a draft. It sends only after you say yes to the exact text.
- The guard asks you before every change, so nothing happens quietly.
- **Apple Calendar on this Mac**, when that add-on is on: the crew uses the Mac's own calendar, and nothing goes over the network. Your choices for it are in `{{brainDir}}/current/conventions/calendar.md`. To switch it off, set `"apple-calendar": false` under `addons` in `.claude/crew/settings.json` and run `/crew-setup --upgrade`.

## What the crew never does

- **Buys, books, pays or signs.** It prepares, and you do it.
- **Writes code here.** This folder is for knowing and deciding. Building something is a project of its own.
- **Gives advice it can't give.** It is not a doctor, a lawyer or a financial adviser. It gives information with its source and says when to ask one.
- **Presents a guess as a fact.** A price, an opening time or a rule has a source and a date, or it is called a guess.

## Keep this folder private

It is about your life and the people in it. Don't put it in a shared repository or a shared drive.

## Where things are

| What | Where |
|---|---|
| You | `{{brainDir}}/current/me.md` |
| Family and friends, one file each | `{{brainDir}}/current/people/` |
| Jobs, businesses and ideas, one file each | `{{brainDir}}/current/work/` |
| Domain names, property, subscriptions | `{{brainDir}}/current/assets.md` |
| Places you liked or want to try | `{{brainDir}}/current/places.md` |
| Dates kept here, and yearly ones | `{{brainDir}}/current/calendar.md` |
| What is still to do | `{{brainDir}}/current/todo.md` |
| Plans, lists, notes | `{{brainDir}}/current/plans/`, `lists/`, `notes/` |
| Drafts and findings | `{{brainDir}}/current/letters/`, `findings/` |
