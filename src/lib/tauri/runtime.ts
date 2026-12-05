import { convertFileSrc } from "@tauri-apps/api/core";

/**
 * Runtime detection & low-level helpers shared by every Tauri wrapper.
 *
 * The UI is intentionally runnable in a plain browser for quick visual work,
 * so every bridge function must be safe to call when Tauri is not available.
 */

/** True when the page is running inside the native Tauri webview. */
export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as unknown as Record<string, unknown>).__TAURI_INTERNALS__)
  );
}

/** Throws a user-friendly error when a native-only command is invoked in a browser tab. */
export function assertTauri(): void {
  if (!isTauriRuntime()) {
    throw new Error(
      "Aurora Desk must be launched as a native desktop window via 'npm run tauri dev' or aurora-desk.exe."
    );
  }
}

/**
 * Converts an absolute local file path into a `tauri://` asset URL that the
 * webview can display through `<img src>`.
 */
export function toAssetUrl(localPath: string | null | undefined): string {
  if (!localPath || !localPath.trim()) return "";
  if (!isTauriRuntime()) return "";
  return convertFileSrc(localPath.trim());
}
