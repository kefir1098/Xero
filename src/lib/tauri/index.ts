/**
 * Public surface of the Tauri bridge.
 *
 * Import from `@/lib/tauri` everywhere in the UI — the implementation is split
 * by concern (commands, pickers, window controls, events) only for readability.
 */
export { api } from "@/lib/tauri/api";
export {
  onAchievementUnlocked,
  onGameSessionChanged,
  onNativeFileDrop,
  type DragDropPayload,
} from "@/lib/tauri/events";
export {
  pickAchievementFile,
  pickArtworkImage,
  pickEmulatorExecutable,
  pickFolder,
  pickGameOrRomFile,
} from "@/lib/tauri/pickers";
export { isTauriRuntime, toAssetUrl } from "@/lib/tauri/runtime";
export { windowControls } from "@/lib/tauri/window";
