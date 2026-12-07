import { getCurrentWindow } from "@tauri-apps/api/window";

import { isTauriRuntime } from "@/lib/tauri/runtime";

/** Thin wrappers around the native window controls used by the custom title bar. */
export const windowControls = {
  minimize: async () => {
    if (!isTauriRuntime()) return;
    await getCurrentWindow().minimize();
  },
  toggleMaximize: async () => {
    if (!isTauriRuntime()) return;
    await getCurrentWindow().toggleMaximize();
  },
  toggleFullscreen: async (): Promise<boolean> => {
    if (!isTauriRuntime()) return false;
    const win = getCurrentWindow();
    const current = await win.isFullscreen();
    await win.setFullscreen(!current);
    return !current;
  },
  setFullscreen: async (fullscreen: boolean) => {
    if (!isTauriRuntime()) return;
    await getCurrentWindow().setFullscreen(fullscreen);
  },
  isFullscreen: async (): Promise<boolean> => {
    if (!isTauriRuntime()) return false;
    return getCurrentWindow().isFullscreen();
  },
  close: async () => {
    if (!isTauriRuntime()) return;
    await getCurrentWindow().close();
  },
  show: async () => {
    if (!isTauriRuntime()) return;
    const win = getCurrentWindow();
    await win.show();
    await win.setFocus().catch(() => {});
  },
  startDragging: async () => {
    if (!isTauriRuntime()) return;
    await getCurrentWindow().startDragging();
  },
};
