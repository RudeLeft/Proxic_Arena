package net.barnflix.proxic.deck.pictures

import java.awt.Color
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.File

// A card picture's table copy.
//
// The copy is the same picture scaled to the table's width. It has no
// see-through corners, so they are filled with the card's own border colour;
// the table rounds the corners anyway. A WebP at quality 80 ([writeWebp]).
//
// Every original is a WebP and its own close-up. A picture whose table copy
// cannot be made is served as sent.

object ZoomCopy {
    /** How far in from the left edge, as a share of the width, the border colour is read. */
    private const val BORDER_AT = 0.02

    /**
     * Spec 0121 -- [image] as a WebP at quality 80 at [target], [width]
     * pixels wide, corners filled, by [encoder].
     */
    fun writeWebp(
        image: BufferedImage,
        target: File,
        encoder: WebpEncoder,
        width: Int = image.width,
    ) = encoder.encode(opaque(image, width), target)

    /**
     * [image] scaled to [width] (bilinear), on an opaque canvas filled with
     * the card's border colour, so see-through corners take that colour.
     */
    internal fun opaque(
        image: BufferedImage,
        width: Int,
    ): BufferedImage {
        val height = (image.height.toDouble() * width / image.width).toInt().coerceAtLeast(1)
        val border = Color(image.getRGB((image.width * BORDER_AT).toInt(), image.height / 2), true)
        val opaque = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
        val graphics = opaque.createGraphics()
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
            graphics.color = Color(border.red, border.green, border.blue)
            graphics.fillRect(0, 0, width, height)
            graphics.drawImage(image, 0, 0, width, height, null)
        } finally {
            graphics.dispose()
        }
        return opaque
    }
}
