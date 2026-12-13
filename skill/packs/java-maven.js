// Java with Maven: a pom.xml anywhere in the project.
"use strict";

module.exports = {
  id: "java-maven",
  name: "Java (Maven)",
  detect(ctx) {
    const poms = ctx.byName(/^pom\.xml$/);
    if (!poms.length) return null;
    const pom = ctx.read(poms[0]);
    const java = (pom.match(/<(java\.version|maven\.compiler\.release|maven\.compiler\.source)>([^<]+)</) || [])[2];
    const framework = /spring-boot/i.test(pom) ? "Spring Boot" : null;
    const mvn = ctx.has(/^mvnw$/) ? "./mvnw" : "mvn";
    return {
      stack: ["Java" + (java ? " " + java : ""), "Maven", framework].filter(Boolean).join(", "),
      role: "backend",
      agentName: "java-backend",
      path: ctx.rel(ctx.dirOf(poms[0])),
      commands: {
        build: `${mvn} -q -DskipTests package`,
        test: `${mvn} -q test`,
        singleTest: `${mvn} test -Dtest=<TestClass> -DfailIfNoTests=false`,
      },
      testPaths: ["**/src/test/**", "**/*Test.java", "**/*IT.java"],
    };
  },
};
