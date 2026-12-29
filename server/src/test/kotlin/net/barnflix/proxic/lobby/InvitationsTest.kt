package net.barnflix.proxic.lobby

import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** An invitation while its player is being seated: one answer at a time, and either side can still end it. */
class InvitationsTest {
    private val host = UUID.randomUUID()
    private val player = UUID.randomUUID()
    private val room = UUID.randomUUID()
    private val invitations = Invitations().apply { offer(host, room, player) }

    @Test
    fun `an invitation taken back while its answer is refused stays taken back`() {
        val held = assertNotNull(invitations.answering(player, room))
        assertNull(invitations.answering(player, room), "a second answer at the same moment")
        assertNotNull(invitations.withdraw(host))
        assertFalse(invitations.answered(held, seated = false))
        assertNull(invitations.answering(player, room))
    }

    @Test
    fun `a refused answer leaves it waiting, and a seat spends it`() {
        val refused = assertNotNull(invitations.answering(player, room))
        assertEquals(OfferResult.HostHasOne, invitations.offer(host, room, UUID.randomUUID()), "still the host's one")
        assertTrue(invitations.answered(refused, seated = false))
        val seated = assertNotNull(invitations.answering(player, room))
        assertTrue(invitations.answered(seated, seated = true))
        assertNull(invitations.incomingFor(player))
    }
}
