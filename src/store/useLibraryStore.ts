import { create } from "zustand";

import type { LibraryStoreState } from "@/store/types";
import { createCoverSlice } from "@/store/slices/coverSlice";
import { createDerivedSlice } from "@/store/slices/derivedSlice";
import { createLibrarySlice } from "@/store/slices/librarySlice";
import { createUiSlice } from "@/store/slices/uiSlice";

/**
 * Central Zustand store composed from small slices:
 *
 * - `uiSlice`        navigation, persisted preferences, modals, toasts
 * - `derivedSlice`   computed filter tabs and focused game
 * - `coverSlice`     automatic cover lookup prompt + fetch queue
 * - `librarySlice`   backend data and all Rust IPC actions
 *
 * Components should keep selecting narrow fields from this hook to avoid
 * unnecessary re-renders.
 */
export const useLibraryStore = create<LibraryStoreState>()((...args) => ({
  ...createUiSlice(...args),
  ...createDerivedSlice(...args),
  ...createCoverSlice(...args),
  ...createLibrarySlice(...args),
}));

// Re-export the public store types so existing imports keep working.
export type {
  ConfirmCoverPromptOptions,
  CoverFetchProgress,
  CoverPromptItem,
  CoverPromptState,
  EditorModalState,
  LibraryStoreState,
  SettingsTab,
  ToastNotice,
} from "@/store/types";
