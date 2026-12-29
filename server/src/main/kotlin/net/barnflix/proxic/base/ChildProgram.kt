package net.barnflix.proxic.base

/** Parts of a setting's name that say it is a secret, or the way to one. */
private val SECRET = listOf("PASSWORD", "SECRET", "TOKEN", "POSTGRES", "DATABASE", "SMTP")

/**
 * Another program (the rules engine, a picture tool), started without the
 * server's secrets: Java hands a child every setting the server was given,
 * and none of them needs the database's password.
 */
internal fun childProgram(command: List<String>): ProcessBuilder =
    ProcessBuilder(command).apply {
        environment().keys.removeIf { name -> SECRET.any { it in name.uppercase() } }
    }
