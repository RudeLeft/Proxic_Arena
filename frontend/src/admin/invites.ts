// The Admin page's invitations (spec 0014): the list, and sending, sending again and cancelling one.

import { primedFetch } from "../early/firstReads";
import { act } from "./adminAction";
import { adminAct, adminRead, type Answer } from "./adminCall";

export interface Invite {
  inviteId: string;
  email: string;
  role: "ADMIN" | "PLAYER";
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  state: "WAITING" | "JOINED" | "CANCELLED" | "EXPIRED";
}

/** An invitation just made: its link this once, and whether it was emailed. */
export interface InviteSent {
  email: string;
  link: string;
  emailed: boolean;
  expiresAt: string;
  /** Why the email did not go, when it was tried and failed. */
  emailProblem?: string | null;
}

export type InviteOutcome = Answer<InviteSent>;

export const fetchInvites = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/invites",
    (b) => ({ invites: (b["invites"] as Invite[]) ?? [], emailReady: b["emailReady"] === true }),
    fetchFn,
  );

const inviteCall = (path: string, body: unknown, fetchFn: typeof fetch): Promise<InviteOutcome> =>
  adminAct(path, "POST", body, (b) => (b["link"] ? (b as unknown as InviteSent) : null), fetchFn);

export const sendInvite = (
  email: string,
  role: "ADMIN" | "PLAYER",
  fetchFn: typeof fetch = fetch,
) => inviteCall("/api/admin/invites", { email, role }, fetchFn);

export const resendInvite = (inviteId: string, fetchFn: typeof fetch = fetch) =>
  inviteCall(`/api/admin/invites/${encodeURIComponent(inviteId)}/resend`, undefined, fetchFn);

export const cancelInvite = (inviteId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/invites/${encodeURIComponent(inviteId)}/cancel`, "POST", undefined, fetchFn);
