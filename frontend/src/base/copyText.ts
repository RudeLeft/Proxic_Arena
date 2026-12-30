// Copy, on every address Arena is opened at. A browser gives a page the
// clipboard only over https (or on the computer itself), so on a home
// network's plain http address the older way is used.

/** Whether [text] is on the clipboard now. */
export async function copyText(text: string): Promise<boolean> {
  // Typed as always there; over plain http it isn't.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (clipboard) {
    return clipboard.writeText(text).then(
      () => true,
      () => false,
    );
  }
  const was = document.activeElement;
  const box = document.createElement("textarea");
  box.value = text;
  box.style.position = "fixed";
  box.style.opacity = "0";
  document.body.append(box);
  box.focus();
  box.select();
  // An old way, and the only one there is without https.
  const copied = document.execCommand("copy");
  box.remove();
  if (was instanceof HTMLElement) was.focus();
  return copied;
}
