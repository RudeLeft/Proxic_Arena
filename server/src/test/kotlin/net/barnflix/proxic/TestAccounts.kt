package net.barnflix.proxic

import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import java.util.Locale

// Every account signs in with an email and has a display name
// nobody else has. The tests name their players ("RudeLeft", "Pat"), so a
// test account is that display name with an address made from it:
// "Pat" signs in as pat@example.test. One rule, here, so every test that
// signs a player in agrees with the one that made the account.

/** The password the test accounts are made with, unless a test is about passwords. */
const val TEST_PASSWORD = "a perfectly fine passphrase"

/** The address a test account called [name] signs in with. */
fun emailOf(name: String): String = "${name.trim().lowercase(Locale.ROOT)}@example.test"

/** A test account: [name] is its display name, [emailOf] its email. */
fun Accounts.createUser(
    name: String,
    password: String,
    role: Role,
): User = createUser(emailOf(name), password, role, name)

/** The test account called [name], by the email [emailOf] gave it. */
fun Accounts.findByName(name: String): User? = findByEmail(emailOf(name))

/** A sign-in request body for the test account called [name]. */
fun signInBody(
    name: String,
    password: String,
): String = """{"email":"${emailOf(name)}","password":"$password"}"""
