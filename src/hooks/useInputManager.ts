import { useEffect, useRef } from "react";
import { windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { InputDeviceType } from "@/types/models";

/**
 * Guesses the controller family from the Gamepad API's device id string.
 * Used only to pick Xbox vs PlayStation button labels/colors.
 */
function detectControllerFamily(id: string): InputDeviceType {
  const lower = id.toLowerCase();
  if (
    lower.includes("054c") ||
    lower.includes("playstation") ||
    lower.includes("dualsense") ||
    lower.includes("dualshock") ||
    lower.includes("wireless controller")
  ) {
    return "playstation";
  }
  return "xbox";
}

/** True when typing in a field, so stage shortcuts must not fire. */
function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
}

/**
 * Global keyboard + gamepad controls.
 *
 * Keyboard: arrows/WASD move focus, Enter launches, F favorite, I details,
 * V toggles view, Q/E cycle tabs, Esc closes things, `/` or Ctrl+F searches.
 * Gamepad: d-pad/left stick navigate (with hold-repeat), A launch, B back,
 * X favorite, Y details, LB/RB cycle tabs, Start opens settings.
 *
 * Shortcuts are suppressed while typing in a field or while a launched game is
 * running, so inputs go to the right target.
 */
export function useInputManager(searchInputRef: React.RefObject<HTMLInputElement | null>) {
  // Previous frame's gamepad buttons, used to detect "just pressed" edges.
  const prevButtonsRef = useRef<boolean[]>([]);
  // Track how long a direction has been held to accelerate repeat rate.
  const heldDirectionRef = useRef<{
    dir: "left" | "right" | "up" | "down" | null;
    startedAt: number;
    lastFiredAt: number;
  }>({
    dir: null,
    startedAt: 0,
    lastFiredAt: 0,
  });

  useEffect(() => {
    // Mouse/keyboard activity switches the UI from controller labels back to
    // keyboard-friendly hints.
    const handlePointerActivity = () => {
      useLibraryStore.getState().setLastInputDevice("keyboard");
    };

    const handleKeyDown = async (e: KeyboardEvent) => {
      const store = useLibraryStore.getState();
      store.setLastInputDevice("keyboard");

      // Fullscreen shortcuts work everywhere: F11 or Alt+Enter
      if (e.key === "F11" || (e.altKey && e.key === "Enter")) {
        e.preventDefault();
        const nextFs = await windowControls.toggleFullscreen();
        store.setIsFullscreen(nextFs);
        return;
      }

      // Instant search shortcut: Ctrl+F
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (store.editorModal.open || store.settingsModal.open) return;
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      const typing = isEditableElement(e.target);

      if (e.key === "Escape") {
        if (typing && e.target instanceof HTMLElement) {
          e.target.blur();
          return;
        }
        if (store.coverPrompt) {
          store.declineCoverPrompt(false);
          return;
        }
        if (store.contextMenu) {
          store.closeContextMenu();
          return;
        }
        if (store.editorModal.open) {
          store.closeEditorModal();
          return;
        }
        if (store.settingsModal.open) {
          store.closeSettingsModal();
          return;
        }
        if (store.isDetailsOpen) {
          store.setDetailsOpen(false);
          return;
        }
        if (store.searchQuery) {
          store.setSearchQuery("");
          return;
        }
        if (store.activeTabId === "achievements") {
          store.setActiveTab("all");
          return;
        }
        if (store.activeTabId !== "all" && !store.getFocusedGame()) {
          store.setActiveTab("all");
          return;
        }
        return;
      }

      if (typing) return;
      if (store.activeGameId) return;
      if (!store.bootCompleted) return;

      if (store.coverPrompt) {
        if (e.key === "Enter") {
          e.preventDefault();
          const submitBtn = document.getElementById("aurora-cover-prompt-submit");
          if (submitBtn) submitBtn.click();
          else void store.confirmCoverPrompt({});
        }
        return;
      }

      // Block stage navigation while modal overlays are open
      if (store.editorModal.open || store.settingsModal.open) {
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      const keyLower = e.key.toLowerCase();

      // Page/tab cycling stays global across every tab, while grid/sidebar
      // navigation & Enter inside the Achievements Hub are handled by AchievementsView.
      if (e.key === "PageUp" || keyLower === "q" || e.key === "[") {
        e.preventDefault();
        store.cycleFilterTab(-1);
        return;
      }
      if (e.key === "PageDown" || keyLower === "e" || e.key === "]") {
        e.preventDefault();
        store.cycleFilterTab(1);
        return;
      }

      if (store.activeTabId === "achievements") {
        return;
      }

      if (e.key === "ArrowLeft" || keyLower === "a") {
        e.preventDefault();
        store.moveFocus(-1);
      } else if (e.key === "ArrowRight" || keyLower === "d") {
        e.preventDefault();
        store.moveFocus(1);
      } else if (e.key === "ArrowUp" || keyLower === "w") {
        e.preventDefault();
        const step = store.viewMode === "grid" ? -store.gridColumns : -5;
        store.moveFocus(step);
      } else if (e.key === "ArrowDown" || keyLower === "s") {
        e.preventDefault();
        const step = store.viewMode === "grid" ? store.gridColumns : 5;
        store.moveFocus(step);
      } else if (e.key === "Home") {
        e.preventDefault();
        store.setFocusedIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        store.setFocusedIndex(store.getFilteredGames().length - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const focused = store.getFocusedGame();
        if (focused) {
          void store.triggerLaunchWithEffect(focused.id);
        } else if (store.activeTabId !== "achievements") {
          if (store.searchQuery.trim()) store.setSearchQuery("");
          else if (store.activeTabId === "emulators") store.openSettingsModal("folders");
          else if (store.games.length === 0) store.openAddGameModal();
          else if (store.activeTabId !== "all") store.setActiveTab("all");
        }
      } else if (keyLower === "f") {
        e.preventDefault();
        const focused = store.getFocusedGame();
        if (focused) {
          void store.toggleFavorite(focused.id);
        }
      } else if (keyLower === "i") {
        e.preventDefault();
        store.toggleDetailsDrawer();
      } else if (keyLower === "v") {
        e.preventDefault();
        store.toggleViewMode();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerActivity, { passive: true });

    // ---- Gamepad polling ------------------------------------------------
    // `requestAnimationFrame` polls at display refresh; the deadzone ignores
    // stick drift, and held directions repeat faster the longer they're held.
    let rafId = 0;
    const DEADZONE = 0.38;

    const triggerDirection = (dir: "left" | "right" | "up" | "down") => {
      const store = useLibraryStore.getState();
      if (
        store.coverPrompt ||
        store.editorModal.open ||
        store.settingsModal.open ||
        store.activeTabId === "achievements"
      ) {
        return;
      }
      if (dir === "left") store.moveFocus(-1);
      else if (dir === "right") store.moveFocus(1);
      else if (dir === "up") {
        store.moveFocus(store.viewMode === "grid" ? -store.gridColumns : -5);
      } else if (dir === "down") {
        store.moveFocus(store.viewMode === "grid" ? store.gridColumns : 5);
      }
    };

    const pollGamepad = (now: number) => {
      const store = useLibraryStore.getState();

      // Suspend polling during a launched game so the gamepad drives the game,
      // not Aurora Desk.
      if (!store.activeGameId && typeof navigator.getGamepads === "function") {
        const pads = navigator.getGamepads();
        const pad = pads.find((p): p is Gamepad => p !== null && p.connected);

        if (pad) {
          const buttons = pad.buttons.map((b) => b.pressed || b.value > 0.5);
          const prev = prevButtonsRef.current;

          const justPressed = (idx: number) => Boolean(buttons[idx] && !prev[idx]);

          const axX = pad.axes[0] ?? 0;
          const axY = pad.axes[1] ?? 0;

          let activeDir: "left" | "right" | "up" | "down" | null = null;
          if (buttons[14] || axX < -DEADZONE) activeDir = "left";
          else if (buttons[15] || axX > DEADZONE) activeDir = "right";
          else if (buttons[12] || axY < -DEADZONE) activeDir = "up";
          else if (buttons[13] || axY > DEADZONE) activeDir = "down";

          const anyButtonDown = buttons.some(Boolean);
          if (anyButtonDown || activeDir !== null) {
            store.setLastInputDevice(detectControllerFamily(pad.id));
          }

          // Held-direction repeat: 275ms initial, then 125/65/38ms.
          const held = heldDirectionRef.current;
          if (activeDir === null) {
            held.dir = null;
          } else if (held.dir !== activeDir) {
            held.dir = activeDir;
            held.startedAt = now;
            held.lastFiredAt = now;
            triggerDirection(activeDir);
          } else {
            const heldDuration = now - held.startedAt;
            const interval =
              heldDuration > 1600
                ? 38
                : heldDuration > 900
                  ? 65
                  : heldDuration > 350
                    ? 125
                    : 275;
            if (now - held.lastFiredAt >= interval) {
              held.lastFiredAt = now;
              triggerDirection(activeDir);
            }
          }

          // Face & Shoulder Buttons
          if (!store.bootCompleted) {
            if (justPressed(0) || justPressed(1) || justPressed(9)) {
              store.markBootCompleted();
            }
          } else if (store.coverPrompt) {
            if (justPressed(0)) {
              const submitBtn = document.getElementById("aurora-cover-prompt-submit");
              if (submitBtn) submitBtn.click();
              else void store.confirmCoverPrompt({});
            } else if (justPressed(1)) {
              store.declineCoverPrompt(false);
            }
          } else if (justPressed(9)) {
            // Start / Options -> Toggle Settings & Library Manager
            if (store.settingsModal.open) {
              store.closeSettingsModal();
            } else if (!store.editorModal.open) {
              store.openSettingsModal("folders");
            }
          } else if (justPressed(1)) {
            // B / Circle -> Back / Close modal or drawer
            if (store.contextMenu) store.closeContextMenu();
            else if (store.editorModal.open) store.closeEditorModal();
            else if (store.settingsModal.open) store.closeSettingsModal();
            else if (store.isDetailsOpen) store.setDetailsOpen(false);
            else if (store.searchQuery) store.setSearchQuery("");
            else if (store.activeTabId === "achievements") store.setActiveTab("all");
            else if (
              store.activeTabId !== "all" &&
              !store.getFocusedGame()
            ) {
              store.setActiveTab("all");
            }
          } else if (!store.editorModal.open && !store.settingsModal.open) {
            if (justPressed(4)) {
              // LB / L1 -> Previous Filter Tab
              store.cycleFilterTab(-1);
            } else if (justPressed(5)) {
              // RB / R1 -> Next Filter Tab
              store.cycleFilterTab(1);
            } else if (store.activeTabId === "achievements") {
              // In Achievements Hub, Y opens Settings while A/D-Pad are handled locally.
              if (justPressed(3)) {
                store.openSettingsModal("preferences");
              }
            } else if (justPressed(0)) {
              // A / Cross -> Launch Focused Game, or trigger contextual empty-state action
              const focused = store.getFocusedGame();
              if (focused) {
                void store.triggerLaunchWithEffect(focused.id);
              } else if (store.searchQuery.trim()) {
                store.setSearchQuery("");
              } else if (store.activeTabId === "emulators") {
                store.openSettingsModal("folders");
              } else if (store.games.length === 0) {
                store.openAddGameModal();
              } else if (store.activeTabId !== "all") {
                store.setActiveTab("all");
              }
            } else if (justPressed(2)) {
              // X / Square -> Toggle Favorite
              const focused = store.getFocusedGame();
              if (focused) void store.toggleFavorite(focused.id);
            } else if (justPressed(3)) {
              // Y / Triangle -> Toggle Quick Details Drawer
              store.toggleDetailsDrawer();
            } else if (justPressed(8)) {
              // View / Share -> Toggle 3D Carousel / Clean Grid
              store.toggleViewMode();
            }
          }

          prevButtonsRef.current = buttons;
        }
      }

      rafId = window.requestAnimationFrame(pollGamepad);
    };

    rafId = window.requestAnimationFrame(pollGamepad);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerActivity);
      window.cancelAnimationFrame(rafId);
    };
  }, [searchInputRef]);
}
