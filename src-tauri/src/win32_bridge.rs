use std::collections::HashSet;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::ptr::{null, null_mut};
use url::Url;
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, HWND, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
    GetDC, GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS,
    SRCCOPY,
};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ,
};
use windows_sys::Win32::System::Threading::{
    AttachThreadInput, CreateEventW, GetCurrentThreadId, OpenEventW, SetEvent,
    WaitForSingleObject, EVENT_MODIFY_STATE, INFINITE,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYEVENTF_KEYUP};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, FindWindowExW, GetClientRect, GetForegroundWindow,
    GetWindowLongPtrW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
    SetForegroundWindow, SetLayeredWindowAttributes, SetWindowLongPtrW, SetWindowPos, ShowWindow,
    GWL_EXSTYLE, HWND_NOTOPMOST, HWND_TOPMOST, LWA_ALPHA, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SWP_SHOWWINDOW, SW_RESTORE, SW_SHOW, SW_SHOWNORMAL, WS_EX_LAYERED,
};

const CAPTURE_W: i32 = 1200;
const CAPTURE_H: i32 = 24;
const SHUTDOWN_EVENT_NAME: &str = "Local\\WarmaneInspector_ShutdownEvent";

#[derive(Debug, Clone)]
pub struct BeaconHit {
    pub name: String,
    pub realm: String,
    pub origin_x: i32,
    pub origin_y: i32,
}

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

/// Signals any already-running instance to exit cleanly when `--restart` is passed,
/// waiting up to 1.8s until its shutdown event handle is released.
pub fn handle_restart_flag_if_needed() {
    let name_w = to_wide(SHUTDOWN_EVENT_NAME);
    unsafe {
        let existing: HANDLE = OpenEventW(EVENT_MODIFY_STATE, 0, name_w.as_ptr());
        if !existing.is_null() {
            let _ = SetEvent(existing);
            let _ = CloseHandle(existing);
            for _ in 0..18 {
                std::thread::sleep(std::time::Duration::from_millis(100));
                let probe = OpenEventW(EVENT_MODIFY_STATE, 0, name_w.as_ptr());
                if probe.is_null() {
                    break;
                }
                let _ = CloseHandle(probe);
            }
        }
    }
}

/// Spawns a lightweight background listener on a named Win32 Event so a future `--restart`
/// invocation can ask this instance to exit cleanly and immediately release its mutex & hotkey.
pub fn spawn_shutdown_event_listener<F>(on_shutdown: F)
where
    F: FnOnce() + Send + 'static,
{
    std::thread::spawn(move || {
        let name_w = to_wide(SHUTDOWN_EVENT_NAME);
        unsafe {
            let ev: HANDLE = CreateEventW(null(), 1, 0, name_w.as_ptr());
            if !ev.is_null() {
                WaitForSingleObject(ev, INFINITE);
                let _ = CloseHandle(ev);
                on_shutdown();
            }
        }
    });
}

/// Smooth Win32 layered window transparency (`opacity` in `0.45..=1.0`).
pub fn set_window_opacity(hwnd_raw: isize, opacity: f64) {
    if hwnd_raw == 0 {
        return;
    }
    let hwnd = hwnd_raw as HWND;
    let clamped = opacity.clamp(0.45, 1.0);
    let alpha = (clamped * 255.0).round().clamp(115.0, 255.0) as u8;
    unsafe {
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        if (ex_style & (WS_EX_LAYERED as isize)) == 0 {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | (WS_EX_LAYERED as isize));
        }
        let _ = SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA);
    }
}

pub fn set_window_topmost(hwnd_raw: isize, enabled: bool) {
    if hwnd_raw == 0 {
        return;
    }
    let hwnd = hwnd_raw as HWND;
    let insert_after = if enabled { HWND_TOPMOST } else { HWND_NOTOPMOST };
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            insert_after,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

pub fn is_our_process_foreground() -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_null() {
            return false;
        }
        let mut fg_pid: u32 = 0;
        GetWindowThreadProcessId(fg, &mut fg_pid);
        fg_pid != 0 && fg_pid == std::process::id()
    }
}

