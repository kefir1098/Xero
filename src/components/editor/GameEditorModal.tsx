import React, { useEffect, useState } from "react";

import { useArtworkUrl } from "@/lib/artwork";
import {
  Button,
  cn,
  Modal,
  MODAL_PANEL_CLASS,
  XeroCloseIcon,
  XeroSaveIcon,
  XeroStarIcon,
} from "@/components/ui";
import {
  api,
  pickArtworkImage,
  pickFolder,
  pickGameOrRomFile,
} from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { UpsertGamePayload } from "@/types/models";
import { ArtworkDropzones } from "./ArtworkDropzones";
import { GameMetadataFields } from "./GameMetadataFields";
import { registerEditorArtworkHandler } from "./editorArtworkDrop";

export { notifyEditorArtworkDrop } from "./editorArtworkDrop";

const EMPTY_FORM: UpsertGamePayload = {
  id: null,
  title: "",
  platform: "PC",
  emulatorId: null,
  executablePath: "",
  workingDir: "",
  launchArgs: "",
  description: "",
  releaseYear: null,
  genre: "",
  coverPath: "",
  bannerPath: "",
  isFavorite: false,
  categoryIds: [],
};

/** Add/edit metadata modal. Artwork and metadata columns are split for clarity. */
export const GameEditorModal: React.FC = () => {
  const editorModal = useLibraryStore((s) => s.editorModal);
  const closeEditorModal = useLibraryStore((s) => s.closeEditorModal);
  const emulators = useLibraryStore((s) => s.emulators);
  const categories = useLibraryStore((s) => s.categories);
  const saveGame = useLibraryStore((s) => s.saveGame);
  const showToast = useLibraryStore((s) => s.showToast);
  const autoCoverPolicy = useLibraryStore((s) => s.autoCoverPolicy);

  const [form, setForm] = useState<UpsertGamePayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmAutoArt, setConfirmAutoArt] = useState(false);
  const [coverSearchQuery, setCoverSearchQuery] = useState("");
  const [findingArt, setFindingArt] = useState(false);

  // Reset local form whenever the editor is opened for a different game.
  useEffect(() => {
    if (editorModal.open && editorModal.initialData) {
      setForm({ ...editorModal.initialData });
      setConfirmAutoArt(false);
      setCoverSearchQuery(editorModal.initialData.title ?? "");
      setFindingArt(false);
    }
  }, [editorModal.open, editorModal.initialData]);

  // Register the native drag-and-drop target while the modal is open.
  useEffect(() => {
    if (!editorModal.open) {
      registerEditorArtworkHandler(null);
      return;
    }

    registerEditorArtworkHandler(async (imagePath, target) => {
      try {
        const storedPath = await api.importArtwork(
          imagePath,
          target === "banner" ? "banners" : "covers"
        );
        setForm((prev) =>
          target === "banner"
            ? { ...prev, bannerPath: storedPath }
            : { ...prev, coverPath: storedPath }
        );
        showToast(
          `Imported ${target === "banner" ? "background banner" : "box art cover"}`,
          "success"
        );
      } catch (err) {
        showToast(String(err), "error");
      }
    });

    return () => {
      registerEditorArtworkHandler(null);
    };
  }, [editorModal.open, showToast]);

  const coverPreview = useArtworkUrl(form.coverPath);
  const bannerPreview = useArtworkUrl(form.bannerPath);

  if (!editorModal.open) return null;

  // ---- Path pickers -----------------------------------------------------------
  const handleBrowseExecutable = async () => {
    const allExts = emulators.flatMap((e) => e.extensions.split(","));
    const picked = await pickGameOrRomFile(allExts);
    if (!picked) return;

    try {
      const info = await api.inspectDroppedFile(picked);
      setForm((prev) => ({
        ...prev,
        executablePath: info.filePath,
        workingDir: prev.workingDir || info.workingDir,
        title: prev.title || info.inferredTitle,
        emulatorId: prev.emulatorId ?? info.matchedEmulatorId,
        platform:
          prev.platform === "PC" && info.inferredPlatform !== "PC"
            ? info.inferredPlatform
            : prev.platform,
      }));
    } catch {
      setForm((prev) => ({ ...prev, executablePath: picked }));
    }
  };

  const handleBrowseWorkingDir = async () => {
    const folder = await pickFolder("Select Working Directory");
    if (folder) {
      setForm((prev) => ({ ...prev, workingDir: folder }));
    }
  };

  const handlePickCover = async () => {
    const img = await pickArtworkImage("Select Box Art Cover (2:3)");
    if (!img) return;
    try {
      const imported = await api.importArtwork(img, "covers");
      setForm((prev) => ({ ...prev, coverPath: imported }));
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handlePickBanner = async () => {
    const img = await pickArtworkImage("Select Background Banner (16:9)");
    if (!img) return;
    try {
      const imported = await api.importArtwork(img, "banners");
      setForm((prev) => ({ ...prev, bannerPath: imported }));
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  // ---- Auto artwork ------------------------------------------------------------
  const runEditorAutoArtwork = async (overrideQuery?: string) => {
    const title = (overrideQuery ?? coverSearchQuery ?? form.title).trim();
    if (!title) {
      showToast("Enter a game name to search for its cover.", "info");
      return;
    }
    setConfirmAutoArt(false);
    setFindingArt(true);
    try {
      const res = await api.findArtworkByTitle(
        title,
        form.platform,
        form.executablePath
      );
      if (res.found) {
        setForm((prev) => ({
          ...prev,
          title: prev.title.trim() ? prev.title : title,
          coverPath: res.coverPath || prev.coverPath,
          bannerPath: prev.bannerPath || prev.bannerPath,
        }));
        showToast(`Found cover via ${res.source}`, "success");
      } else {
        setForm((prev) => ({
          ...prev,
          title: prev.title.trim() ? prev.title : title,
        }));
        showToast("No matching cover found — try adjusting the game name.", "info");
      }
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setFindingArt(false);
    }
  };

  const handleAutoFindClick = () => {
    setCoverSearchQuery(form.title.trim());
    if (autoCoverPolicy === "always" && form.title.trim()) {
      void runEditorAutoArtwork(form.title.trim());
    } else {
      setConfirmAutoArt(true);
    }
  };

  // ---- Field updates -----------------------------------------------------------
  const handleEmulatorChange = (emuId: string) => {
    if (!emuId) {
      setForm((prev) => ({ ...prev, emulatorId: null, platform: "PC" }));
      return;
    }
    const matched = emulators.find((e) => e.id === emuId);
    setForm((prev) => ({
      ...prev,
      emulatorId: emuId,
      platform: matched ? matched.platform : prev.platform,
    }));
  };

  const toggleCategory = (catId: string) => {
    setForm((prev) => {
      const has = prev.categoryIds.includes(catId);
      return {
        ...prev,
        categoryIds: has
          ? prev.categoryIds.filter((id) => id !== catId)
          : [...prev.categoryIds, catId],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveGame(form);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={editorModal.open} onClose={closeEditorModal}>
      <form
        onSubmit={handleSubmit}
        className={cn(
          MODAL_PANEL_CLASS,
          "flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden"
        )}
      >
        {/* ---- Header ------------------------------------------------------- */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white px-6 py-4 dark:border-white/[0.08] dark:bg-[#14171e]">
          <h2 className="text-sm font-extrabold tracking-[0.14em] uppercase text-slate-900 dark:text-slate-100">
            {editorModal.mode === "edit" ? "Edit Game Metadata" : "Add Game or ROM"}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({ ...prev, isFavorite: !prev.isFavorite }))
              }
              className={`flex cursor-pointer items-center gap-1.5 rounded-[6px] border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                form.isFavorite
                  ? "border-xero-accent/45 bg-xero-accent/14 text-xero-accent-text dark:border-xero-accent/45 dark:bg-xero-accent/16 dark:text-xero-accent-text-dark"
                  : "xero-btn-secondary text-slate-600 dark:text-slate-300"
              }`}
            >
              <XeroStarIcon
                filled={form.isFavorite}
                className="h-3.5 w-3.5"
              />
              <span>Favorite</span>
            </button>
            <Button
              variant="icon"
              onClick={closeEditorModal}
              className="h-8 w-8"
            >
              <XeroCloseIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* ---- Body --------------------------------------------------------- */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
          <ArtworkDropzones
            form={form}
            setForm={setForm}
            coverPreview={coverPreview}
            bannerPreview={bannerPreview}
            onPickCover={handlePickCover}
            onPickBanner={handlePickBanner}
            confirmAutoArt={confirmAutoArt}
            setConfirmAutoArt={setConfirmAutoArt}
            coverSearchQuery={coverSearchQuery}
            setCoverSearchQuery={setCoverSearchQuery}
            findingArt={findingArt}
            onAutoFindClick={handleAutoFindClick}
            onRunAutoArtwork={runEditorAutoArtwork}
          />
          <GameMetadataFields
            form={form}
            setForm={setForm}
            emulators={emulators}
            categories={categories}
            onBrowseExecutable={handleBrowseExecutable}
            onBrowseWorkingDir={handleBrowseWorkingDir}
            onEmulatorChange={handleEmulatorChange}
            onToggleCategory={toggleCategory}
          />
        </div>

        {/* ---- Footer ------------------------------------------------------- */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200/80 bg-white px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#14171e]">
          <Button
            onClick={closeEditorModal}
            className="px-4 py-2 text-xs font-semibold"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 disabled:opacity-50"
          >
            <XeroSaveIcon className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Game"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};
