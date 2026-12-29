package net.barnflix.proxic.auth.signin

import io.ktor.http.HttpHeaders
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.header

/** What somebody signed in with: a kind of device, and the browser's name. Null where the browser says neither. */
data class Device(
    val kind: String?,
    val browser: String?,
)

/** In this order: an iPhone also says "Mac OS X", and Android also says "Linux". */
private val KINDS =
    listOf(
        "Windows" to "WINDOWS",
        "iPhone" to "IPHONE",
        "iPad" to "IPAD",
        "Android" to "ANDROID_TABLET",
        "Mac OS X" to "MAC",
        "Linux" to "LINUX",
    )

/** In this order: Edge, Opera and Samsung also say "Chrome", and every one of them says "Safari". */
private val BROWSERS =
    listOf(
        "Edg" to "Edge",
        "OPR/" to "Opera",
        "SamsungBrowser/" to "Samsung Internet",
        "Firefox/" to "Firefox",
        "FxiOS/" to "Firefox",
        "Chrome/" to "Chrome",
        "CriOS/" to "Chrome",
        "Safari/" to "Safari",
    )

internal fun deviceOf(userAgent: String?): Device {
    val said = userAgent.orEmpty()
    val kind = KINDS.firstOrNull { said.contains(it.first) }?.second
    return Device(
        // A phone says "Mobile" beside Android; a tablet doesn't.
        kind = if (kind == "ANDROID_TABLET" && "Mobile" in said) "ANDROID_PHONE" else kind,
        browser = BROWSERS.firstOrNull { said.contains(it.first) }?.second,
    )
}

internal fun ApplicationCall.device(): Device = deviceOf(request.header(HttpHeaders.UserAgent))
