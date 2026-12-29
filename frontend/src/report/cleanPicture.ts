// A picture chosen for a report, as it is sent: drawn again the right way up.
// The server saves it afresh, without the note a phone's photo carries that
// says which way up it is.

const LONGEST = 4096;

/** The picture as a JPEG data URL. Null: it can't be opened. */
export async function cleanPicture(file: Blob): Promise<string | null> {
  const seen = await createImageBitmap(file).catch(() => null);
  if (!seen) return null;
  const size = Math.min(1, LONGEST / Math.max(seen.width, seen.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(seen.width * size));
  canvas.height = Math.max(1, Math.round(seen.height * size));
  const draw = canvas.getContext("2d");
  if (!draw) return null;
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(seen, 0, 0, canvas.width, canvas.height);
  seen.close();
  return canvas.toDataURL("image/jpeg", 0.92);
}
