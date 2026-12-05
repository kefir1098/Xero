//! Title normalization and fuzzy ranking for artwork search candidates.

/// Normalizes executable/ROM titles into clean search queries:
/// - Splits CamelCase & number transitions (`Cyberpunk2077` -> `Cyberpunk 2077`, `EldenRing` -> `Elden Ring`)
/// - Strips Unreal/Unity shipping suffixes (`-Win64-Shipping`, `Shipping`, `Launcher`, `x64`, `dx12`)
pub fn normalize_search_title(raw_title: &str) -> String {
    let mut base = raw_title.trim().to_string();

    let noise_suffixes = [
        "-win64-shipping",
        "_win64_shipping",
        "win64-shipping",
        "-shipping",
        "launcher",
        "_x64",
        "-x64",
        "_dx12",
        "_dx11",
    ];
    let lower = base.to_lowercase();
    for suffix in noise_suffixes {
        if lower.ends_with(suffix) && base.len() > suffix.len() + 2 {
            base.truncate(base.len() - suffix.len());
            break;
        }
    }

    // Split CamelCase and letter-to-digit boundaries if there are no spaces yet
    let mut out = String::with_capacity(base.len() + 8);
    let chars: Vec<char> = base.chars().collect();
    for i in 0..chars.len() {
        let ch = chars[i];
        if i > 0 {
            let prev = chars[i - 1];
            let next_is_lower = chars.get(i + 1).map(|c| c.is_lowercase()).unwrap_or(false);

            let camel_boundary = (prev.is_lowercase() && ch.is_uppercase())
                || (prev.is_uppercase() && ch.is_uppercase() && next_is_lower && prev != 'I');
            let digit_boundary = prev.is_alphabetic() && ch.is_ascii_digit();

            if (camel_boundary || digit_boundary) && prev != ' ' && prev != '-' {
                out.push(' ');
            }
        }
        out.push(ch);
    }

    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Scores how well a provider candidate name matches the search query.
/// Penalizes non-game extras (soundtracks, demos, artbooks, DLC, servers, tools).
pub(super) fn score_title_candidate(query: &str, candidate_name: &str) -> i32 {
    let q = query
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace())
        .collect::<String>();
    let c = candidate_name
        .to_lowercase()
        .chars()
        .filter(|ch| ch.is_alphanumeric() || ch.is_whitespace())
        .collect::<String>();

    let q_trim = q.split_whitespace().collect::<Vec<_>>().join(" ");
    let c_trim = c.split_whitespace().collect::<Vec<_>>().join(" ");

    let mut score = 0i32;
    if c_trim == q_trim {
        score += 100;
    } else if c_trim.starts_with(&q_trim) {
        score += 75;
    } else if c_trim.contains(&q_trim) {
        score += 55;
    } else if q_trim.contains(&c_trim) && c_trim.len() >= 4 {
        score += 40;
    }

    // Word overlap bonus
    let q_words: Vec<&str> = q_trim.split_whitespace().collect();
    if !q_words.is_empty() {
        let matched = q_words.iter().filter(|w| c_trim.contains(*w)).count();
        score += ((matched * 30) / q_words.len()) as i32;
    }

    // Penalize non-game extras (Soundtrack, Demo, Artbook, DLC, Server, Tool)
    for penalty_word in [
        "soundtrack",
        "ost",
        "artbook",
        "demo",
        "dedicated server",
        "playtest",
        "prologue",
        "wallpaper",
        "pack",
        "upgrade",
    ] {
        if c_trim.contains(penalty_word) && !q_trim.contains(penalty_word) {
            score -= 45;
        }
    }

    score
}

#[cfg(test)]
mod tests {
    use super::{normalize_search_title, score_title_candidate};

    #[test]
    fn normalizes_camelcase_and_shipping_exe_names() {
        assert_eq!(normalize_search_title("EldenRing"), "Elden Ring");
        assert_eq!(normalize_search_title("Cyberpunk2077"), "Cyberpunk 2077");
        assert_eq!(
            normalize_search_title("HogwartsLegacy-Win64-Shipping"),
            "Hogwarts Legacy"
        );
        assert_eq!(normalize_search_title("Hades"), "Hades");
    }

    #[test]
    fn prefers_base_game_over_soundtrack() {
        let base = score_title_candidate("Hades", "Hades");
        let ost = score_title_candidate("Hades", "Hades Original Soundtrack");
        assert!(base > ost);
    }
}
