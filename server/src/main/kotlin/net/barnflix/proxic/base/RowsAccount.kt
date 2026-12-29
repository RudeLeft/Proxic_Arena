package net.barnflix.proxic.base

import java.security.MessageDigest
import java.sql.Connection
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import javax.sql.DataSource

/**
 * The database account the server works with: it reads and writes rows, and
 * nothing else. The account in the settings owns the database (in the
 * PostgreSQL image it is the superuser, who can even run programs on the
 * database's side); the server uses that one only to update the tables at
 * startup ([Database.workWithRowsOnly]). `arena-admin` uses it too.
 */
internal data class RowsAccount(
    val name: String,
    val password: String,
) {
    companion object {
        private const val PURPOSE = "proxic database rows account v1"

        /**
         * Makes the account, or brings an existing one up to date (tables a
         * migration has just added), on [owner]'s connection. Its password is
         * worked out from the server's own secret, so nobody has to set one
         * and it is stored nowhere.
         */
        fun prepare(
            owner: DataSource,
            secret: String,
        ): RowsAccount =
            owner.inTransaction { connection ->
                val database = connection.catalog
                // An account belongs to the whole PostgreSQL server: one for each database on it.
                val account = RowsAccount("rows_of_" + digest(database).take(NAME_HEX), password(secret, database))
                val role = connection.metaData.identifierQuoteString.let { "$it${account.name}$it" }
                if (!exists(connection, account.name)) connection.run("CREATE ROLE $role")
                connection.run(
                    "ALTER ROLE $role LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS " +
                        "PASSWORD '${account.password}'",
                )
                connection.run("GRANT USAGE ON SCHEMA public TO $role")
                connection.run("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $role")
                connection.run("GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $role")
                // The card list empties the copy it is about to fill.
                connection.run("GRANT TRUNCATE ON card_printing_1, card_printing_2 TO $role")
                // Which updates have run is the owner's to write.
                connection.run("REVOKE INSERT, UPDATE, DELETE ON flyway_schema_history FROM $role")
                account
            }

        private fun exists(
            connection: Connection,
            name: String,
        ): Boolean =
            connection.prepareStatement("SELECT 1 FROM pg_roles WHERE rolname = ?").use {
                it.setString(1, name)
                it.executeQuery().use { rows -> rows.next() }
            }

        private fun Connection.run(sql: String) = createStatement().use { it.execute(sql) }

        private fun password(
            secret: String,
            database: String,
        ): String =
            Mac.getInstance("HmacSHA256").run {
                init(SecretKeySpec(secret.toByteArray(), "HmacSHA256"))
                doFinal("$PURPOSE $database".toByteArray()).hex()
            }

        private fun digest(text: String): String = MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).hex()

        private fun ByteArray.hex(): String = joinToString("") { "%02x".format(it) }

        private const val NAME_HEX = 16
    }
}
