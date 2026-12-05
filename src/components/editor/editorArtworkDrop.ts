/**
 * Bridge used by the global native file-drop listener in `App.tsx`.
 *
 * The editor registers a handler while its modal is open; the drop listener
 * hit-tests the DOM and forwards the image to the cover or banner zone.
 */

type EditorArtworkDropHandler = (
  imagePath: string,
  target: "cover" | "banner"
) => Promise<void>;

let activeEditorArtworkHandler: EditorArtworkDropHandler | null = null;

export function registerEditorArtworkHandler(
  handler: EditorArtworkDropHandler | null
): void {
  activeEditorArtworkHandler = handler;
}

/**
 * Returns `true` when an open editor consumed the image drop at (x, y).
 * Defaults to the cover zone when the pointer is not over the banner.
 */
export function notifyEditorArtworkDrop(
  imagePath: string,
  x: number,
  y: number
): boolean {
  if (!activeEditorArtworkHandler) return false;
  const el = document.elementFromPoint(x, y);
  const bannerZone = el?.closest('[data-artwork-zone="banner"]');
  const target: "cover" | "banner" = bannerZone ? "banner" : "cover";
  void activeEditorArtworkHandler(imagePath, target);
  return true;
}
