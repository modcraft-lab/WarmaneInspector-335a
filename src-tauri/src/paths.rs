use chrono::Local;
use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::OnceLock;

static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();
const MAX_LOG_BYTES: u64 = 256 * 1024;

pub fn is_packaged_runtime() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            let norm = exe_dir.to_string_lossy().to_lowercase();
            if norm.ends_with("target\\release")
                && !exe_dir.join("data").exists()
                && exe_dir.join("..\\..\\tauri.conf.json").exists()
            {
                return false;
            }
        }
    }
    true
}

/// Resolves the portable `data/` directory:
/// - In dev mode (`cargo run` / `tauri dev`): `<projectRoot>/data`
/// - In portable `.exe` mode: `<exeDir>/data` right next to `WarmaneInspector.exe`
pub fn get_data_dir() -> PathBuf {
    DATA_DIR
        .get_or_init(|| {
            if let Ok(exe) = std::env::current_exe() {
                if let Some(exe_dir) = exe.parent() {
                    if !is_packaged_runtime() {
                        for anc in exe_dir.ancestors() {
                            if anc.join("tauri.conf.json").exists() {
                                if let Some(proj_root) = anc.parent() {
                                    let d = proj_root.join("data");
                                    let _ = fs::create_dir_all(&d);
                                    return d;
                                }
                            }
                        }
                    }
                    let portable_data = exe_dir.join("data");
                    let _ = fs::create_dir_all(&portable_data);
                    return portable_data;
                }
            }
            let fallback = PathBuf::from("data");
            let _ = fs::create_dir_all(&fallback);
            fallback
        })
        .clone()
}

pub fn get_webview_profile_dir() -> PathBuf {
    let p = get_data_dir().join("webview-profile");
    let _ = fs::create_dir_all(&p);
    p
}

pub fn rlog(msg: &str) {
    let log_path = get_data_dir().join("runtime.log");
    let _ = fs::create_dir_all(get_data_dir());
    if let Ok(meta) = fs::metadata(&log_path) {
        if meta.len() > MAX_LOG_BYTES {
            if let Ok(raw) = fs::read_to_string(&log_path) {
                let keep = (MAX_LOG_BYTES / 2) as usize;
                if raw.len() > keep {
                    let mut start = raw.len() - keep;
                    while start < raw.len() && !raw.is_char_boundary(start) {
                        start += 1;
                    }
                    let _ = fs::write(&log_path, &raw[start..]);
                }
            }
        }
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&log_path) {
        let ts = Local::now().format("%H:%M:%S");
        let _ = writeln!(f, "[{}] {}", ts, msg);
    }
}

pub fn get_all_wow_paths(configured_wow_path: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    let mut push = |raw: &str| {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return;
        }
        let pb = PathBuf::from(trimmed);
        let key = pb.to_string_lossy().to_lowercase();
        if !seen.contains(&key) && pb.exists() {
            seen.insert(key);
            out.push(pb);
        }
    };

    if !configured_wow_path.trim().is_empty() {
        push(configured_wow_path);
    }
    // Optional extra WoW 3.3.5a client folders for multi-client setups (semicolon-separated)
    if let Ok(extra) = std::env::var("WARMANE_EXTRA_WOW_PATHS") {
        for raw in extra.split(';') {
            push(raw);
        }
    }
    out
}
