package net.barnflix.proxic.cards

import com.sun.net.httpserver.HttpServer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.net.InetSocketAddress
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Spec 0268 -- a stand-in Scryfall (and Wizards' rules page) on this machine,
 * so no test talks to either (AGENTS CARD-002). Each answer can be changed,
 * and every request is kept with the headers it carried.
 */
class ScryfallStandIn : AutoCloseable {
    data class Seen(
        val path: String,
        val userAgent: String?,
        val accept: String?,
    )

    val seen = CopyOnWriteArrayList<Seen>()

    @Volatile var date = "2026-10-02T21:05:53.875+00:00"

    /** Where the bulk file is said to be; null: here. */
    @Volatile var downloadUri: String? = null

    /** Today's answer names the file `jsonl_download_uri`; true: the old `download_uri`. */
    @Volatile var oldKey = false

    @Volatile var file: ByteArray = CardFixtures.sliceJsonlGz

    /** The card file breaks off after this many bytes, its full length promised (a dropped connection). */
    @Volatile var breakFileAt: Int? = null

    @Volatile var catalogs: Map<String, List<String>> = CardFixtures.catalogs

    @Volatile var rulesPage: String = CardFixtures.text("rules-page.html")

    @Volatile var rules: String = CardFixtures.text("rules.txt")

    /** Answers for a path, ahead of the normal ones: the status, then the body. */
    val override = java.util.concurrent.ConcurrentHashMap<String, ArrayDeque<Int>>()

    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val url: String get() = "http://127.0.0.1:${server.address.port}"

    init {
        server.createContext("/") { exchange ->
            val path = exchange.requestURI.rawPath
            seen +=
                Seen(path, exchange.requestHeaders.getFirst("User-Agent"), exchange.requestHeaders.getFirst("Accept"))
            val forced = override[path]?.removeFirstOrNull()
            val (status, body) =
                when {
                    forced != null -> {
                        forced to "{}".toByteArray()
                    }

                    path == "/bulk-data/default_cards" -> {
                        200 to
                            buildJsonObject {
                                put("object", "bulk_data")
                                put("type", "default_cards")
                                put("updated_at", date)
                                put(
                                    if (oldKey) "download_uri" else "jsonl_download_uri",
                                    downloadUri ?: "$url/file/default-cards.json",
                                )
                            }.toString().toByteArray()
                    }

                    path == "/file/default-cards.json" -> {
                        200 to file
                    }

                    path.startsWith("/catalog/") -> {
                        catalogs[path.removePrefix("/catalog/")]?.let { values ->
                            200 to
                                buildJsonObject {
                                    put("object", "catalog")
                                    put("data", JsonArray(values.map(::JsonPrimitive)))
                                }.toString().toByteArray()
                        } ?: (404 to "{}".toByteArray())
                    }

                    path == "/rules" -> {
                        200 to rulesPage.toByteArray()
                    }

                    path == "/downloads/MagicCompRules%2020260925.txt" -> {
                        200 to rules.toByteArray()
                    }

                    else -> {
                        404 to "{}".toByteArray()
                    }
                }
            if (status == 429) exchange.responseHeaders.add("Retry-After", "1")
            exchange.sendResponseHeaders(status, body.size.toLong())
            val cut = breakFileAt?.takeIf { path == "/file/default-cards.json" }
            if (cut != null) {
                exchange.responseBody.write(body, 0, cut)
                exchange.responseBody.flush()
                exchange.close()
            } else {
                exchange.responseBody.use { it.write(body) }
            }
        }
        server.start()
    }

    fun requests(path: String) = seen.count { it.path == path }

    override fun close() = server.stop(0)
}
