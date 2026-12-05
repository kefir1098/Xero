import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";

import type { AchievementUnlockNotice, GameSessionEvent } from "@/types/models";
import { isTauriRuntime } from "@/lib/tauri/runtime";

/**
 * Native event subscriptions. All helpers return a no-op unlistener when the
 * app is not running inside Tauri, so React effects can clean up unconditionally.
 */

export async function onGameSessionChanged(
  handler: (payload: GameSessionEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<GameSessionEvent>("game-session-changed", (event) => {
    handler(event.payload);
  });
}

export async function onAchievementUnlocked(
  handler: (payload: AchievementUnlockNotice) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<AchievementUnlockNotice>("achievement-unlocked", (event) => {
    handler(event.payload);
  });
}

/** Normalized native drag-and-drop payload emitted by the Tauri webview. */
export interface DragDropPayload {
  type: "enter" | "over" | "drop" | "leave";
  paths: string[];
  position: { x: number; y: number };
}

export async function onNativeFileDrop(
  handler: (payload: DragDropPayload) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload;
    if (p.type === "enter") {
      handler({ type: "enter", paths: p.paths, position: p.position });
    } else if (p.type === "over") {
      handler({ type: "over", paths: [], position: p.position });
    } else if (p.type === "drop") {
      handler({ type: "drop", paths: p.paths, position: p.position });
    } else if (p.type === "leave") {
      handler({ type: "leave", paths: [], position: { x: 0, y: 0 } });
    }
  });
}
