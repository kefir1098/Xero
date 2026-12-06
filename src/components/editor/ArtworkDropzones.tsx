import React from "react";
import { ImagePlus, Loader2, Sparkles, Trash2, Upload } from "lucide-react";

import type { UpsertGamePayload } from "@/types/models";
import { TextInput } from "@/components/ui";

interface ArtworkDropzonesProps {
  form: UpsertGamePayload;
  setForm: React.Dispatch<React.SetStateAction<UpsertGamePayload>>;
  coverPreview: string;
  bannerPreview: string;
  onPickCover: () => void;
  onPickBanner: () => void;
  confirmAutoArt: boolean;
  setConfirmAutoArt: (value: boolean) => void;
  coverSearchQuery: string;
  setCoverSearchQuery: (value: string) => void;
  findingArt: boolean;
  onAutoFindClick: () => void;
  onRunAutoArtwork: (overrideQuery?: string) => void;
}

/**
 * Left column of the game editor: click/drop cover & banner zones plus the
 * auto-find cover search panel.
 */
export const ArtworkDropzones: React.FC<ArtworkDropzonesProps> = ({
  form,
  setForm,
  coverPreview,
  bannerPreview,
  onPickCover,
  onPickBanner,
  confirmAutoArt,
  setConfirmAutoArt,
  coverSearchQuery,
  setCoverSearchQuery,
  findingArt,
  onAutoFindClick,
  onRunAutoArtwork,
}) => {
  return (
    <div className="space-y-4 lg:col-span-4">
      {/* ---- Box art cover -------------------------------------------------- */}
      <div data-artwork-zone="cover" className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Box Art Cover (2:3)
          </label>
          {form.coverPath && (
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, coverPath: "" }))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <div
          onClick={onPickCover}
          className="group relative mx-auto aspect-[2/3] w-44 cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white shadow-xs transition hover:border-[#f06252] dark:border-white/[0.15] dark:bg-[#1c2029]"
        >
          {coverPreview ? (
            <img
              src={coverPreview}
              alt="Cover preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-4 text-center">
              <ImagePlus className="h-7 w-7 text-[#f06252]" />
              <span className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Click or Drop Cover
              </span>
              <span className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                PNG, JPG, WEBP
              </span>
            </div>
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition group-hover:opacity-100 dark:bg-black/60">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-slate-900 shadow-md dark:bg-[#222732] dark:text-white">
              <Upload className="h-3.5 w-3.5 text-[#f06252]" />
              Choose Cover
            </span>
          </div>
        </div>

        {/* Auto-Find Cover Button + Ask-First Confirmation */}
        {!confirmAutoArt ? (
          <button
            type="button"
            disabled={findingArt}
            onClick={onAutoFindClick}
            className="mx-auto mt-2 flex w-44 items-center justify-center gap-1.5 rounded-full border border-[#f06252]/35 bg-[#f06252]/10 py-1.5 text-xs font-bold text-[#df4d3d] transition hover:bg-[#f06252]/18 disabled:opacity-50 dark:border-[#f06252]/45 dark:bg-[#f06252]/16 dark:text-[#ff7868] dark:hover:bg-[#f06252]/24"
          >
            {findingArt ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Auto-Find Cover</span>
              </>
            )}
          </button>
        ) : (
          <div className="mx-auto mt-2 w-56 rounded-2xl border border-[#f06252]/30 bg-white p-3 text-left shadow-xs dark:border-[#f06252]/40 dark:bg-[#1c2029]">
            <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              Game Name to Search
            </label>
            <TextInput
              autoFocus
              value={coverSearchQuery}
              onChange={(e) => setCoverSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void onRunAutoArtwork(coverSearchQuery);
                }
              }}
              placeholder="e.g. Resident Evil 4"
              className="mt-1.5 w-full px-2.5 py-1.5 font-semibold text-slate-900 dark:text-white"
            />
            <div className="mt-2.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmAutoArt(false)}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-300 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void onRunAutoArtwork(coverSearchQuery)}
                className="rounded-full bg-[#eb5747] px-3 py-1 text-[11px] font-bold text-white hover:brightness-105"
              >
                Search Cover
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---- Ambient banner ------------------------------------------------- */}
      <div data-artwork-zone="banner" className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Ambient Banner (16:9)
          </label>
          {form.bannerPath && (
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, bannerPath: "" }))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <div
          onClick={onPickBanner}
          className="group relative aspect-video w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white shadow-xs transition hover:border-[#f06252] dark:border-white/[0.15] dark:bg-[#1c2029]"
        >
          {bannerPreview ? (
            <img
              src={bannerPreview}
              alt="Banner preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-3 text-center">
              <ImagePlus className="h-6 w-6 text-sky-500" />
              <span className="mt-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Click or Drop 16:9 Banner
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Tints ambient backdrop wash
              </span>
            </div>
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition group-hover:opacity-100 dark:bg-black/60">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-slate-900 shadow-md dark:bg-[#222732] dark:text-white">
              <Upload className="h-3.5 w-3.5 text-[#f06252]" />
              Choose Banner
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
