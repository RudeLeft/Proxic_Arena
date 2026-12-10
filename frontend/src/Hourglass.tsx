// Spec 0157 (owner, by prompt, 2026-12-06; canvas
// lobby-voice-chat-words-hourglass, section 5, "B: glass only") -- the
// hourglass: gold caps, a bright glass outline with a shine, sand running
// down. The lobby Start step's waiting box and the battlefield's time badge
// (a suspended card's, and a time counter's) draw it.
//
// Its gradients carry ids made from useId, so every copy has its own: a
// board with many time badges never points one badge's fill at another's
// gradient (a gradient whose copy was removed, or hidden with display:none,
// would leave the fill empty).

import { useId } from "react";
import { COLOUR } from "./battlefield/colours";

export function Hourglass({ size }: { size?: number }) {
  // useId's characters (colons, guillemets, underscores) are not all safe
  // inside url(#...): keep letters and digits only.
  const id = `hg${useId().replace(/[^A-Za-z0-9]/g, "")}`;
  const gold = `${id}gold`;
  const sand = `${id}sand`;
  const glass = `${id}glass`;
  return (
    <svg
      className="pa-hourglass"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={COLOUR.gold94} />
          <stop offset=".5" stopColor={COLOUR.gold70} />
          <stop offset="1" stopColor={COLOUR.gold44} />
        </linearGradient>
        <linearGradient id={sand} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={COLOUR.gold91} />
          <stop offset="1" stopColor={COLOUR.gold68} />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={COLOUR.ice} stopOpacity=".10" />
          <stop offset=".35" stopColor={COLOUR.blue96} stopOpacity=".28" />
          <stop offset="1" stopColor={COLOUR.ice} stopOpacity=".08" />
        </linearGradient>
      </defs>
      <path
        d="M6.5 3.2h11M6.5 20.8h11"
        fill="none"
        stroke={`url(#${gold})`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M7.6 3.6C7.6 9 11 10.3 11 12s-3.4 3-3.4 8.4h8.8C16.4 15 13 13.7 13 12s3.4-3 3.4-8.4Z"
        fill={`url(#${glass})`}
        stroke={COLOUR.blue96}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M9.3 7.6c.8 1.9 2.3 2.9 2.4 4.1h.6c.1-1.2 1.6-2.2 2.4-4.1Z" fill={`url(#${sand})`} />
      <path d="M12 11.7v5.6" fill="none" stroke={COLOUR.gold} strokeWidth=".8" />
      <path d="M8.3 20.4c.6-2.6 2.2-3.7 3.7-3.8 1.5.1 3.1 1.2 3.7 3.8Z" fill={`url(#${sand})`} />
      <path
        d="M8.9 4.4c.2 1.6.7 2.6 1.3 3.3"
        stroke={COLOUR.white}
        strokeOpacity=".55"
        strokeWidth=".6"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
