use std::collections::HashSet;

pub fn normalize_term(s: &str) -> String {
    s.to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn extract_trigrams(s: &str) -> HashSet<[char; 3]> {
    let norm = normalize_term(s);
    if norm.is_empty() {
        return HashSet::new();
    }
    let padded = format!("  {} ", norm);
    let chars: Vec<char> = padded.chars().collect();
    let mut set = HashSet::with_capacity(chars.len());
    for w in chars.windows(3) {
        set.insert([w[0], w[1], w[2]]);
    }
    set
}

pub fn trigram_score(query: &str, candidate: &str) -> f64 {
    let q = normalize_term(query);
    let c = normalize_term(candidate);
    if q.is_empty() || c.is_empty() {
        return 0.0;
    }
    if q == c {
        return 1.5;
    }

    let mut boost = 0.0;
    if c.starts_with(&q) {
        boost += 0.48;
    } else if c.split(' ').any(|w| w.starts_with(&q)) {
        boost += 0.36;
    } else if c.contains(&q) {
        boost += 0.24;
    }

    if q.chars().count() < 2 {
        return if c.starts_with(&q) {
            1.0
        } else if c.contains(&q) {
            0.55
        } else {
            0.0
        };
    }

    let q_tri = extract_trigrams(&q);
    let c_tri = extract_trigrams(&c);
    if q_tri.is_empty() || c_tri.is_empty() {
        return boost;
    }

    let inter = q_tri.iter().filter(|t| c_tri.contains(*t)).count();
    let dice = (2.0 * inter as f64) / ((q_tri.len() + c_tri.len()) as f64);
    dice + boost
}

pub fn search_by_trigrams<T, F>(
    items: &[T],
    query: &str,
    get_fields: F,
    limit: usize,
    min_score: f64,
) -> Vec<(T, f64)>
where
    T: Clone,
    F: Fn(&T) -> Vec<String>,
{
    let q = normalize_term(query);
    if q.is_empty() {
        return items.iter().take(limit).cloned().map(|it| (it, 1.0)).collect();
    }

    let mut scored: Vec<(T, f64)> = Vec::new();
    for item in items {
        let fields = get_fields(item);
        let mut best = 0.0;
        for (i, field) in fields.iter().enumerate() {
            let weight = if i == 0 { 1.0 } else { 0.78 };
            let sc = trigram_score(&q, field) * weight;
            if sc > best {
                best = sc;
            }
        }
        if best >= min_score {
            scored.push((item.clone(), (best * 1000.0).round() / 1000.0));
        }
    }

    scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    scored.truncate(limit);
    scored
}
