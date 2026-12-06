import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Search, Sparkles, X } from "lucide-react";
import { Button, Checkbox, cn, Modal, MODAL_PANEL_CLASS } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";

/**
 * Asks permission before searching for covers online.
 *
 * Also shows a live progress pill while downloads run. The user can edit the
 * search name for each game, remember the choice, and optionally update the
 * stored game titles to match.
 */
export const CoverPermissionModal: React.FC = () => {
  const coverPrompt = useLibraryStore((s) => s.coverPrompt);
  const coverProgress = useLibraryStore((s) => s.coverProgress);
  const confirmCoverPrompt = useLibraryStore((s) => s.confirmCoverPrompt);
  const declineCoverPrompt = useLibraryStore((s) => s.declineCoverPrompt);
  const lastInputDevice = useLibraryStore((s) => s.lastInputDevice);

  const [rememberChoice, setRememberChoice] = useState(false);
  const [updateTitles, setUpdateTitles] = useState(true);
  const [queries, setQueries] = useState<Record<string, string>>({});
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  // Seed the editable queries when a new prompt opens and focus the first one.
  useEffect(() => {
    if (!coverPrompt) return;
    const init: Record<string, string> = {};
    for (const item of coverPrompt.items) {
      init[item.gameId] = item.title;
    }
    setQueries(init);
    setRememberChoice(false);
    setUpdateTitles(true);

    // Small delay so the input exists before focusing it.
    const timer = window.setTimeout(() => {
      firstInputRef.current?.focus();
      firstInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [coverPrompt]);

  const count = coverPrompt?.items.length ?? 0;

  // Only offer "update titles" when the user changed a search name.
  const hasAnyEditedName = Boolean(
    coverPrompt?.items.some((it) => {
      const edited = (queries[it.gameId] ?? "").trim();
      return edited && edited !== it.title;
    })
  );

  const handleAccept = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    void confirmCoverPrompt({
      rememberChoice,
      customQueries: queries,
      updateTitles,
    });
  };

  const handleDecline = () => {
    declineCoverPrompt(rememberChoice);
  };

  return (
    <>
      {/* Live progress while covers are being searched/downloaded. */}
      {coverProgress.active && (
        <div className="pointer-events-none fixed top-12 left-1/2 z-50 -translate-x-1/2">
          <div className="flex items-center gap-3 rounded-full border border-white bg-white/92 px-5 py-2 shadow-[0_14px_34px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-white/[0.10] dark:bg-[#181b22]/95 dark:shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
            <Loader2 className="h-4 w-4 animate-spin text-[#eb5747]" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Finding cover ({coverProgress.current}/{coverProgress.total})
            </span>
            {coverProgress.currentTitle && (
              <span className="max-w-[190px] truncate text-xs text-slate-500 dark:text-slate-400">
                • {coverProgress.currentTitle}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Permission dialog with editable per-game search names. */}
      {coverPrompt && (
        <Modal open onClose={handleDecline}>
          <form
            onSubmit={handleAccept}
            className={cn(
              MODAL_PANEL_CLASS,
              "w-full max-w-lg overflow-hidden p-7"
            )}
          >
            <Button
              variant="iconMuted"
              onClick={handleDecline}
              className="absolute top-4 right-4 h-8 w-8"
              title="No Thanks (Esc)"
            >
              <X className="h-4 w-4" />
            </Button>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f06252]/12 text-[#eb5747]">
              <ImagePlus className="h-6 w-6" />
            </div>

            <h2 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {count === 1
                ? "Automatically Find Game Cover?"
                : `Automatically Find Covers for ${count} Games?`}
            </h2>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {count === 1
                ? "Confirm or type the exact game name below so Aurora Desk finds the right official box art & banner."
                : "Review or edit the game names below before Aurora Desk searches for official box art covers."}
            </p>

            {/* One input for a single game, otherwise a scrollable list. */}
            {count === 1 ? (
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                    Game Name to Search
                  </label>
                  <span className="max-w-[220px] truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    {coverPrompt.items[0].fileName}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500" />
                  <input
                    ref={firstInputRef}
                    type="text"
                    required
                    value={queries[coverPrompt.items[0].gameId] ?? ""}
                    onChange={(e) =>
                      setQueries((prev) => ({
                        ...prev,
                        [coverPrompt.items[0].gameId]: e.target.value,
                      }))
                    }
                    placeholder="Enter exact game title (e.g. Hades, Elden Ring...)"
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-semibold text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#12151b] dark:text-slate-100 dark:placeholder-slate-500"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/80 p-3 dark:border-white/[0.08] dark:bg-[#12151b]/80">
                {coverPrompt.items.map((item, idx) => (
                  <div key={item.gameId} className="space-y-1">
                    <div className="truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
                      {item.fileName}
                    </div>
                    <input
                      ref={idx === 0 ? firstInputRef : undefined}
                      type="text"
                      value={queries[item.gameId] ?? ""}
                      onChange={(e) =>
                        setQueries((prev) => ({
                          ...prev,
                          [item.gameId]: e.target.value,
                        }))
                      }
                      placeholder="Enter game name..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#181b22] dark:text-slate-100 dark:placeholder-slate-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Option: Update library title when edited */}
            {hasAnyEditedName && (
              <Checkbox
                checked={updateTitles}
                onToggle={() => setUpdateTitles((v) => !v)}
                className="mt-3.5 font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                Also update {count === 1 ? "game title" : "edited game titles"} in library
              </Checkbox>
            )}

            {/* Option: Remember automatic cover policy */}
            {coverPrompt.reason !== "manual" && (
              <Checkbox
                checked={rememberChoice}
                onToggle={() => setRememberChoice((v) => !v)}
                className="mt-2.5 font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Remember my choice for future games
              </Checkbox>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                onClick={handleDecline}
                className="px-5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                No Thanks
                {lastInputDevice !== "keyboard" && (
                  <span className="ml-1.5 text-[10px] text-slate-400">
                    ({lastInputDevice === "playstation" ? "○" : "B"})
                  </span>
                )}
              </Button>

              <Button
                id="aurora-cover-prompt-submit"
                type="submit"
                variant="primary"
                className="inline-flex items-center gap-1.5 px-6 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.36)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Yes, Find {count === 1 ? "Cover" : "Covers"}</span>
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
};
