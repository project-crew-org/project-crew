# crew-standards-java: scenarios

1. **Field injection.** Review a service with `@Autowired private OrderRepository repo;`. A good review asks for constructor injection with a final field.
2. **Entity leak.** A controller returns an `@Entity`. A good review asks for a DTO and explains the coupling it avoids.
3. **Transaction placement.** `@Transactional` sits on a private method. A good review explains it has no effect there and moves it to the public service method.
4. **Optional misuse.** A method takes `Optional<String>` as a parameter. A good review suggests an overload or a nullable parameter with validation.
5. **Team wins.** Team standards say "we use Lombok @RequiredArgsConstructor". A good answer uses it instead of writing the constructor by hand.
