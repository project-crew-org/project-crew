---
name: crew-standards-java
description: Java and Spring standards. Injection, immutability, exceptions, transactions, DTOs at the API edge, validation, logging, time, and tests with JUnit 5. Use whenever you write, change or review Java code. The team's own standards win over these.
user-invocable: false
---

# Java and Spring standards

These add to `crew-standards-general` for Java code. The team's standards (`{{brainDir}}/current/conventions/team-standards.md`) win over both.

## Structure

- Constructor injection only, with `final` fields. No field injection.
- Controllers stay thin: validate, call one service method, map the result.
- Services hold the business rules. Repositories only talk to storage.
- Never return entities from a controller. Map to a DTO (a `record` where it fits).

## Types and nulls

- Prefer immutable types: `record`, `final` fields, unmodifiable collections.
- Return `Optional` from lookups that can find nothing. Never pass `Optional` as a parameter or store it in a field.
- Return empty collections, never `null`.

## Exceptions

- Throw specific exceptions with a message that names the thing that failed.
- Translate exceptions at the boundary (for example with `@ControllerAdvice`), so callers get a stable error shape and status code.
- Use try-with-resources for anything that must be closed.

## Transactions

- `@Transactional` goes on public service methods, not on controllers or private methods.
- Reads use `@Transactional(readOnly = true)` when they need a transaction at all.
- Keep remote calls out of transactions where you can.

## Validation and APIs

- Validate input at the edge with Bean Validation (`@Valid`, `@NotNull`, `@Size`).
- Status codes mean what HTTP says: 201 for created, 400 for bad input, 404 for not found, 409 for conflicts.
- Configuration is bound with `@ConfigurationProperties`, not scattered `@Value` fields.

## Logging and time

- SLF4J with placeholders: `log.info("Order {} created", id)`, never string concatenation.
- Use `java.time`. Store and compare instants in UTC.

## Tests

- JUnit 5 and AssertJ. One behaviour per test, named for it.
- Mock only what you don't own or what is slow. Don't mock the class under test.
- Use slice tests (`@WebMvcTest`, `@DataJpaTest`) for one layer, and the project's integration setup for the whole flow.
- Fixed clocks and fixed data, so tests never depend on the time or the order they run in.
