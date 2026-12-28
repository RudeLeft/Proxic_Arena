// Proxic Arena.
// The Forge worker is a separate Maven build (forge-worker/), because
// Forge itself is Maven and selecting its modules from an
// unmodified upstream checkout works. Gradle owns the Kotlin side only.
rootProject.name = "proxic-arena"
include("server")