/// Guaranteed pop-to-front above Windowed/Borderless Direct3D `Wow.exe`!
pub fn force_foreground(hwnd_raw: isize, keep_topmost: bool) -> bool {
    if hwnd_raw == 0 {
        return false;
    }
    let target_hwnd = hwnd_raw as HWND;
    unsafe {
        let fg_hwnd = GetForegroundWindow();
        let cur_thread = GetCurrentThreadId();
        let fg_thread = if !fg_hwnd.is_null() {
            GetWindowThreadProcessId(fg_hwnd, null_mut())
        } else {
            0
        };

        let attached = if fg_thread != 0 && fg_thread != cur_thread {
            AttachThreadInput(cur_thread, fg_thread, 1) != 0
        } else {
            false
        };

        // Synthetic Alt tap unlocks Windows ForegroundLockTimeout
        keybd_event(0x12, 0, 0, 0);
        keybd_event(0x12, 0, KEYEVENTF_KEYUP, 0);

        if IsIconic(target_hwnd) != 0 {
            let _ = ShowWindow(target_hwnd, SW_RESTORE);
        } else {
            let _ = ShowWindow(target_hwnd, SW_SHOW);
        }

        let _ = SetWindowPos(
            target_hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
        );
        let _ = BringWindowToTop(target_hwnd);
        let _ = SetForegroundWindow(target_hwnd);

        if attached {
            let _ = AttachThreadInput(cur_thread, fg_thread, 0);
        }

        if !keep_topmost && GetForegroundWindow() == target_hwnd {
            let _ = SetWindowPos(
                target_hwnd,
                HWND_NOTOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
        }
    }
    true
}

pub fn find_wow_windows() -> Vec<isize> {
    let mut hwnds = HashSet::new();
    unsafe {
        for cls in ["GxWindowClassD3d", "GxWindowClass", "GxWindowClassOpenGl"] {
            let cls_w = to_wide(cls);
            let mut cur: HWND = null_mut();
            for _ in 0..10 {
                cur = FindWindowExW(null_mut(), cur, cls_w.as_ptr(), null());
                if cur.is_null() {
                    break;
                }
                if IsWindowVisible(cur) != 0 && IsIconic(cur) == 0 {
                    hwnds.insert(cur as isize);
                }
            }
        }
        let title_w = to_wide("World of Warcraft");
        let mut cur_by_title: HWND = null_mut();
        for _ in 0..10 {
            cur_by_title = FindWindowExW(null_mut(), cur_by_title, null(), title_w.as_ptr());
            if cur_by_title.is_null() {
                break;
            }
            if IsWindowVisible(cur_by_title) != 0 && IsIconic(cur_by_title) == 0 {
                hwnds.insert(cur_by_title as isize);
            }
        }
    }
    hwnds.into_iter().collect()
}

fn realm_from_code(code: &str) -> String {
    match code {
        "L" => "Lordaeron".to_string(),
        "I" => "Icecrown".to_string(),
        "O" => "Onyxia".to_string(),
        "B" => "Blackrock".to_string(),
        "" => "Lordaeron".to_string(),
        other => other.to_string(),
    }
}

#[inline]
fn classify_preamble_pixel(r: u8, g: u8, b: u8) -> u8 {
    if r > 165 && g < 90 && b > 165 {
        b'M' // Magenta (1,0,1)
    } else if r < 90 && g > 165 && b > 165 {
        b'C' // Cyan (0,1,1)
    } else if r > 165 && g > 165 && b < 90 {
        b'Y' // Yellow (1,1,0)
    } else if r < 90 && g > 165 && b < 90 {
        b'G' // Green (0,1,0)
    } else {
        0
    }
}

fn try_decode_with_pitch(
    row: &[u8],
    width: usize,
    first_center: f64,
    cell_w: f64,
) -> Option<(String, String)> {
    let read_cell_bits = |cell_idx: usize| -> Option<[u8; 3]> {
        let cx = (first_center + (cell_idx as f64) * cell_w).round() as isize;
        if cx < 0 || (cx as usize) >= width {
            return None;
        }
        let off = (cx as usize) * 4;
        Some([
            if row[off + 2] >= 128 { 1 } else { 0 }, // R
            if row[off + 1] >= 128 { 1 } else { 0 }, // G
            if row[off] >= 128 { 1 } else { 0 },     // B
        ])
    };

    let read_byte_at = |byte_idx: usize| -> Option<u8> {
        let base = 4 + byte_idx * 3;
        let c0 = read_cell_bits(base)?;
        let c1 = read_cell_bits(base + 1)?;
        let c2 = read_cell_bits(base + 2)?;
        let bits = [c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1]];
        let mut val = 0u8;
        for b in bits {
            val = (val << 1) | b;
        }
        if c2[2] != (1 - bits[7]) {
            return None;
        }
        Some(val)
    };

    let payload_len = read_byte_at(0)? as usize;
    if !(2..=22).contains(&payload_len) {
        return None;
    }

    let mut bytes = Vec::with_capacity(payload_len);
    let mut checksum_calc: u32 = ((payload_len as u32) * 31) % 256;
    for i in 1..=payload_len {
        let b = read_byte_at(i)?;
        bytes.push(b);
        checksum_calc = (checksum_calc * 31 + (b as u32) + (i as u32)) % 256;
    }
    checksum_calc = (checksum_calc + 165) % 256;

    let expected_checksum = read_byte_at(payload_len + 1)? as u32;
    if expected_checksum != checksum_calc {
        return None;
    }

    let decoded = String::from_utf8(bytes).ok()?;
    let mut parts = decoded.splitn(2, ':');
    let char_name = parts.next()?.trim();
    let realm_code = parts.next().unwrap_or("").trim();
    if char_name.chars().count() < 2 {
        return None;
    }
    Some((char_name.to_string(), realm_from_code(realm_code)))
}

