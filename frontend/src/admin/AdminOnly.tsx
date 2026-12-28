// The guard in front of the Admin page (the owner's choice): Admin is not an option for a player. Somebody who
// types its address, or whose role is taken away while it is open, lands in
// the Lobby, with no notice. Presentation only: the server answers a
// player's request without what an administrator sees
// (docs/architecture/AUTHORIZATION.md).

import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../account/AuthContext";

/** Its children for an administrator; the Lobby for anyone else signed in. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  if (state.user.role !== "ADMIN") return <Navigate to="/play" replace />;
  return <>{children}</>;
}
