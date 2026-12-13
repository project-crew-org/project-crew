// Java or Kotlin with Gradle: build.gradle or build.gradle.kts, and no pom.xml.
"use strict";

module.exports = {
  id: "java-gradle",
  name: "Java or Kotlin (Gradle)",
  detect(ctx) {
    const builds = ctx.byName(/^build\.gradle(\.kts)?$/);
    if (!builds.length || ctx.has(/^pom\.xml$/)) return null;
    const kotlin = ctx.has(/\.kt$/) && !ctx.has(/\.java$/);
    const g = ctx.has(/^gradlew$/) ? "./gradlew" : "gradle";
    return {
      stack: `${kotlin ? "Kotlin" : "Java"}, Gradle`,
      role: "backend",
      agentName: kotlin ? "kotlin-backend" : "java-backend",
      path: ctx.rel(ctx.dirOf(builds[0])),
      commands: { build: `${g} build -x test`, test: `${g} test`, singleTest: `${g} test --tests <TestClass>` },
      testPaths: ["**/src/test/**", "**/*Test.java", "**/*Test.kt"],
    };
  },
};
