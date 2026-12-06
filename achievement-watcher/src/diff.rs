use std::collections::{HashMap, HashSet};

use crate::types::ParsedAchievement;

/// Result of comparing a parsed snapshot against the prior baseline state.
#[derive(Debug, Clone)]
pub struct DiffResult {
    /// `true` on the initial scan for a target (records baseline silently with no unlock events).
    pub is_baseline: bool,
    /// Items that genuinely transitioned from `locked` -> `unlocked` after the baseline.
    pub newly_unlocked: Vec<ParsedAchievement>,
}

#[derive(Debug, Default)]
struct TargetState {
    initialized: bool,
    unlocked_keys: HashSet<String>,
}

/// Tracks per-target achievement unlock state so the initial scan establishes
/// a silent baseline without popup spam and only subsequent `locked -> unlocked`
/// transitions emit unlock events.
#[derive(Debug, Default)]
pub struct BaselineDiffTracker {
    targets: HashMap<String, TargetState>,
}

impl BaselineDiffTracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn is_initialized(&self, target_id: &str) -> bool {
        self.targets
            .get(target_id)
            .map(|t| t.initialized)
            .unwrap_or(false)
    }

    /// Compares `items` against previously known state for `target_id`.
    ///
    /// First scan sets `is_baseline = true` and yields zero `newly_unlocked` items.
    /// Subsequent scans only emit items whose normalized `api_name` transitioned
    /// from locked/unknown to `unlocked = true`.
    pub fn apply_snapshot(&mut self, target_id: &str, items: &[ParsedAchievement]) -> DiffResult {
        let state = self.targets.entry(target_id.to_string()).or_default();

        if !state.initialized {
            for item in items {
                if item.unlocked {
                    state.unlocked_keys.insert(normalize_key(&item.api_name));
                }
            }
            state.initialized = true;
            return DiffResult {
                is_baseline: true,
                newly_unlocked: Vec::new(),
            };
        }

        let mut newly_unlocked = Vec::new();
        for item in items {
            if !item.unlocked {
                continue;
            }
            let key = normalize_key(&item.api_name);
            if state.unlocked_keys.insert(key) {
                newly_unlocked.push(item.clone());
            }
        }

        DiffResult {
            is_baseline: false,
            newly_unlocked,
        }
    }

    /// Drops tracked state when a watch target is removed.
    pub fn clear_target(&mut self, target_id: &str) {
        self.targets.remove(target_id);
    }
}

fn normalize_key(api_name: &str) -> String {
    api_name.trim().to_ascii_lowercase()
}

#[cfg(test)]
mod tests {
    use super::BaselineDiffTracker;
    use crate::types::ParsedAchievement;

    fn item(name: &str, unlocked: bool) -> ParsedAchievement {
        ParsedAchievement {
            api_name: name.to_string(),
            title: Some(name.to_string()),
            description: None,
            icon_url: None,
            unlocked,
            unlocked_at: None,
        }
    }

    #[test]
    fn establishes_silent_baseline_then_emits_only_new_unlocks() {
        let mut tracker = BaselineDiffTracker::new();

        // First scan: ACH_1 already unlocked, ACH_2 locked -> must stay silent
        let baseline = tracker.apply_snapshot("game-1", &[item("ACH_1", true), item("ACH_2", false)]);
        assert!(baseline.is_baseline);
        assert!(baseline.newly_unlocked.is_empty());

        // Identical scan -> no events
        let same = tracker.apply_snapshot("game-1", &[item("ACH_1", true), item("ACH_2", false)]);
        assert!(!same.is_baseline);
        assert!(same.newly_unlocked.is_empty());

        // ACH_2 unlocks -> emits only ACH_2
        let unlocked = tracker.apply_snapshot(
            "game-1",
            &[item("ACH_1", true), item("ACH_2", true), item("ACH_3", false)],
        );
        assert!(!unlocked.is_baseline);
        assert_eq!(unlocked.newly_unlocked.len(), 1);
        assert_eq!(unlocked.newly_unlocked[0].api_name, "ACH_2");

        // Re-scanning with ACH_2 still unlocked is idempotent
        let repeat = tracker.apply_snapshot("game-1", &[item("ACH_1", true), item("ACH_2", true)]);
        assert!(repeat.newly_unlocked.is_empty());
    }

    #[test]
    fn emits_multiple_simultaneous_unlocks() {
        let mut tracker = BaselineDiffTracker::new();
        tracker.apply_snapshot("game-2", &[item("A", false), item("B", false)]);

        let diff = tracker.apply_snapshot("game-2", &[item("A", true), item("B", true)]);
        assert_eq!(diff.newly_unlocked.len(), 2);
    }
}
