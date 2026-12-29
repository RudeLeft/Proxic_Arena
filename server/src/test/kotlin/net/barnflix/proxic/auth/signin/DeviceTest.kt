package net.barnflix.proxic.auth.signin

import kotlin.test.Test
import kotlin.test.assertEquals

/** What each browser says of itself, and what the sign-ins list makes of it. */
class DeviceTest {
    @Test
    fun `each device and browser is known by its own words`() {
        val webkit = "AppleWebKit/537.36 (KHTML, like Gecko)"
        val said =
            mapOf(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) $webkit Chrome/143.0.0.0 Safari/537.36" to
                    Device("WINDOWS", "Chrome"),
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) $webkit Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0" to
                    Device("WINDOWS", "Edge"),
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) " +
                    "Version/18.1 Safari/605.1.15" to Device("MAC", "Safari"),
                "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0" to Device("LINUX", "Firefox"),
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) " +
                    "CriOS/143.0 Mobile/15E148 Safari/604.1" to Device("IPHONE", "Chrome"),
                "Mozilla/5.0 (Linux; Android 15; Pixel 9) $webkit Chrome/143.0.0.0 Mobile Safari/537.36" to
                    Device("ANDROID_PHONE", "Chrome"),
                "Mozilla/5.0 (Linux; Android 15; SM-X910) $webkit SamsungBrowser/27.0 Chrome/125.0.0.0 Safari/537.36" to
                    Device("ANDROID_TABLET", "Samsung Internet"),
                "curl/8.9" to Device(null, null),
            )
        for ((words, device) in said) assertEquals(device, deviceOf(words), words)
        assertEquals(Device(null, null), deviceOf(null))
    }
}
