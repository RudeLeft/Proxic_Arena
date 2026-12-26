package net.barnflix.proxic.room

import java.util.concurrent.CompletableFuture
import java.util.concurrent.CompletionException
import java.util.concurrent.ConcurrentHashMap

/** Slow work asked for twice under one key runs once: the second caller waits for the first one's answer. */
internal class SharedRuns<K : Any, V> {
    private val running = ConcurrentHashMap<K, CompletableFuture<V>>()

    fun joinOrRun(
        key: K,
        work: () -> V,
    ): V {
        val mine = CompletableFuture<V>()
        running.putIfAbsent(key, mine)?.let { theirs ->
            return try {
                theirs.join()
            } catch (e: CompletionException) {
                throw e.cause ?: e
            }
        }
        try {
            return work().also { mine.complete(it) }
        } catch (e: Throwable) {
            mine.completeExceptionally(e)
            throw e
        } finally {
            running.remove(key, mine)
        }
    }
}
