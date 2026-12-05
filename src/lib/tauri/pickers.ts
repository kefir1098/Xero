import { open } from "@tauri-apps/plugin-dialog";

import { isTauriRuntime } from "@/lib/tauri/runtime";

/**
 * Native file/folder pickers. Each helper returns `null` when the user cancels
 * or when the app is running in a plain browser preview.
 */

const ROM_EXTENSIONS = [
  "exe",
  "lnk",
  "bat",
  "iso",
  "chd",
  "rvz",
  "gcz",
  "wbfs",
  "nsp",
  "xci",
  "xex",
  "xiso",
  "cso",
  "pbp",
  "bin",
  "cue",
  "pkg",
  "wua",
  "wux",
  "rpx",
  "gba",
  "gbc",
  "gb",
  "sfc",
  "smc",
  "nes",
  "z64",
  "n64",
  "nds",
  "zip",
];

/** Picks a game executable or ROM, optionally extending the extension list. */
export async function pickGameOrRomFile(extraExtensions: string[] = []): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const extensions = Array.from(
    new Set([
      ...ROM_EXTENSIONS,
      ...extraExtensions.map((e) => e.replace(/^\./, "").toLowerCase()).filter(Boolean),
    ])
  );

  const selected = await open({
    multiple: false,
    directory: false,
    title: "Select Game Executable or ROM",
    filters: [
      { name: "Games & ROMs", extensions },
      { name: "Windows Executables", extensions: ["exe", "lnk", "bat", "cmd"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });

  return typeof selected === "string" ? selected : null;
}

/** Picks an emulator executable. */
export async function pickEmulatorExecutable(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Select Emulator Executable (.exe)",
    filters: [
      { name: "Windows Executable", extensions: ["exe", "bat", "cmd"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });

  return typeof selected === "string" ? selected : null;
}

/** Picks a cover or banner image. */
export async function pickArtworkImage(title = "Select Artwork Image"): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    title,
    filters: [
      { name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "avif"] },
    ],
  });

  return typeof selected === "string" ? selected : null;
}

/** Picks a folder to register as a watched library. */
export async function pickFolder(title = "Select Folder to Scan"): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: true,
    title,
  });

  return typeof selected === "string" ? selected : null;
}

/** Picks a local achievement file (JSON / INI / CSV / TXT). */
export async function pickAchievementFile(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Load Achievements from File (JSON / INI / CSV / TXT)",
    filters: [
      {
        name: "Achievement Files",
        extensions: ["json", "ini", "csv", "txt"],
      },
      { name: "All Files", extensions: ["*"] },
    ],
  });

  return typeof selected === "string" ? selected : null;
}
