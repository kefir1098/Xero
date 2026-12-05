import type { StateCreator } from "zustand";

import type { LibraryStoreState } from "@/store/types";

/**
 * Zustand slice creator typed against the combined store. Each slice owns a
 * `Pick` of the full state, so the spread in `useLibraryStore` is type-checked.
 */
export type StoreSlice<T> = StateCreator<LibraryStoreState, [], [], T>;