/// Also supports legacy RGB signature `(19, 211, 149)` + `(218, 71, 193)` beacon encoding if present
fn try_decode_legacy_signature_row(row: &[u8], width: usize) -> Option<(String, String)> {
    let near = |a: u8, b: u8| -> bool { (a as i16 - b as i16).abs() <= 18 };
    let mut x = 0usize;
    while x + 16 < width {
        let off = x * 4;
        let (b0, g0, r0) = (row[off], row[off + 1], row[off + 2]);
        if near(r0, 19) && near(g0, 211) && near(b0, 149) {
            let start0 = x;
            while x < width
                && near(row[x * 4 + 2], 19)
                && near(row[x * 4 + 1], 211)
                && near(row[x * 4], 149)
            {
                x += 1;
            }
            let w0 = x - start0;
            if (2..=32).contains(&w0) {
                // Skip up to 4 blended pixels for marker 2: (218, 71, 193)
                let mut sx = x;
                while sx < width && sx - x <= 4 {
                    if near(row[sx * 4 + 2], 218)
                        && near(row[sx * 4 + 1], 71)
                        && near(row[sx * 4], 193)
                    {
                        break;
                    }
                    sx += 1;
                }
                if sx < width
                    && near(row[sx * 4 + 2], 218)
                    && near(row[sx * 4 + 1], 71)
                    && near(row[sx * 4], 193)
                {
                    let start1 = sx;
                    while sx < width
                        && near(row[sx * 4 + 2], 218)
                        && near(row[sx * 4 + 1], 71)
                        && near(row[sx * 4], 193)
                    {
                        sx += 1;
                    }
                    let c0 = (start0 + x - 1) as f64 / 2.0;
                    let c1 = (start1 + sx - 1) as f64 / 2.0;
                    let pitch = c1 - c0;
                    if (2.5..=34.0).contains(&pitch) {
                        let len_cx = (c0 + 2.0 * pitch).round() as usize;
                        if len_cx < width {
                            let len_b = row[len_cx * 4 + 2] as usize;
                            if (3..=64).contains(&len_b) {
                                let mut payload = Vec::new();
                                let mut cell = 3usize;
                                while payload.len() < len_b {
                                    let cx = (c0 + (cell as f64) * pitch).round() as usize;
                                    if cx >= width {
                                        break;
                                    }
                                    let o = cx * 4;
                                    payload.push(row[o + 2]);
                                    if payload.len() < len_b {
                                        payload.push(row[o + 1]);
                                    }
                                    if payload.len() < len_b {
                                        payload.push(row[o]);
                                    }
                                    cell += 1;
                                }
                                if let Ok(txt) = String::from_utf8(payload) {
                                    let clean = txt.trim_start_matches("WI:");
                                    let mut sp = clean.splitn(2, ':');
                                    if let Some(nm) = sp.next() {
                                        if nm.len() >= 2 {
                                            let rlm = sp.next().unwrap_or("Lordaeron");
                                            return Some((nm.to_string(), realm_from_code(rlm)));
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        x += 1;
    }
    None
}

pub fn decode_beacon_row(buf: &[u8], row_index: usize, width: usize) -> Option<(String, String)> {
    let row_offset = row_index * width * 4;
    if row_offset + width * 4 > buf.len() {
        return None;
    }
    let row = &buf[row_offset..row_offset + width * 4];

    // Primary v3.1 MCYG auto-calibrating preamble + End-Anchor pitch lock
    let expected = [b'M', b'C', b'Y', b'G'];
    let mut centers = [0.0f64; 4];
    let mut cur_x = 0usize;
    let mut preamble_ok = true;

    for (ei, &exp) in expected.iter().enumerate() {
        let max_skip = if ei == 0 { 22 } else { 5 };
        let mut skipped = 0usize;
        while cur_x < width && skipped <= max_skip {
            let off = cur_x * 4;
            if classify_preamble_pixel(row[off + 2], row[off + 1], row[off]) == exp {
                break;
            }
            cur_x += 1;
            skipped += 1;
        }
        if skipped > max_skip || cur_x >= width {
            preamble_ok = false;
            break;
        }
        let start = cur_x;
        while cur_x < width {
            let off = cur_x * 4;
            if classify_preamble_pixel(row[off + 2], row[off + 1], row[off]) != exp {
                break;
            }
            cur_x += 1;
        }
        let len = cur_x - start;
        if !(2..=36).contains(&len) {
            preamble_ok = false;
            break;
        }
        centers[ei] = ((start + cur_x - 1) as f64) / 2.0;
    }

    if preamble_ok {
        let est_w = (centers[3] - centers[0]) / 3.0;
        if (3.0..=36.0).contains(&est_w) {
            let first_center = centers[0];

            // Fast path 1: direct preamble pitch
            if let Some(hit) = try_decode_with_pitch(row, width, first_center, est_w) {
                return Some(hit);
            }

            // Fast path 2: locate End Anchor (Magenta -> Cyan) for exact sub-pixel pitch lock
            let cx4 = (first_center + 4.0 * est_w).round() as usize;
            if cx4 + ((6.0 * est_w) as usize) < width {
                let mut bits = [0u8; 9];
                for (bi, k) in (4..=6).enumerate() {
                    let cx = (first_center + (k as f64) * est_w).round() as usize;
                    let off = cx * 4;
                    bits[bi * 3] = if row[off + 2] >= 128 { 1 } else { 0 };
                    bits[bi * 3 + 1] = if row[off + 1] >= 128 { 1 } else { 0 };
                    bits[bi * 3 + 2] = if row[off] >= 128 { 1 } else { 0 };
                }
                let mut quick_len = 0usize;
                for &b in &bits[..8] {
                    quick_len = (quick_len << 1) | (b as usize);
                }
                if bits[8] == (1 - bits[7]) && (2..=22).contains(&quick_len) {
                    let end_idx = 4 + (quick_len + 2) * 3;
                    let approx_end = (first_center + (end_idx as f64) * est_w).round() as isize;
                    let margin = (est_w * 6.0).round() as isize;
                    let search_lo = (approx_end - margin).max(20) as usize;
                    let search_hi = ((approx_end + margin).max(20) as usize).min(width.saturating_sub(4));

                    let mut sx = search_lo;
                    while sx < search_hi {
                        let o = sx * 4;
                        if classify_preamble_pixel(row[o + 2], row[o + 1], row[o]) == b'M' {
                            let m_start = sx;
                            while sx < search_hi {
                                let om = sx * 4;
                                if classify_preamble_pixel(row[om + 2], row[om + 1], row[om]) != b'M' {
                                    break;
                                }
                                sx += 1;
                            }
                            let m_center = ((m_start + sx - 1) as f64) / 2.0;
                            let mut c_found = false;
                            for k in 0..=4 {
                                if sx + k < search_hi {
                                    let oc = (sx + k) * 4;
                                    if classify_preamble_pixel(row[oc + 2], row[oc + 1], row[oc]) == b'C' {
                                        c_found = true;
                                        break;
                                    }
                                }
                            }
                            if c_found {
                                let locked_w = (m_center - first_center) / (end_idx as f64);
                                if let Some(hit) =
                                    try_decode_with_pitch(row, width, first_center, locked_w)
                                {
                                    return Some(hit);
                                }
                            }
                        } else {
                            sx += 1;
                        }
                    }
                }
            }

            // Fast path 3: fine micro-sweep around est_w
            let mut step = 1;
            while step <= 16 {
                let delta = (step as f64) * 0.04;
                if let Some(hit) = try_decode_with_pitch(row, width, first_center, est_w - delta) {
                    return Some(hit);
                }
                if let Some(hit) = try_decode_with_pitch(row, width, first_center, est_w + delta) {
                    return Some(hit);
                }
                step += 1;
            }
        }
    }

    // Fallback check for legacy signature pixels
    try_decode_legacy_signature_row(row, width)
}

fn scan_screen_origin(origin_x: i32, origin_y: i32, pixel_buf: &mut [u8]) -> Option<(String, String)> {
    unsafe {
        let screen_dc = GetDC(null_mut());
        if screen_dc.is_null() {
            return None;
        }
        let mem_dc = CreateCompatibleDC(screen_dc);
        let bmp = CreateCompatibleBitmap(screen_dc, CAPTURE_W, CAPTURE_H);
        let old_bmp = SelectObject(mem_dc, bmp);

        let blt_ok = BitBlt(
            mem_dc,
            0,
            0,
            CAPTURE_W,
            CAPTURE_H,
            screen_dc,
            origin_x,
            origin_y,
            SRCCOPY,
        ) != 0;

        // Deselect bitmap from mem_dc BEFORE calling GetDIBits per MSDN
        SelectObject(mem_dc, old_bmp);

        let mut found = None;
        if blt_ok {
            let mut bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: CAPTURE_W,
                    biHeight: -CAPTURE_H, // Top-down DIB
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: 0,
                    biSizeImage: (CAPTURE_W * CAPTURE_H * 4) as u32,
                    biXPelsPerMeter: 0,
                    biYPelsPerMeter: 0,
                    biClrUsed: 0,
                    biClrImportant: 0,
                },
                bmiColors: [std::mem::zeroed()],
            };

            let lines = GetDIBits(
                mem_dc,
                bmp,
                0,
                CAPTURE_H as u32,
                pixel_buf.as_mut_ptr() as *mut _,
                &mut bmi,
                DIB_RGB_COLORS,
            );
            if lines > 0 {
                for y in [2usize, 1, 3, 4, 5, 7] {
                    if let Some(hit) = decode_beacon_row(pixel_buf, y, CAPTURE_W as usize) {
                        found = Some(hit);
                        break;
                    }
                }
            }
        }

        let _ = DeleteObject(bmp);
        let _ = DeleteDC(mem_dc);
        let _ = ReleaseDC(null_mut(), screen_dc);
        found
    }
}

pub fn scan_wow_windows(display_origins: &[(i32, i32)], pixel_buf: &mut [u8]) -> Option<BeaconHit> {
    let mut origins: Vec<(i32, i32)> = Vec::new();
    let mut seen: HashSet<(i32, i32)> = HashSet::new();

    let mut push_origin = |x: i32, y: i32| {
        if seen.insert((x, y)) {
            origins.push((x, y));
        }
    };

    for h in find_wow_windows() {
        unsafe {
            let hwnd = h as HWND;
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            if GetClientRect(hwnd, &mut rect) == 0 {
                continue;
            }
            if rect.right - rect.left < 400 || rect.bottom - rect.top < 200 {
                continue;
            }
            let mut pt = POINT { x: 0, y: 0 };
            if ClientToScreen(hwnd, &mut pt) != 0 {
                push_origin(pt.x, pt.y);
            }
        }
    }

    for &(dx, dy) in display_origins {
        push_origin(dx, dy);
    }
    if origins.is_empty() {
        origins.push((0, 0));
    }

    for (ox, oy) in origins {
        if let Some((name, realm)) = scan_screen_origin(ox, oy, pixel_buf) {
            return Some(BeaconHit {
                name,
                realm,
                origin_x: ox,
                origin_y: oy,
            });
        }
    }
    None
}

pub fn open_external_whitelisted(raw_url: &str) -> bool {
    let Ok(parsed) = Url::parse(raw_url.trim()) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    if !host.eq_ignore_ascii_case("armory.warmane.com")
        && !host.eq_ignore_ascii_case("wotlk.cavernoftime.com")
    {
        return false;
    }
    let op_w = to_wide("open");
    let url_w = to_wide(parsed.as_str());
    unsafe {
        ShellExecuteW(
            null_mut(),
            op_w.as_ptr(),
            url_w.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        );
    }
    true
}

pub fn apply_auto_start_setting(enabled: bool) {
    let Ok(exe_path) = std::env::current_exe() else {
        return;
    };
    let subkey = to_wide(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let val_name = to_wide("WarmaneInspector");
    unsafe {
        let mut hkey: HKEY = null_mut();
        let status = RegCreateKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            null(),
            REG_OPTION_NON_VOLATILE,
            KEY_SET_VALUE,
            null(),
            &mut hkey,
            null_mut(),
        );
        if status == 0 && !hkey.is_null() {
            if enabled {
                let cmd = format!("\"{}\" --minimized", exe_path.display());
                let cmd_w = to_wide(&cmd);
                let byte_len = (cmd_w.len() * 2) as u32;
                let _ = RegSetValueExW(
                    hkey,
                    val_name.as_ptr(),
                    0,
                    REG_SZ,
                    cmd_w.as_ptr() as *const u8,
                    byte_len,
                );
            } else {
                let _ = RegDeleteValueW(hkey, val_name.as_ptr());
            }
            let _ = RegCloseKey(hkey);
        }
    }
}
