package net.barnflix.proxic.base

import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy
import java.sql.Connection
import java.sql.Statement
import javax.sql.DataSource

/**
 * Spec 0241 -- a database that fails at one save: any statement whose SQL
 * holds [at] throws instead of running. Not a `SQLException`, on purpose:
 * the copies this spec replaced undid their work on that kind only.
 * With [then], that runs before each such statement instead.
 */
class FailingDataSource(
    private val real: DataSource,
    private val at: String,
    private val then: () -> Unit = { throw Broke() },
) : DataSource by real {
    class Broke : RuntimeException("this save fails, on purpose")

    /** Off: every statement runs. */
    @Volatile var failing = true

    override fun getConnection(): Connection = watched(real.connection, Connection::class.java)

    private fun <T : Any> watched(
        target: T,
        type: Class<T>,
    ): T =
        type.cast(
            Proxy.newProxyInstance(type.classLoader, arrayOf(type)) { _, method, args ->
                val sql = args?.firstOrNull() as? String
                if (failing && sql != null && at in sql) then()
                val answer =
                    try {
                        method.invoke(target, *(args ?: emptyArray()))
                    } catch (e: InvocationTargetException) {
                        throw e.targetException
                    }
                if (method.name == "createStatement") watched(answer as Statement, Statement::class.java) else answer
            },
        )
}
