import { open } from "@tauri-apps/plugin-dialog";

import { isTauriRuntime } from "@/lib/tauri/runtime";

const ROM_EXTENSIONS = [
  "exe", "lnk", "bat", "iso", "chd", "rvz", "gcz", "wbfs", "nsp", "xci",
  "xex", "xiso", "cso", "pbp", "bin", "cue", "pkg", "wua", "wux", "rpx",
  "gba", "gbc", "gb", "sfc", "smc", "nes", "z64", "n64", "nds", "zip",
];

async function pickPath(
  opts: Parameters<typeof open>[0]
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({ multiple: false, ...opts });
  return typeof selected === "string" ? selected : null;
}

export function pickGameOrRomFile(extraExtensions: string[] = []): Promise<string | null> {
  const extensions = Array.from(
    new Set([
      ...ROM_EXTENSIONS,
      ...extraExtensions.map((e) => e.replace(/^\./, "").toLowerCase()).filter(Boolean),
    ])
  );
  return pickPath({
    directory: false,
    title: "Select Game Executable or ROM",
    filters: [
      { name: "Games & ROMs", extensions },
      { name: "Windows Executables", extensions: ["exe", "lnk", "bat", "cmd"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
}

export const pickEmulatorExecutable = () =>
  pickPath({
    directory: false,
    title: "Select Emulator Executable (.exe)",
    filters: [
      { name: "Windows Executable", extensions: ["exe", "bat", "cmd"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });

export const pickArtworkImage = (title = "Select Artwork Image") =>
  pickPath({
    directory: false,
    title,
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "avif"] }],
  });

export const pickFolder = (title = "Select Folder to Scan") =>
  pickPath({ directory: true, title });

export const pickAchievementFile = () =>
  pickPath({
    directory: false,
    title: "Load Achievements from File (JSON / INI / CSV / TXT)",
    filters: [
      { name: "Achievement Files", extensions: ["json", "ini", "csv", "txt"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
