package net.barnflix.proxic.base

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import org.slf4j.LoggerFactory

/** What the server logs from when this is made until it is closed: everything, or only what [logger] says. */
class LogLines(
    logger: String = Logger.ROOT_LOGGER_NAME,
) : AutoCloseable {
    constructor(logger: Class<*>) : this(logger.name)

    private val from = LoggerFactory.getLogger(logger) as Logger
    private val appender = ListAppender<ILoggingEvent>().also { it.start() }

    init {
        from.addAppender(appender)
    }

    /** A copy: another thread may still be logging. */
    val events: List<ILoggingEvent> get() = synchronized(appender) { appender.list.toList() }
    val lines: List<String> get() = events.map { it.formattedMessage }

    override fun close() {
        from.detachAppender(appender)
    }
}
