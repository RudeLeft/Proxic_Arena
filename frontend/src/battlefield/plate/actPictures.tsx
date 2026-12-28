// Spec 0254 (Phase 12 Decision 121, Canvas 52 D) -- the act button's coin
// pictures: the owner's silver and gold drawings (local/notes/phase-12/
// owner-feedback-2026-12-20b/act-coin-sheet.webp), each fitted inside its
// circle by its own outline so nothing reaches the coin's ring, stored at
// 128 px for screens up to 3840 wide. The coin itself (a dark face, its ring
// in the button's colour) is game.css `.gs-coin`.

import nextPic from "../../assets/act/next.webp";
import endPic from "../../assets/act/end.webp";
import resolvePic from "../../assets/act/resolve.webp";
import swordPic from "../../assets/act/sword.webp";
import shieldPic from "../../assets/act/shield.webp";
import cancelPic from "../../assets/act/cancel.webp";
import waitPic from "../../assets/act/wait.webp";
import flagPic from "../../assets/act/flag.webp";
import askPic from "../../assets/act/ask.webp";
import leavePic from "../../assets/act/leave.webp";
import pausePic from "../../assets/act/pause.webp";
import playPic from "../../assets/act/play.webp";
import checkPic from "../../assets/act/check.webp";
import fastforwardPic from "../../assets/act/fastforward.webp";

const ACT_PICTURE = {
  next: nextPic,
  end: endPic,
  resolve: resolvePic,
  sword: swordPic,
  shield: shieldPic,
  cancel: cancelPic,
  wait: waitPic,
  flag: flagPic,
  ask: askPic,
  leave: leavePic,
  pause: pausePic,
  play: playPic,
  check: checkPic,
  fastforward: fastforwardPic,
} as const;

export type ActPicture = keyof typeof ACT_PICTURE;

/** One picture in a coin; decorative (the button's words say what it does). */
export function CoinPicture({
  name,
  className = "gs-coin-pic",
}: {
  name: ActPicture;
  className?: string;
}) {
  return <img className={className} src={ACT_PICTURE[name]} alt="" draggable={false} />;
}
