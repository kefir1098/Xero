use std::collections::VecDeque;
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use crate::types::{UnlockedAchievementEvent, WatcherEvent};

struct QueueState {
    pending: VecDeque<UnlockedAchievementEvent>,
    stopped: bool,
}

/// Thread-safe FIFO notification queue that spaces simultaneous achievement
/// unlock emissions by a configurable delay (`interval`) so downstream UI popups
/// never overlap or flood the screen.
pub struct NotificationQueue {
    state: Arc<(Mutex<QueueState>, Condvar)>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl NotificationQueue {
    pub fn start<F>(interval: Duration, emit: F) -> Self
    where
        F: Fn(WatcherEvent) + Send + Sync + 'static,
    {
        let state = Arc::new((
            Mutex::new(QueueState {
                pending: VecDeque::new(),
                stopped: false,
            }),
            Condvar::new(),
        ));

        let worker_state = Arc::clone(&state);
        let handle = thread::Builder::new()
            .name("achievement-watcher-queue".to_string())
            .spawn(move || {
                let (lock, cv) = &*worker_state;
                loop {
                    let next_event = {
                        let mut guard = match lock.lock() {
                            Ok(g) => g,
                            Err(_) => return,
                        };

                        while guard.pending.is_empty() && !guard.stopped {
                            guard = match cv.wait(guard) {
                                Ok(g) => g,
                                Err(_) => return,
                            };
                        }

                        if guard.stopped {
                            return;
                        }

                        guard.pending.pop_front()
                    };

                    if let Some(event) = next_event {
                        emit(WatcherEvent::AchievementUnlocked(event));

                        // Sleep cleanly between pops, waking early on shutdown
                        if !interval.is_zero() {
                            let mut guard = match lock.lock() {
                                Ok(g) => g,
                                Err(_) => return,
                            };
                            if !guard.stopped && !guard.pending.is_empty() {
                                let (g, _) = match cv.wait_timeout(guard, interval) {
                                    Ok(res) => res,
                                    Err(_) => return,
                                };
                                guard = g;
                                if guard.stopped {
                                    return;
                                }
                            } else if !guard.stopped {
                                // Still preserve cooldown if another unlock arrives immediately after this one
                                let _ = cv.wait_timeout(guard, interval);
                            }
                        }
                    }
                }
            })
            .ok();

        Self {
            state,
            worker: Mutex::new(handle),
        }
    }

    /// Enqueues a newly unlocked achievement for sequential emission.
    pub fn enqueue(&self, event: UnlockedAchievementEvent) {
        let (lock, cv) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            if !guard.stopped {
                guard.pending.push_back(event);
                cv.notify_one();
            }
        }
    }

    /// Signals the queue worker to exit and waits for it to finish.
    pub fn shutdown(&self) {
        let (lock, cv) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            guard.stopped = true;
            cv.notify_all();
        }
        if let Ok(mut handle_guard) = self.worker.lock() {
            if let Some(handle) = handle_guard.take() {
                let _ = handle.join();
            }
        }
    }
}

impl Drop for NotificationQueue {
    fn drop(&mut self) {
        self.shutdown();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    use super::NotificationQueue;
    use crate::types::{UnlockedAchievementEvent, WatcherEvent};

    fn sample_event(name: &str) -> UnlockedAchievementEvent {
        UnlockedAchievementEvent {
            target_id: "game-1".to_string(),
            game_title: "Test Game".to_string(),
            api_name: name.to_string(),
            title: name.to_string(),
            description: String::new(),
            icon_url: String::new(),
            unlocked_at: None,
            unlocked_count: 1,
            total_count: 3,
            is_test: false,
        }
    }

    #[test]
    fn emits_simultaneous_unlocks_sequentially_with_spacing() {
        let received: Arc<Mutex<Vec<(String, Instant)>>> = Arc::new(Mutex::new(Vec::new()));
        let rec_clone = Arc::clone(&received);

        let queue = NotificationQueue::start(Duration::from_millis(45), move |ev| {
            if let WatcherEvent::AchievementUnlocked(u) = ev {
                rec_clone.lock().unwrap().push((u.api_name, Instant::now()));
            }
        });

        queue.enqueue(sample_event("FIRST"));
        queue.enqueue(sample_event("SECOND"));
        queue.enqueue(sample_event("THIRD"));

        std::thread::sleep(Duration::from_millis(190));
        queue.shutdown();

        let items = received.lock().unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].0, "FIRST");
        assert_eq!(items[1].0, "SECOND");
        assert_eq!(items[2].0, "THIRD");
        assert!(items[1].1.duration_since(items[0].1) >= Duration::from_millis(35));
        assert!(items[2].1.duration_since(items[1].1) >= Duration::from_millis(35));
    }
}
