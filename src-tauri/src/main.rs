#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, State,
    WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

#[derive(Default)]
struct StageStateInner {
    live_payload: Option<serde_json::Value>,
    frozen: bool,
    frozen_payload: Option<serde_json::Value>,
}

struct SharedStageState(Mutex<StageStateInner>);

impl SharedStageState {
    fn new() -> Self {
        Self(Mutex::new(StageStateInner::default()))
    }

    fn set(&self, payload: serde_json::Value) -> Result<Option<serde_json::Value>, String> {
        let mut guard = self
            .0
            .lock()
            .map_err(|e| format!("Error de concurrencia al actualizar estado del escenario: {}", e))?;
        guard.live_payload = Some(payload.clone());
        if guard.frozen {
            Ok(None)
        } else {
            Ok(Some(payload))
        }
    }

    fn set_frozen(
        &self,
        frozen: bool,
        payload: Option<serde_json::Value>,
    ) -> Result<(bool, Option<serde_json::Value>), String> {
        let mut guard = self
            .0
            .lock()
            .map_err(|e| format!("Error de concurrencia al cambiar estado de congelación: {}", e))?;
        if frozen {
            let target = payload.or_else(|| guard.live_payload.clone());
            let Some(frozen_val) = target else {
                return Err("No hay estado previo para congelar.".to_string());
            };
            guard.frozen = true;
            guard.frozen_payload = Some(frozen_val.clone());
            Ok((true, Some(frozen_val)))
        } else {
            guard.frozen = false;
            guard.frozen_payload = None;
            Ok((false, guard.live_payload.clone()))
        }
    }

    fn get(&self) -> Result<Option<serde_json::Value>, String> {
        let guard = self
            .0
            .lock()
            .map_err(|e| format!("Error de concurrencia al leer estado del escenario: {}", e))?;
        if guard.frozen {
            Ok(guard.frozen_payload.clone())
        } else {
            Ok(guard.live_payload.clone())
        }
    }
}

struct IdentifyTracker(AtomicU64);

impl IdentifyTracker {
    const fn new() -> Self {
        Self(AtomicU64::new(0))
    }

    fn next_generation(&self) -> u64 {
        self.0.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn is_current(&self, generation: u64) -> bool {
        self.0.load(Ordering::SeqCst) == generation
    }
}

static IDENTIFY_TRACKER: IdentifyTracker = IdentifyTracker::new();

const MIN_WINDOW_WIDTH: u32 = 320;
const MIN_WINDOW_HEIGHT: u32 = 240;
const MAX_WINDOW_WIDTH: u32 = 16_384;
const MAX_WINDOW_HEIGHT: u32 = 16_384;
const MIN_WINDOW_COORD: i32 = -32_768;
const MAX_WINDOW_COORD: i32 = 32_768;
const MAX_SCALE_FACTOR: f64 = 10.0;
const MAX_WINDOW_LABEL_LEN: usize = 64;

fn sanitize_scale_factor(scale: f64) -> f64 {
    if scale.is_finite() && scale > 0.1 && scale <= MAX_SCALE_FACTOR {
        scale
    } else {
        1.0
    }
}

fn clamp_window_bounds(x: i32, y: i32, width: u32, height: u32) -> (i32, i32, u32, u32) {
    (
        x.clamp(MIN_WINDOW_COORD, MAX_WINDOW_COORD),
        y.clamp(MIN_WINDOW_COORD, MAX_WINDOW_COORD),
        width.clamp(MIN_WINDOW_WIDTH, MAX_WINDOW_WIDTH),
        height.clamp(MIN_WINDOW_HEIGHT, MAX_WINDOW_HEIGHT),
    )
}

fn validate_projector_label(label: &str) -> Result<&str, String> {
    if label.trim().is_empty() {
        return Err("La etiqueta de la ventana no puede estar vacía.".to_string());
    }
    if label.len() > MAX_WINDOW_LABEL_LEN {
        return Err(format!(
            "La etiqueta de la ventana excede el máximo de {} caracteres.",
            MAX_WINDOW_LABEL_LEN
        ));
    }
    if !label
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '/' | ':'))
    {
        return Err(
            "Etiqueta de ventana inválida: solo se permiten caracteres alfanuméricos, '-', '_', '/' y ':'."
                .to_string(),
        );
    }
    if label == "main" {
        return Err(
            "No se permite operar sobre la etiqueta reservada 'main' desde comandos de proyección."
                .to_string(),
        );
    }
    Ok(label)
}

fn validate_projector_url(url: &str) -> Result<&str, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("La URL de la ventana de proyección no puede estar vacía.".to_string());
    }
    if trimmed.contains('\0')
        || trimmed
            .split(['/', '\\', '?'])
            .any(|segment| segment == "..")
    {
        return Err("La URL de la ventana de proyección contiene segmentos no válidos.".to_string());
    }
    Ok(trimmed)
}

#[derive(Clone, Debug, Serialize, PartialEq)]
struct MonitorInfo {
    id: String,
    label: String,
    width: u32,
    height: u32,
    left: i32,
    top: i32,
    #[serde(rename = "isPrimary")]
    is_primary: bool,
    #[serde(rename = "isCurrentWindow")]
    is_current_window: bool,
    #[serde(rename = "scaleFactor")]
    scale_factor: f64,
    source: String,
}

#[derive(Clone, Debug, Serialize)]
struct ProjectorBounds {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitor_name: Option<String>,
    fullscreen: bool,
    borderless_fallback: bool,
}

fn physical_to_logical(x: i32, y: i32, width: u32, height: u32, scale: f64) -> (f64, f64, f64, f64) {
    let (cx, cy, cw, ch) = clamp_window_bounds(x, y, width, height);
    let s = sanitize_scale_factor(scale);
    (
        cx as f64 / s,
        cy as f64 / s,
        cw as f64 / s,
        ch as f64 / s,
    )
}

fn is_same_monitor_bounds(
    a_pos: (i32, i32),
    a_size: (u32, u32),
    b_pos: (i32, i32),
    b_size: (u32, u32),
) -> bool {
    a_pos == b_pos && a_size == b_size
}

const IDEAL_MAIN_WIDTH: f64 = 1280.0;
const IDEAL_MAIN_HEIGHT: f64 = 760.0;
const TASKBAR_RESERVE_LOGICAL: f64 = 48.0;

#[derive(Debug, PartialEq)]
enum StartupWindowMode {
    Fixed { width: f64, height: f64 },
    Maximize,
}

fn compute_startup_window_mode(monitor_w: u32, monitor_h: u32, scale: f64) -> StartupWindowMode {
    let s = sanitize_scale_factor(scale);
    let avail_w = (monitor_w as f64) / s;
    let avail_h = ((monitor_h as f64) / s) - TASKBAR_RESERVE_LOGICAL;
    if avail_w >= IDEAL_MAIN_WIDTH && avail_h >= IDEAL_MAIN_HEIGHT {
        StartupWindowMode::Fixed {
            width: IDEAL_MAIN_WIDTH,
            height: IDEAL_MAIN_HEIGHT,
        }
    } else {
        StartupWindowMode::Maximize
    }
}

fn collect_monitors(app: &AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let primary = app.primary_monitor().map_err(|e| e.to_string())?;
    let current_win_mon = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten());

    let primary_key = primary.as_ref().map(|p| {
        let pos = p.position();
        let size = p.size();
        (pos.x, pos.y, size.width, size.height)
    });

    let current_key = current_win_mon.as_ref().map(|c| {
        let pos = c.position();
        let size = c.size();
        (pos.x, pos.y, size.width, size.height)
    });

    let mut result = Vec::with_capacity(monitors.len());
    for (idx, m) in monitors.iter().enumerate() {
        let pos = m.position();
        let size = m.size();
        let key = (pos.x, pos.y, size.width, size.height);
        let is_primary = primary_key
            .map(|pk| pk == key)
            .unwrap_or(idx == 0);
        let is_current_window = current_key
            .map(|ck| ck == key)
            .unwrap_or(is_primary);

        let raw_name = m
            .name()
            .cloned()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("Pantalla {}", idx + 1));

        let label = if is_primary {
            format!("Pantalla {} — {} (Principal)", idx + 1, raw_name)
        } else {
            format!("Pantalla {} — {} (Secundaria)", idx + 1, raw_name)
        };

        result.push(MonitorInfo {
            id: format!("native-{}-{}", idx, if is_primary { "p" } else { "s" }),
            label,
            width: size.width,
            height: size.height,
            left: pos.x,
            top: pos.y,
            is_primary,
            is_current_window,
            scale_factor: sanitize_scale_factor(m.scale_factor()),
            source: "native".to_string(),
        });
    }

    Ok(result)
}

fn resolve_bounds_from_monitors(
    monitors: &[MonitorInfo],
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitor_id: Option<&str>,
) -> (i32, i32, u32, u32, f64) {
    if let Some(mid) = monitor_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(found) = monitors.iter().find(|m| m.id == mid) {
            let (cx, cy, cw, ch) = clamp_window_bounds(found.left, found.top, found.width, found.height);
            return (cx, cy, cw, ch, sanitize_scale_factor(found.scale_factor));
        }
    }
    if let Some(found) = monitors
        .iter()
        .find(|m| m.left == x && m.top == y && m.width == width && m.height == height)
    {
        let (cx, cy, cw, ch) = clamp_window_bounds(found.left, found.top, found.width, found.height);
        return (cx, cy, cw, ch, sanitize_scale_factor(found.scale_factor));
    }
    let (cx, cy, cw, ch) = clamp_window_bounds(x, y, width, height);
    (cx, cy, cw, ch, 1.0)
}

fn resolve_target_bounds(
    app: &AppHandle,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitor_id: Option<&str>,
) -> (i32, i32, u32, u32, f64) {
    if let Ok(monitors) = collect_monitors(app) {
        return resolve_bounds_from_monitors(&monitors, x, y, width, height, monitor_id);
    }
    let (cx, cy, cw, ch) = clamp_window_bounds(x, y, width, height);
    (cx, cy, cw, ch, 1.0)
}

#[tauri::command]
async fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    collect_monitors(&app)
}

// Firma IPC pública enlazada a src/core/platform.js (9 parámetros).
#[allow(clippy::too_many_arguments)]
fn compute_windowed_projector_bounds(
    mon_x: i32,
    mon_y: i32,
    mon_w: u32,
    mon_h: u32,
    scale: f64,
) -> (i32, i32, u32, u32) {
    let s = sanitize_scale_factor(scale);
    let log_w = (mon_w as f64) / s;
    let log_h = (mon_h as f64) / s;
    let target_log_w = (log_w * 0.7).clamp(640.0, 1120.0).min(log_w.max(320.0));
    let mut target_log_h = (target_log_w * 9.0 / 16.0).round();
    let max_log_h = (log_h * 0.78).max(240.0);
    if target_log_h > max_log_h {
        target_log_h = max_log_h;
    }
    let phys_w = (target_log_w * s).round().clamp(320.0, mon_w as f64) as u32;
    let phys_h = (target_log_h * s).round().clamp(240.0, mon_h as f64) as u32;
    let phys_x = mon_x + ((mon_w.saturating_sub(phys_w)) / 2) as i32;
    let phys_y = mon_y + ((mon_h.saturating_sub(phys_h)) / 2) as i32;
    (phys_x, phys_y, phys_w, phys_h)
}

#[tauri::command]
async fn open_projector_window(
    app: AppHandle,
    label: String,
    url: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    fullscreen: bool,
    monitor_id: Option<String>,
) -> Result<ProjectorBounds, String> {
    let valid_label = validate_projector_label(&label)?;
    let valid_url = validate_projector_url(&url)?;

    let (mx, my, mw, mh, scale) =
        resolve_target_bounds(&app, x, y, width, height, monitor_id.as_deref());
    let (tx, ty, tw, th) = if fullscreen {
        (mx, my, mw, mh)
    } else {
        compute_windowed_projector_bounds(mx, my, mw, mh, scale)
    };
    let (lx, ly, lw, lh) = physical_to_logical(tx, ty, tw, th, scale);
    let win_title = if fullscreen {
        "Keryx — Proyector"
    } else {
        "Keryx — Monitor Simulado"
    };

    let win = if let Some(existing) = app.get_webview_window(valid_label) {
        let _ = existing.set_fullscreen(false);
        let _ = existing.set_decorations(!fullscreen);
        let _ = existing.set_title(win_title);
        existing
            .set_position(Position::Physical(PhysicalPosition::new(tx, ty)))
            .map_err(|e| e.to_string())?;
        existing
            .set_size(Size::Physical(PhysicalSize::new(tw, th)))
            .map_err(|e| e.to_string())?;
        existing.show().map_err(|e| e.to_string())?;
        let _ = existing.set_position(Position::Physical(PhysicalPosition::new(tx, ty)));
        let _ = existing.set_size(Size::Physical(PhysicalSize::new(tw, th)));
        existing
    } else {
        let builder = WebviewWindowBuilder::new(&app, valid_label, WebviewUrl::App(PathBuf::from(valid_url)))
            .title(win_title)
            .position(lx, ly)
            .inner_size(lw, lh)
            .visible(false)
            .decorations(!fullscreen)
            .resizable(true);

        let created = builder.build().map_err(|e| e.to_string())?;
        created
            .set_position(Position::Physical(PhysicalPosition::new(tx, ty)))
            .map_err(|e| e.to_string())?;
        created
            .set_size(Size::Physical(PhysicalSize::new(tw, th)))
            .map_err(|e| e.to_string())?;

        let app_handle = app.clone();
        created.on_window_event(move |event| {
            if matches!(event, WindowEvent::Destroyed) && app_handle.get_webview_window("main").is_some() {
                let _ = app_handle.emit_to("main", "alba:projector-closed", ());
            }
        });

        created.show().map_err(|e| e.to_string())?;
        // Segundo pase para corregir escalado DPI por monitor en Windows
        let _ = created.set_position(Position::Physical(PhysicalPosition::new(tx, ty)));
        let _ = created.set_size(Size::Physical(PhysicalSize::new(tw, th)));
        created
    };

    let mut borderless_fallback = false;
    if fullscreen {
        let _ = win.set_fullscreen(true);
        // Verificar que Windows no haya anclado la pantalla completa al monitor equivocado
        let snapped_wrong = match win.current_monitor() {
            Ok(Some(cur)) => !is_same_monitor_bounds(
                (cur.position().x, cur.position().y),
                (cur.size().width, cur.size().height),
                (tx, ty),
                (tw, th),
            ),
            _ => false,
        };
        if snapped_wrong {
            borderless_fallback = true;
            let _ = win.set_fullscreen(false);
            let _ = win.set_decorations(false);
            let _ = win.set_position(Position::Physical(PhysicalPosition::new(tx, ty)));
            let _ = win.set_size(Size::Physical(PhysicalSize::new(tw, th)));
        }
    }

    let _ = win.set_focus();

    let cur_mon = win.current_monitor().ok().flatten();
    let final_pos = win.outer_position().unwrap_or(PhysicalPosition::new(tx, ty));
    let final_size = win.outer_size().unwrap_or(PhysicalSize::new(tw, th));

    Ok(ProjectorBounds {
        x: final_pos.x,
        y: final_pos.y,
        width: final_size.width,
        height: final_size.height,
        monitor_name: cur_mon.and_then(|m| m.name().cloned()),
        fullscreen: win.is_fullscreen().unwrap_or(false),
        borderless_fallback,
    })
}

fn apply_window_fullscreen(win: &tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
    if enabled {
        let _ = win.set_decorations(false);
        win.set_fullscreen(true).map_err(|e| e.to_string())?;
    } else {
        win.set_fullscreen(false).map_err(|e| e.to_string())?;
        let _ = win.set_decorations(true);
    }
    Ok(())
}

fn emit_to_main_if_open<S: Serialize + Clone>(app: &AppHandle, event: &str, payload: S) -> Result<(), String> {
    if app.get_webview_window("main").is_some() {
        app.emit_to("main", event, payload)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn close_projector_window(app: AppHandle, label: String) -> Result<(), String> {
    let valid_label = validate_projector_label(&label)?;
    if let Some(win) = app.get_webview_window(valid_label) {
        win.close().map_err(|e| e.to_string())?;
    }
    let _ = emit_to_main_if_open(&app, "alba:projector-closed", ());
    Ok(())
}

#[tauri::command]
async fn focus_projector_window(app: AppHandle, label: String) -> Result<(), String> {
    let valid_label = validate_projector_label(&label)?;
    if let Some(win) = app.get_webview_window(valid_label) {
        let _ = win.show();
        win.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn set_projector_fullscreen(app: AppHandle, label: String, enabled: bool) -> Result<(), String> {
    let valid_label = validate_projector_label(&label)?;
    if let Some(win) = app.get_webview_window(valid_label) {
        apply_window_fullscreen(&win, enabled)?;
    }
    Ok(())
}

#[tauri::command]
async fn toggle_projector_fullscreen(app: AppHandle, label: String) -> Result<bool, String> {
    let valid_label = validate_projector_label(&label)?;
    if let Some(win) = app.get_webview_window(valid_label) {
        let current = win.is_fullscreen().unwrap_or(false);
        let next = !current;
        apply_window_fullscreen(&win, next)?;
        return Ok(next);
    }
    Ok(false)
}

fn emit_stage_sync_to_projector(
    app: &AppHandle,
    label: &str,
    payload: serde_json::Value,
) -> Result<(), String> {
    if app.get_webview_window(label).is_some() {
        app.emit_to(label, "alba:stage-sync", payload)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn sync_stage_to_projector(
    app: AppHandle,
    state: State<'_, SharedStageState>,
    payload: serde_json::Value,
    label: Option<String>,
) -> Result<(), String> {
    let target = validate_projector_label(label.as_deref().unwrap_or("projector"))?;
    if let Some(to_emit) = state.set(payload)? {
        emit_stage_sync_to_projector(&app, target, to_emit)?;
    }
    Ok(())
}

#[tauri::command]
async fn set_stage_frozen(
    app: AppHandle,
    state: State<'_, SharedStageState>,
    frozen: bool,
    payload: Option<serde_json::Value>,
    label: Option<String>,
) -> Result<bool, String> {
    let target = validate_projector_label(label.as_deref().unwrap_or("projector"))?;
    let (is_frozen, to_emit) = state.set_frozen(frozen, payload)?;
    if let Some(val) = to_emit {
        emit_stage_sync_to_projector(&app, target, val)?;
    }
    Ok(is_frozen)
}

#[tauri::command]
async fn sync_laser_to_projector(
    app: AppHandle,
    payload: serde_json::Value,
    label: Option<String>,
) -> Result<(), String> {
    let target = validate_projector_label(label.as_deref().unwrap_or("projector"))?;
    if app.get_webview_window(target).is_some() {
        app.emit_to(target, "alba:laser-sync", payload)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn encode_query_component(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char);
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn compute_identify_popup_bounds(
    mon: &MonitorInfo,
    popup_w: f64,
    popup_h: f64,
) -> (f64, f64, f64, f64) {
    let scale = sanitize_scale_factor(mon.scale_factor);
    let safe_pw = if popup_w.is_finite() && popup_w >= 1.0 {
        popup_w
    } else {
        360.0
    };
    let safe_ph = if popup_h.is_finite() && popup_h >= 1.0 {
        popup_h
    } else {
        170.0
    };
    let lw = (mon.width as f64) / scale;
    let lh = (mon.height as f64) / scale;
    let lx = (mon.left as f64) / scale;
    let ly = (mon.top as f64) / scale;
    let w = safe_pw.min((lw - 24.0).max(200.0));
    let h = safe_ph.min((lh - 24.0).max(120.0));
    let x = lx + (lw - w) / 2.0;
    let y = ly + (lh - h) / 2.0;
    (x, y, w, h)
}

#[tauri::command]
async fn identify_screens(app: AppHandle) -> Result<usize, String> {
    let monitors = collect_monitors(&app)?;
    let count = monitors.len();
    let generation = IDENTIFY_TRACKER.next_generation();

    for i in 0..count.max(32) {
        let lbl = format!("screen-id-{}", i);
        if let Some(old) = app.get_webview_window(&lbl) {
            let _ = old.close();
        }
    }

    let mut labels = Vec::with_capacity(count);
    for (idx, mon) in monitors.iter().enumerate() {
        let lbl = format!("screen-id-{}", idx);
        let (x, y, w, h) = compute_identify_popup_bounds(mon, 360.0, 170.0);
        let url = format!(
            "identify.html?num={}&name={}&res={}x{}&primary={}",
            idx + 1,
            encode_query_component(&mon.label),
            mon.width,
            mon.height,
            if mon.is_primary { 1 } else { 0 }
        );
        if let Ok(win) = WebviewWindowBuilder::new(&app, &lbl, WebviewUrl::App(PathBuf::from(url)))
            .title(format!("Pantalla {}", idx + 1))
            .position(x, y)
            .inner_size(w, h)
            .decorations(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .build()
        {
            let _ = win.show();
            labels.push(lbl);
        }
    }

    if !labels.is_empty() {
        let app_handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            std::thread::sleep(std::time::Duration::from_millis(3200));
            if !IDENTIFY_TRACKER.is_current(generation) {
                return;
            }
            for lbl in labels {
                if let Some(w) = app_handle.get_webview_window(&lbl) {
                    let _ = w.close();
                }
            }
        });
    }

    Ok(count)
}


#[tauri::command]
async fn get_stage_state(
    state: State<'_, SharedStageState>,
) -> Result<Option<serde_json::Value>, String> {
    state.get()
}

const MAX_PPTX_SCAN_DEPTH: usize = 5;
const MAX_PPTX_SCAN_FILES: usize = 500;
const MAX_PPTX_FILE_BYTES: u64 = 100 * 1024 * 1024;

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct PptxScanEntry {
    name: String,
    relative_path: String,
    full_path: String,
    size: u64,
}

fn has_pptx_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("pptx"))
}

fn collect_pptx_recursive(
    root: &Path,
    current: &Path,
    depth: usize,
    out: &mut Vec<PptxScanEntry>,
) -> Result<(), String> {
    if out.len() >= MAX_PPTX_SCAN_FILES {
        return Ok(());
    }
    let current_str = current.to_string_lossy();
    let entries =
        std::fs::read_dir(current).map_err(|e| map_fs_error("leer la carpeta", &current_str, &e))?;

    for entry_res in entries {
        if out.len() >= MAX_PPTX_SCAN_FILES {
            break;
        }
        let entry = entry_res
            .map_err(|e| format!("Error al enumerar entrada en '{}': {}", current_str, e))?;
        let path = entry.path();
        let path_lossy = path.to_string_lossy();
        let meta = std::fs::symlink_metadata(&path)
            .map_err(|e| map_fs_error("inspeccionar entrada", &path_lossy, &e))?;

        if meta.file_type().is_symlink() {
            continue;
        }
        if meta.is_dir() {
            if depth < MAX_PPTX_SCAN_DEPTH {
                collect_pptx_recursive(root, &path, depth + 1, out)?;
            }
            continue;
        }
        if !meta.is_file() || !has_pptx_extension(&path) {
            continue;
        }

        let full_path = path_to_utf8_string(&path)?;
        let rel = path
            .strip_prefix(root)
            .map_err(|e| format!("Error calculando ruta relativa de '{}': {}", full_path, e))?;
        let relative_path = path_to_utf8_string(rel)?.replace('\\', "/");
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .filter(|n| !n.trim().is_empty())
            .ok_or_else(|| format!("Nombre de archivo no válido: {}", full_path))?
            .to_string();

        out.push(PptxScanEntry {
            name,
            relative_path,
            full_path,
            size: meta.len(),
        });
    }
    Ok(())
}

fn scan_pptx_folder_sync(dir_path: &str) -> Result<Vec<PptxScanEntry>, String> {
    if dir_path.trim().is_empty() {
        return Err("La ruta de la carpeta no puede estar vacía.".to_string());
    }
    if dir_path.contains('\0') {
        return Err("La ruta de la carpeta contiene caracteres inválidos.".to_string());
    }
    let root = Path::new(dir_path);
    let root_meta = std::fs::symlink_metadata(root)
        .map_err(|e| map_fs_error("acceder a la carpeta", dir_path, &e))?;
    if root_meta.file_type().is_symlink() {
        return Err("No se permiten enlaces simbólicos como carpeta raíz.".to_string());
    }
    if !root_meta.is_dir() {
        return Err(format!(
            "La ruta especificada no es una carpeta: {}",
            dir_path
        ));
    }

    let mut out = Vec::new();
    collect_pptx_recursive(root, root, 0, &mut out)?;
    out.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
    Ok(out)
}

#[tauri::command]
async fn scan_pptx_folder(dir_path: String) -> Result<Vec<PptxScanEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || scan_pptx_folder_sync(&dir_path))
        .await
        .map_err(|e| format!("Error interno al escanear carpeta PPTX: {}", e))?
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3F) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3F) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn read_pptx_file_base64_sync(file_path: &str) -> Result<String, String> {
    if file_path.trim().is_empty() {
        return Err("La ruta del archivo PPTX no puede estar vacía.".to_string());
    }
    if file_path.contains('\0') {
        return Err("La ruta del archivo PPTX contiene caracteres inválidos.".to_string());
    }
    let path = Path::new(file_path);
    if !has_pptx_extension(path) {
        return Err(format!(
            "Extensión no permitida (solo .pptx): {}",
            file_path
        ));
    }
    let meta = std::fs::symlink_metadata(path)
        .map_err(|e| map_fs_error("acceder al archivo PPTX", file_path, &e))?;
    if meta.file_type().is_symlink() {
        return Err("No se permiten enlaces simbólicos para archivos PPTX.".to_string());
    }
    if meta.is_dir() {
        return Err(format!(
            "La ruta especificada es una carpeta, no un archivo PPTX: {}",
            file_path
        ));
    }
    if !meta.is_file() {
        return Err(format!(
            "La ruta especificada no corresponde a un archivo regular válido: {}",
            file_path
        ));
    }
    if meta.len() > MAX_PPTX_FILE_BYTES {
        return Err(format!(
            "El archivo PPTX excede el límite máximo de 100 MB ({} bytes).",
            meta.len()
        ));
    }
    let bytes = std::fs::read(path)
        .map_err(|e| map_fs_error("leer el archivo PPTX", file_path, &e))?;
    Ok(encode_base64(&bytes))
}

#[tauri::command]
async fn read_pptx_file_base64(file_path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || read_pptx_file_base64_sync(&file_path))
        .await
        .map_err(|e| format!("Error interno al leer archivo PPTX: {}", e))?
}

#[tauri::command]
async fn notify_projector_ready(app: AppHandle) -> Result<(), String> {
    emit_to_main_if_open(&app, "alba:projector-ready", ())
}

fn path_to_utf8_string(path: &Path) -> Result<String, String> {
    let s = path.to_str().ok_or_else(|| {
        "La ruta contiene caracteres que no son UTF-8 válido.".to_string()
    })?;
    if s.trim().is_empty() {
        return Err("La ruta del archivo está vacía.".to_string());
    }
    Ok(s.to_string())
}

#[tauri::command]
async fn pick_bible_file() -> Result<Option<String>, String> {
    let file = rfd::AsyncFileDialog::new()
        .add_filter("Biblia JSON", &["json"])
        .set_title("Seleccionar archivo de Biblia (.JSON)")
        .pick_file()
        .await;
    match file {
        Some(handle) => path_to_utf8_string(handle.path()).map(Some),
        None => Ok(None),
    }
}

fn validate_installer_path(path: &str) -> Result<std::path::PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("No se especificó ningún instalador.".to_string());
    }
    let p = Path::new(trimmed);
    let is_exe = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("exe"))
        .unwrap_or(false);
    if !is_exe {
        return Err("El archivo de actualización debe ser un ejecutable (.exe).".to_string());
    }
    let sym_meta = std::fs::symlink_metadata(p)
        .map_err(|e| map_fs_error("acceder al instalador", trimmed, &e))?;
    if sym_meta.file_type().is_symlink() {
        return Err("No se permiten enlaces simbólicos como instalador.".to_string());
    }
    let meta = std::fs::metadata(p)
        .map_err(|e| map_fs_error("acceder al instalador", trimmed, &e))?;
    if !meta.is_file() {
        return Err("La ruta seleccionada no corresponde a un archivo regular válido.".to_string());
    }
    Ok(p.to_path_buf())
}

#[tauri::command]
async fn pick_update_installer() -> Result<Option<String>, String> {
    let file = rfd::AsyncFileDialog::new()
        .add_filter("Instalador Keryx (.exe)", &["exe"])
        .set_title("Seleccionar instalador de actualización (.exe)")
        .pick_file()
        .await;
    match file {
        Some(handle) => path_to_utf8_string(handle.path()).map(Some),
        None => Ok(None),
    }
}

fn validate_external_url(url: &str) -> Result<&str, String> {
    if url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("La URL contiene caracteres no válidos.".to_string());
    }
    let trimmed = url.trim();
    if trimmed.is_empty() || trimmed.len() > 512 {
        return Err("URL externa vacía o demasiado larga.".to_string());
    }
    if !trimmed.starts_with("https://") {
        return Err("Solo se permiten enlaces HTTPS.".to_string());
    }
    Ok(trimmed)
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let safe_url = validate_external_url(&url)?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", safe_url])
            .spawn()
            .map_err(|e| format!("No se pudo abrir el enlace: {}", e))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(safe_url)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el enlace: {}", e))?;
        return Ok(());
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(safe_url)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el enlace: {}", e))?;
        return Ok(());
    }
}

#[tauri::command]
async fn launch_installer_and_exit(app: AppHandle, path: String) -> Result<(), String> {
    let installer = validate_installer_path(&path)?;
    std::process::Command::new(&installer)
        .spawn()
        .map_err(|e| format!("No se pudo iniciar el instalador: {}", e))?;
    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(250));
        app_handle.exit(0);
    });
    Ok(())
}

fn map_fs_error(action: &str, path: &str, err: &std::io::Error) -> String {
    match err.kind() {
        ErrorKind::NotFound => format!("No se encontró el archivo: {}", path),
        ErrorKind::PermissionDenied => format!("Permiso denegado al {} '{}': {}", action, path, err),
        ErrorKind::InvalidData => format!("El archivo no contiene texto UTF-8 válido ({}): {}", path, err),
        _ => format!("Error al {} '{}': {}", action, path, err),
    }
}

const MAX_JSON_FILE_BYTES: u64 = 50 * 1024 * 1024;

fn has_json_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
}

fn validate_and_read_text_file(path: &str) -> Result<String, String> {
    if path.trim().is_empty() {
        return Err("La ruta del archivo no puede estar vacía.".to_string());
    }
    if path.contains('\0') {
        return Err("La ruta del archivo contiene caracteres inválidos.".to_string());
    }
    let p = Path::new(path);
    if !has_json_extension(p) {
        return Err(format!(
            "Extensión no permitida (solo .json): {}",
            path
        ));
    }
    let meta = std::fs::symlink_metadata(p).map_err(|e| map_fs_error("acceder al archivo", path, &e))?;
    if meta.file_type().is_symlink() {
        return Err("No se permiten enlaces simbólicos para archivos de Biblia.".to_string());
    }
    if meta.is_dir() {
        return Err(format!(
            "La ruta especificada es una carpeta, no un archivo: {}",
            path
        ));
    }
    if !meta.is_file() {
        return Err(format!(
            "La ruta especificada no corresponde a un archivo regular válido: {}",
            path
        ));
    }
    if meta.len() > MAX_JSON_FILE_BYTES {
        return Err(format!(
            "El archivo JSON excede el límite máximo de 50 MB ({} bytes).",
            meta.len()
        ));
    }
    std::fs::read_to_string(p).map_err(|e| map_fs_error("leer el archivo", path, &e))
}

#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || validate_and_read_text_file(&path))
        .await
        .map_err(|e| format!("Error interno al leer el archivo: {}", e))?
}

#[derive(Clone, Debug, Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct BundledBibleManifestEntry {
    id: String,
    short: String,
    name: String,
    #[serde(default)]
    full_name: String,
    #[serde(default)]
    language: String,
    file_name: String,
    #[serde(default)]
    books_count: usize,
    #[serde(default)]
    verses_count: usize,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct BundledBibleInfo {
    id: String,
    short: String,
    name: String,
    full_name: String,
    language: String,
    file_name: String,
    path: String,
    books_count: usize,
    verses_count: usize,
}

fn is_safe_relative_file_name(file_name: &str) -> bool {
    let trimmed = file_name.trim();
    if trimmed.is_empty() || trimmed != file_name || trimmed.contains('\0') {
        return false;
    }
    let mut comps = Path::new(trimmed).components().peekable();
    if comps.peek().is_none() {
        return false;
    }
    comps.all(|c| matches!(c, Component::Normal(_)))
}

fn collect_bundled_bibles_from_dir(dir: &Path) -> Result<Vec<BundledBibleInfo>, String> {
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let manifest_path = dir.join("manifest.json");
    let manifest_str = manifest_path.to_string_lossy();
    let meta = match std::fs::metadata(&manifest_path) {
        Ok(m) => m,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(map_fs_error("acceder a manifest.json", &manifest_str, &e)),
    };
    if !meta.is_file() {
        return Err(format!(
            "manifest.json no es un archivo válido: {}",
            manifest_str
        ));
    }
    let raw = std::fs::read_to_string(&manifest_path)
        .map_err(|e| map_fs_error("leer manifest.json", &manifest_str, &e))?;
    let entries: Vec<BundledBibleManifestEntry> = serde_json::from_str(&raw)
        .map_err(|e| format!("El archivo manifest.json contiene JSON inválido: {}", e))?;

    let mut out = Vec::new();
    for entry in entries {
        if entry.id.trim().is_empty()
            || entry.short.trim().is_empty()
            || entry.name.trim().is_empty()
            || !is_safe_relative_file_name(&entry.file_name)
        {
            continue;
        }
        let file_path = dir.join(&entry.file_name);
        if !file_path.is_file() {
            continue;
        }
        let Ok(path_str) = path_to_utf8_string(&file_path) else {
            continue;
        };
        out.push(BundledBibleInfo {
            id: entry.id,
            short: entry.short,
            name: entry.name,
            full_name: entry.full_name,
            language: entry.language,
            file_name: entry.file_name,
            path: path_str,
            books_count: entry.books_count,
            verses_count: entry.verses_count,
        });
    }
    Ok(out)
}

fn list_bundled_bibles_from_resource_dir(res_dir: &Path) -> Result<Vec<BundledBibleInfo>, String> {
    let primary = collect_bundled_bibles_from_dir(&res_dir.join("bibles"))?;
    if !primary.is_empty() {
        return Ok(primary);
    }
    collect_bundled_bibles_from_dir(&res_dir.join("resources").join("bibles"))
}

fn resolve_bundled_interlinear_file(res_dir: &Path, file_name: &str) -> Result<PathBuf, String> {
    if !is_safe_relative_file_name(file_name) {
        return Err("Nombre de archivo interlineal inválido.".to_string());
    }
    let primary = res_dir.join("interlinear").join(file_name);
    if primary.is_file() {
        return Ok(primary);
    }
    let fallback = res_dir.join("resources").join("interlinear").join(file_name);
    if fallback.is_file() {
        return Ok(fallback);
    }
    Err(format!("Archivo interlineal no encontrado: {}", file_name))
}

#[tauri::command]
async fn read_bundled_interlinear_file(app: AppHandle, file_name: String) -> Result<String, String> {
    let res_dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("No se pudo resolver el directorio de recursos: {}", e))?;
    tauri::async_runtime::spawn_blocking(move || {
        let path = resolve_bundled_interlinear_file(&res_dir, &file_name)?;
        let path_str = path.to_string_lossy();
        std::fs::read_to_string(&path)
            .map_err(|e| map_fs_error("leer recurso interlineal", &path_str, &e))
    })
    .await
    .map_err(|e| format!("Error interno al leer recurso interlineal: {}", e))?
}

#[tauri::command]
async fn list_bundled_bibles(app: AppHandle) -> Result<Vec<BundledBibleInfo>, String> {
    let res_dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("No se pudo resolver el directorio de recursos: {}", e))?;
    tauri::async_runtime::spawn_blocking(move || list_bundled_bibles_from_resource_dir(&res_dir))
        .await
        .map_err(|e| format!("Error interno al listar Biblias integradas: {}", e))?
}

fn extract_self_test_path() -> Option<String> {
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--self-test" {
            return args.next().or_else(|| Some("self-test-report.json".to_string()));
        }
    }
    None
}

fn main() {
    let self_test_out = extract_self_test_path();

    let run_result = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(SharedStageState::new())
        .setup(move |app| {
            if let Some(main_win) = app.get_webview_window("main") {
                if self_test_out.is_none() {
                    let mode = match app.primary_monitor().ok().flatten() {
                        Some(mon) => {
                            let sz = mon.size();
                            compute_startup_window_mode(sz.width, sz.height, mon.scale_factor())
                        }
                        None => StartupWindowMode::Fixed {
                            width: IDEAL_MAIN_WIDTH,
                            height: IDEAL_MAIN_HEIGHT,
                        },
                    };
                    match mode {
                        StartupWindowMode::Maximize => {
                            let _ = main_win.maximize();
                        }
                        StartupWindowMode::Fixed { width, height } => {
                            let _ = main_win.set_size(Size::Logical(tauri::LogicalSize::new(width, height)));
                            let _ = main_win.center();
                        }
                    }
                    let _ = main_win.show();
                }

                let app_handle = app.handle().clone();
                main_win.on_window_event(move |event| {
                    if matches!(event, WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed) {
                        if let Some(proj) = app_handle.get_webview_window("projector") {
                            let _ = proj.close();
                        }
                    }
                });
            }

            if let Some(report_path) = self_test_out.clone() {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let monitors = collect_monitors(&app_handle).unwrap_or_default();
                    let target = monitors
                        .iter()
                        .find(|m| !m.is_primary)
                        .or_else(|| monitors.first())
                        .cloned();

                    let open_result = if let Some(ref tgt) = target {
                        open_projector_window(
                            app_handle.clone(),
                            "projector".to_string(),
                            "projector.html".to_string(),
                            tgt.left,
                            tgt.top,
                            tgt.width,
                            tgt.height,
                            true,
                            Some(tgt.id.clone()),
                        )
                        .await
                    } else {
                        Err("No se detectaron pantallas".to_string())
                    };

                    let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_millis(350))).await;

                    let projector_check = if let Some(win) = app_handle.get_webview_window("projector") {
                        let pos = win.outer_position().ok();
                        let size = win.outer_size().ok();
                        let cur = win.current_monitor().ok().flatten();
                        serde_json::json!({
                            "windowExists": true,
                            "outerPosition": pos.map(|p| [p.x, p.y]),
                            "outerSize": size.map(|s| [s.width, s.height]),
                            "currentMonitorName": cur.as_ref().and_then(|m| m.name().cloned()),
                            "currentMonitorPos": cur.as_ref().map(|m| [m.position().x, m.position().y]),
                            "currentMonitorSize": cur.as_ref().map(|m| [m.size().width, m.size().height]),
                            "isFullscreen": win.is_fullscreen().unwrap_or(false)
                        })
                    } else {
                        serde_json::json!({ "windowExists": false })
                    };

                    let _ = close_projector_window(app_handle.clone(), "projector".to_string()).await;

                    let ok = open_result.is_ok()
                        && projector_check.get("windowExists").and_then(|v| v.as_bool()) == Some(true);

                    let report = serde_json::json!({
                        "ok": ok,
                        "monitorsCount": monitors.len(),
                        "monitors": monitors,
                        "selectedTarget": target,
                        "openResult": open_result.as_ref().ok(),
                        "openError": open_result.as_ref().err(),
                        "projectorCheck": projector_check
                    });

                    let _ = std::fs::write(
                        &report_path,
                        serde_json::to_string_pretty(&report).unwrap_or_default(),
                    );
                    app_handle.exit(if ok { 0 } else { 1 });
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_monitors,
            open_projector_window,
            close_projector_window,
            focus_projector_window,
            set_projector_fullscreen,
            toggle_projector_fullscreen,
            sync_stage_to_projector,
            set_stage_frozen,
            sync_laser_to_projector,
            identify_screens,
            get_stage_state,
            notify_projector_ready,
            pick_bible_file,
            pick_update_installer,
            launch_installer_and_exit,
            open_external_url,
            read_text_file,
            list_bundled_bibles,
            read_bundled_interlinear_file,
            scan_pptx_folder,
            read_pptx_file_base64
        ])
        .run(tauri::generate_context!());

    if let Err(err) = run_result {
        eprintln!("Error al iniciar Keryx: {}", err);
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_negative_monitor_coords_correctly() {
        let (lx, ly, lw, lh) = physical_to_logical(-1080, -219, 1080, 1920, 1.0);
        assert_eq!((lx, ly, lw, lh), (-1080.0, -219.0, 1080.0, 1920.0));

        let (lx2, ly2, lw2, lh2) = physical_to_logical(-1080, -219, 1080, 1920, 1.5);
        assert!((lx2 - (-720.0)).abs() < 0.01);
        assert!((ly2 - (-146.0)).abs() < 0.01);
        assert!((lw2 - 720.0).abs() < 0.01);
        assert!((lh2 - 1280.0).abs() < 0.01);
    }

    #[test]
    fn enforces_minimum_window_dimensions() {
        let (_lx, _ly, lw, lh) = physical_to_logical(0, 0, 100, 100, 1.0);
        assert_eq!(lw, 320.0);
        assert_eq!(lh, 240.0);
    }

    #[test]
    fn compares_monitor_bounds_accurately() {
        assert!(is_same_monitor_bounds((-1080, -219), (1080, 1920), (-1080, -219), (1080, 1920)));
        assert!(!is_same_monitor_bounds((0, 0), (2560, 1440), (-1080, -219), (1080, 1920)));
    }

    #[test]
    fn read_text_file_reads_and_validates_missing() {
        let tmp = std::env::temp_dir().join("daystar_test_bible.json");
        std::fs::write(&tmp, "{\"name\":\"RVR1960\",\"books\":{}}").unwrap();
        let rt = tauri::async_runtime::block_on(read_text_file(tmp.to_string_lossy().into_owned()));
        assert!(rt.is_ok());
        assert!(rt.unwrap().contains("RVR1960"));
        let _ = std::fs::remove_file(&tmp);

        let missing = tauri::async_runtime::block_on(read_text_file("Z:\\nonexistent_daystar_123.json".into()));
        assert!(missing.is_err());
    }

    #[test]
    fn computes_startup_window_mode_for_resolutions() {
        assert_eq!(
            compute_startup_window_mode(2560, 1440, 1.0),
            StartupWindowMode::Fixed {
                width: IDEAL_MAIN_WIDTH,
                height: IDEAL_MAIN_HEIGHT,
            }
        );
        assert_eq!(
            compute_startup_window_mode(1920, 1080, 1.0),
            StartupWindowMode::Fixed {
                width: IDEAL_MAIN_WIDTH,
                height: IDEAL_MAIN_HEIGHT,
            }
        );
        assert_eq!(
            compute_startup_window_mode(1366, 768, 1.0),
            StartupWindowMode::Maximize
        );
        assert_eq!(
            compute_startup_window_mode(1280, 720, 1.0),
            StartupWindowMode::Maximize
        );
        assert_eq!(
            compute_startup_window_mode(1920, 1080, 1.25),
            StartupWindowMode::Fixed {
                width: IDEAL_MAIN_WIDTH,
                height: IDEAL_MAIN_HEIGHT,
            }
        );
        assert_eq!(
            compute_startup_window_mode(1920, 1080, 1.5),
            StartupWindowMode::Maximize
        );
    }

    #[test]
    fn reads_bundled_bibles_manifest_from_dir() {
        let dir = std::env::temp_dir().join("daystar_bundled_bibles_test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        std::fs::write(dir.join("RVR1960.json"), "{\"id\":\"rvr1960\",\"name\":\"RVR1960\",\"language\":\"es\",\"books\":{}}").unwrap();
        std::fs::write(dir.join("ESV.json"), "{\"id\":\"esv\",\"name\":\"ESV\",\"language\":\"en\",\"books\":{}}").unwrap();
        let manifest = serde_json::json!([
            {
                "id": "rvr1960",
                "short": "RVR1960",
                "name": "RVR1960",
                "fullName": "Biblia Reina Valera 1960",
                "language": "es",
                "fileName": "RVR1960.json",
                "booksCount": 66,
                "versesCount": 31203
            },
            {
                "id": "esv",
                "short": "ESV",
                "name": "ESV",
                "fullName": "English Standard Version 2016",
                "language": "en",
                "fileName": "ESV.json",
                "booksCount": 66,
                "versesCount": 31107
            },
            {
                "id": "missing",
                "short": "MISS",
                "name": "MISS",
                "fullName": "Missing Bible",
                "language": "es",
                "fileName": "MISSING.json",
                "booksCount": 66,
                "versesCount": 0
            }
        ]);
        std::fs::write(dir.join("manifest.json"), manifest.to_string()).unwrap();

        let items = collect_bundled_bibles_from_dir(&dir).unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].short, "RVR1960");
        assert_eq!(items[0].language, "es");
        assert_eq!(items[0].books_count, 66);
        assert!(items[0].path.ends_with("RVR1960.json"));
        assert_eq!(items[1].short, "ESV");
        assert_eq!(items[1].language, "en");
        assert!(items[1].path.ends_with("ESV.json"));

        let empty = collect_bundled_bibles_from_dir(&dir.join("nonexistent")).unwrap();
        assert!(empty.is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn computes_identify_popup_centered_on_monitor() {
        let p = MonitorInfo {
            id: "native-0-p".to_string(),
            label: "Pantalla 1".to_string(),
            width: 2560,
            height: 1440,
            left: 0,
            top: 0,
            is_primary: true,
            is_current_window: true,
            scale_factor: 1.0,
            source: "native".to_string(),
        };
        let (x1, y1, w1, h1) = compute_identify_popup_bounds(&p, 360.0, 170.0);
        assert_eq!((w1, h1), (360.0, 170.0));
        assert!((x1 - 1100.0).abs() < 0.01);
        assert!((y1 - 635.0).abs() < 0.01);

        let s = MonitorInfo {
            id: "native-1-s".to_string(),
            label: "Pantalla 2".to_string(),
            width: 1080,
            height: 1920,
            left: -1080,
            top: -219,
            is_primary: false,
            is_current_window: false,
            scale_factor: 1.0,
            source: "native".to_string(),
        };
        let (x2, y2, w2, h2) = compute_identify_popup_bounds(&s, 360.0, 170.0);
        assert_eq!((w2, h2), (360.0, 170.0));
        assert!((x2 - (-720.0)).abs() < 0.01);
        assert!((y2 - 656.0).abs() < 0.01);
    }

    fn make_temp_dir(suffix: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "daystar_qa_{}_{}",
            std::process::id(),
            suffix
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn sanitizes_invalid_scale_factors_and_clamps_bounds() {
        assert_eq!(sanitize_scale_factor(0.0), 1.0);
        assert_eq!(sanitize_scale_factor(-2.0), 1.0);
        assert_eq!(sanitize_scale_factor(0.05), 1.0);
        assert_eq!(sanitize_scale_factor(f64::NAN), 1.0);
        assert_eq!(sanitize_scale_factor(f64::INFINITY), 1.0);
        assert_eq!(sanitize_scale_factor(f64::NEG_INFINITY), 1.0);
        assert_eq!(sanitize_scale_factor(25.0), 1.0);
        assert_eq!(sanitize_scale_factor(1.5), 1.5);

        assert_eq!(
            clamp_window_bounds(i32::MIN, i32::MAX, 0, u32::MAX),
            (MIN_WINDOW_COORD, MAX_WINDOW_COORD, MIN_WINDOW_WIDTH, MAX_WINDOW_HEIGHT)
        );

        let (lx, ly, lw, lh) = physical_to_logical(-50_000, 50_000, 10, 99_999, f64::INFINITY);
        assert_eq!((lx, ly, lw, lh), (-32768.0, 32768.0, 320.0, 16384.0));
    }

    #[test]
    fn resolves_bounds_by_monitor_id_coords_and_clamped_fallback() {
        let monitors = vec![
            MonitorInfo {
                id: "native-0-p".to_string(),
                label: "Primary".to_string(),
                width: 1920,
                height: 1080,
                left: 0,
                top: 0,
                is_primary: true,
                is_current_window: true,
                scale_factor: 1.25,
                source: "native".to_string(),
            },
            MonitorInfo {
                id: "native-1-s".to_string(),
                label: "Projector".to_string(),
                width: 1280,
                height: 720,
                left: 1920,
                top: 0,
                is_primary: false,
                is_current_window: false,
                scale_factor: f64::NAN,
                source: "native".to_string(),
            },
        ];

        assert_eq!(
            resolve_bounds_from_monitors(&monitors, 0, 0, 800, 600, Some("native-1-s")),
            (1920, 0, 1280, 720, 1.0)
        );

        assert_eq!(
            resolve_bounds_from_monitors(&monitors, 0, 0, 1920, 1080, Some("   ")),
            (0, 0, 1920, 1080, 1.25)
        );

        assert_eq!(
            resolve_bounds_from_monitors(&monitors, -99_999, 99_999, 50, 80_000, Some("missing")),
            (MIN_WINDOW_COORD, MAX_WINDOW_COORD, MIN_WINDOW_WIDTH, MAX_WINDOW_HEIGHT, 1.0)
        );
    }

    #[test]
    fn validates_window_labels_and_projector_urls() {
        assert!(validate_projector_label("").is_err());
        assert!(validate_projector_label("   ").is_err());
        assert!(validate_projector_label("main").is_err());
        assert!(validate_projector_label("bad label").is_err());
        assert!(validate_projector_label("bad!label").is_err());
        assert!(validate_projector_label(&"a".repeat(MAX_WINDOW_LABEL_LEN + 1)).is_err());

        assert_eq!(validate_projector_label("projector"), Ok("projector"));
        assert_eq!(validate_projector_label("screen-id_1:a/b"), Ok("screen-id_1:a/b"));

        assert!(validate_projector_url("").is_err());
        assert!(validate_projector_url("   ").is_err());
        assert!(validate_projector_url("proj\0.html").is_err());
        assert!(validate_projector_url("../secret.html").is_err());
        assert!(validate_projector_url("sub/../projector.html").is_err());
        assert_eq!(
            validate_projector_url("  projector.html?v=1  "),
            Ok("projector.html?v=1")
        );
    }

    #[test]
    fn compute_identify_popup_handles_edge_monitors_and_invalid_popup_sizes() {
        let tiny = MonitorInfo {
            id: "tiny".to_string(),
            label: "Tiny".to_string(),
            width: 100,
            height: 80,
            left: 0,
            top: 0,
            is_primary: false,
            is_current_window: false,
            scale_factor: f64::NAN,
            source: "native".to_string(),
        };
        let (x, y, w, h) = compute_identify_popup_bounds(&tiny, -10.0, f64::INFINITY);
        assert!(x.is_finite() && y.is_finite());
        assert_eq!((w, h), (200.0, 120.0));

        let hidpi = MonitorInfo {
            id: "hidpi".to_string(),
            label: "HiDPI".to_string(),
            width: 3840,
            height: 2160,
            left: 0,
            top: 0,
            is_primary: true,
            is_current_window: true,
            scale_factor: 2.0,
            source: "native".to_string(),
        };
        let (hx, hy, hw, hh) = compute_identify_popup_bounds(&hidpi, 360.0, 170.0);
        assert_eq!((hw, hh), (360.0, 170.0));
        assert!((hx - 780.0).abs() < 0.01);
        assert!((hy - 455.0).abs() < 0.01);
    }

    #[test]
    fn encode_query_component_handles_utf8_spaces_and_reserved_chars() {
        assert_eq!(encode_query_component(""), "");
        assert_eq!(
            encode_query_component("Pantalla 1 — Español & Proyector=?"),
            "Pantalla+1+%E2%80%94+Espa%C3%B1ol+%26+Proyector%3D%3F"
        );
    }

    #[test]
    fn read_text_file_handles_empty_null_directory_invalid_utf8_and_os_read_error() {
        assert!(tauri::async_runtime::block_on(read_text_file(String::new())).is_err());
        assert!(tauri::async_runtime::block_on(read_text_file("   ".to_string())).is_err());
        assert!(tauri::async_runtime::block_on(read_text_file("bad\0path.json".to_string())).is_err());

        let dir = make_temp_dir("read_edge");
        let non_json_err = tauri::async_runtime::block_on(read_text_file("C:\\secret.txt".to_string()));
        assert!(non_json_err.is_err());
        assert!(non_json_err.unwrap_err().contains(".json"));

        let dir_json = dir.join("folder.json");
        std::fs::create_dir_all(&dir_json).unwrap();
        let dir_err = tauri::async_runtime::block_on(read_text_file(
            path_to_utf8_string(&dir_json).unwrap(),
        ));
        assert!(dir_err.is_err());
        assert!(dir_err.unwrap_err().contains("carpeta"));

        let bin_path = dir.join("binary.json");
        std::fs::write(&bin_path, [0xFF_u8, 0xFE, 0x00, 0x80]).unwrap();
        let utf8_err = tauri::async_runtime::block_on(read_text_file(
            path_to_utf8_string(&bin_path).unwrap(),
        ));
        assert!(utf8_err.is_err());
        assert!(utf8_err.unwrap_err().contains("UTF-8"));

        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            let locked_path = dir.join("locked.json");
            std::fs::write(&locked_path, "{\"ok\":true}").unwrap();
            let _exclusive_lock = std::fs::OpenOptions::new()
                .read(true)
                .write(true)
                .share_mode(0)
                .open(&locked_path)
                .unwrap();
            let locked_err = tauri::async_runtime::block_on(read_text_file(
                path_to_utf8_string(&locked_path).unwrap(),
            ));
            assert!(locked_err.is_err());
        }

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn bundled_bibles_handles_corrupt_json_traversal_dirs_and_fallback() {
        let dir = make_temp_dir("bundled_edge");

        // JSON corrupto en manifest.json debe propagar error controlado en try_*
        let corrupt_dir = dir.join("corrupt");
        std::fs::create_dir_all(&corrupt_dir).unwrap();
        std::fs::write(corrupt_dir.join("manifest.json"), "{ invalid json [").unwrap();
        let corrupt_res = collect_bundled_bibles_from_dir(&corrupt_dir);
        assert!(corrupt_res.is_err());
        assert!(corrupt_res.unwrap_err().contains("JSON inválido"));

        // manifest.json como carpeta debe propagar error controlado
        let dir_manifest = dir.join("dir_manifest");
        std::fs::create_dir_all(dir_manifest.join("manifest.json")).unwrap();
        assert!(collect_bundled_bibles_from_dir(&dir_manifest).is_err());

        // Entradas peligrosas (traversal, vacías, carpeta como fileName) deben ignorarse
        let safe_dir = dir.join("safe");
        std::fs::create_dir_all(safe_dir.join("sub_dir.json")).unwrap();
        std::fs::write(dir.join("secret.json"), "{}").unwrap();
        std::fs::write(safe_dir.join("VALID.json"), "{}").unwrap();
        let manifest = serde_json::json!([
            { "id": "trav", "short": "TR", "name": "TR", "fileName": "../secret.json" },
            { "id": "", "short": "EMPTY", "name": "EMPTY", "fileName": "VALID.json" },
            { "id": "dir", "short": "DIR", "name": "DIR", "fileName": "sub_dir.json" },
            { "id": "ok", "short": "OK", "name": "OK", "fileName": "VALID.json" }
        ]);
        std::fs::write(safe_dir.join("manifest.json"), manifest.to_string()).unwrap();
        let filtered = collect_bundled_bibles_from_dir(&safe_dir).unwrap();
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].id, "ok");

        // Fallback a resources/bibles cuando bibles/ no existe
        let res_root = dir.join("res_root");
        let fallback_dir = res_root.join("resources").join("bibles");
        std::fs::create_dir_all(&fallback_dir).unwrap();
        std::fs::write(fallback_dir.join("FB.json"), "{}").unwrap();
        std::fs::write(
            fallback_dir.join("manifest.json"),
            serde_json::json!([
                { "id": "fb", "short": "FB", "name": "FB", "fileName": "FB.json" }
            ])
            .to_string(),
        )
        .unwrap();
        let fallback_items = list_bundled_bibles_from_resource_dir(&res_root).unwrap();
        assert_eq!(fallback_items.len(), 1);
        assert_eq!(fallback_items[0].id, "fb");

        // Si bibles/manifest.json está corrupto, list_bundled_bibles_from_resource_dir propaga el error
        let primary_dir = res_root.join("bibles");
        std::fs::create_dir_all(&primary_dir).unwrap();
        std::fs::write(primary_dir.join("manifest.json"), "not-json").unwrap();
        assert!(list_bundled_bibles_from_resource_dir(&res_root).is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn loads_real_bundled_bibles_manifest_from_repo_resources() {
        let manifest_root = Path::new(env!("CARGO_MANIFEST_DIR"));
        let manifest_path = manifest_root.join("resources").join("bibles").join("manifest.json");
        let items = list_bundled_bibles_from_resource_dir(manifest_root).unwrap();
        if manifest_path.is_file() {
            assert!(!items.is_empty());
            assert!(items.iter().all(|b| !b.id.is_empty() && !b.path.is_empty() && Path::new(&b.path).is_file()));
        } else {
            // En CI o clones sin Biblias locales, debe devolver una lista vacía sin fallar
            assert!(items.is_empty());
        }
    }

    #[test]
    fn shared_stage_state_handles_concurrent_updates_and_poisoned_mutex() {
        let state = SharedStageState::new();
        assert_eq!(state.get().unwrap(), None);

        std::thread::scope(|s| {
            for i in 0..8 {
                let st = &state;
                s.spawn(move || {
                    st.set(serde_json::json!({ "verse": i })).unwrap();
                    let _ = st.get().unwrap();
                });
            }
        });
        assert!(state.get().unwrap().is_some());

        let poisoned = SharedStageState::new();
        let _ = std::thread::scope(|s| {
            s.spawn(|| {
                let _guard = poisoned.0.lock().unwrap();
                panic!("simulated panic while holding lock");
            })
            .join()
        });
        assert!(poisoned.get().is_err());
        assert!(poisoned.set(serde_json::json!({ "recovered": false })).is_err());
    }

    #[test]
    fn identify_tracker_invalidates_stale_generations() {
        let tracker = IdentifyTracker::new();
        let g1 = tracker.next_generation();
        assert!(tracker.is_current(g1));
        let g2 = tracker.next_generation();
        assert!(!tracker.is_current(g1));
        assert!(tracker.is_current(g2));
    }

    #[test]
    fn shared_stage_state_supports_freeze_and_unfreeze_flow() {
        let state = SharedStageState::new();

        // Congelar sin estado previo ni payload explícito falla limpio
        let empty_freeze = state.set_frozen(true, None);
        assert!(empty_freeze.is_err());
        assert!(empty_freeze.unwrap_err().contains("No hay estado previo"));

        // Estado en vivo inicial se emite normalmente
        let v1 = serde_json::json!({ "ref": "Juan 3:16" });
        assert_eq!(state.set(v1.clone()).unwrap(), Some(v1.clone()));
        assert_eq!(state.get().unwrap(), Some(v1.clone()));

        // Congelar usando último live_payload
        let (is_frozen, emit_frozen) = state.set_frozen(true, None).unwrap();
        assert!(is_frozen);
        assert_eq!(emit_frozen, Some(v1.clone()));

        // Mientras está congelado, push actualiza live_payload pero NO emite
        let v2 = serde_json::json!({ "ref": "Salmos 23:1" });
        assert_eq!(state.set(v2.clone()).unwrap(), None);
        assert_eq!(state.get().unwrap(), Some(v1.clone()));

        // Congelar con payload explícito reemplaza frozen_payload
        let v_explicit = serde_json::json!({ "ref": "Génesis 1:1" });
        let (still_frozen, emit_explicit) = state.set_frozen(true, Some(v_explicit.clone())).unwrap();
        assert!(still_frozen);
        assert_eq!(emit_explicit, Some(v_explicit.clone()));
        assert_eq!(state.get().unwrap(), Some(v_explicit));

        // Descongelar emite inmediatamente live_payload (v2) y limpia frozen_payload
        let (unfrozen, emit_live) = state.set_frozen(false, None).unwrap();
        assert!(!unfrozen);
        assert_eq!(emit_live, Some(v2.clone()));
        assert_eq!(state.get().unwrap(), Some(v2));
    }

    #[test]
    fn scan_pptx_folder_validates_inputs_depth_and_extensions() {
        assert!(tauri::async_runtime::block_on(scan_pptx_folder(String::new())).is_err());
        assert!(tauri::async_runtime::block_on(scan_pptx_folder("   ".to_string())).is_err());
        assert!(tauri::async_runtime::block_on(scan_pptx_folder(
            "Z:\\nonexistent_pptx_dir_12345".to_string()
        ))
        .is_err());

        let dir = make_temp_dir("scan_pptx");
        let empty_res = tauri::async_runtime::block_on(scan_pptx_folder(
            path_to_utf8_string(&dir).unwrap(),
        ))
        .unwrap();
        assert!(empty_res.is_empty());

        // Archivo regular en lugar de carpeta debe fallar
        let not_a_dir = dir.join("archivo.pptx");
        std::fs::write(&not_a_dir, b"PK\x03\x04").unwrap();
        assert!(tauri::async_runtime::block_on(scan_pptx_folder(
            path_to_utf8_string(&not_a_dir).unwrap()
        ))
        .is_err());

        // Subcarpeta válida + archivo no-pptx ignorado + profundidad > 5 ignorada
        let sub = dir.join("Adoracion");
        std::fs::create_dir_all(&sub).unwrap();
        std::fs::write(sub.join("Alabanza.PPTX"), b"pptx-bytes").unwrap();
        std::fs::write(sub.join("notas.txt"), b"ignored").unwrap();

        let mut deep = dir.clone();
        for i in 1..=6 {
            deep = deep.join(format!("d{}", i));
        }
        std::fs::create_dir_all(&deep).unwrap();
        std::fs::write(deep.join("TooDeep.pptx"), b"deep").unwrap();

        let entries = tauri::async_runtime::block_on(scan_pptx_folder(
            path_to_utf8_string(&dir).unwrap(),
        ))
        .unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].relative_path, "Adoracion/Alabanza.PPTX");
        assert_eq!(entries[0].name, "Alabanza.PPTX");
        assert_eq!(entries[0].size, 10);
        assert_eq!(entries[1].relative_path, "archivo.pptx");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn read_pptx_file_base64_validates_and_encodes() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"foob"), "Zm9vYg==");
        assert_eq!(encode_base64(b"fooba"), "Zm9vYmE=");
        assert_eq!(encode_base64(b"foobar"), "Zm9vYmFy");

        assert!(tauri::async_runtime::block_on(read_pptx_file_base64(String::new())).is_err());
        assert!(tauri::async_runtime::block_on(read_pptx_file_base64(
            "Z:\\missing_deck.pptx".to_string()
        ))
        .is_err());

        let dir = make_temp_dir("read_pptx_b64");
        let txt_file = dir.join("invalid.txt");
        std::fs::write(&txt_file, b"hello").unwrap();
        let ext_err = tauri::async_runtime::block_on(read_pptx_file_base64(
            path_to_utf8_string(&txt_file).unwrap(),
        ));
        assert!(ext_err.is_err());
        assert!(ext_err.unwrap_err().contains("Extensión no permitida"));

        let dir_pptx = dir.join("folder.pptx");
        std::fs::create_dir_all(&dir_pptx).unwrap();
        assert!(tauri::async_runtime::block_on(read_pptx_file_base64(
            path_to_utf8_string(&dir_pptx).unwrap()
        ))
        .is_err());

        let valid_pptx = dir.join("canto.pptx");
        std::fs::write(&valid_pptx, b"foobar").unwrap();
        let b64 = tauri::async_runtime::block_on(read_pptx_file_base64(
            path_to_utf8_string(&valid_pptx).unwrap(),
        ))
        .unwrap();
        assert_eq!(b64, "Zm9vYmFy");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn validate_installer_path_rejects_bad_inputs_and_accepts_exe() {
        assert!(validate_installer_path("").is_err());
        assert!(validate_installer_path("Z:\\missing_setup.exe").is_err());

        let dir = make_temp_dir("validate_installer");
        let txt_file = dir.join("setup.txt");
        std::fs::write(&txt_file, b"not an exe").unwrap();
        assert!(validate_installer_path(&path_to_utf8_string(&txt_file).unwrap()).is_err());

        let folder_exe = dir.join("dir.exe");
        std::fs::create_dir_all(&folder_exe).unwrap();
        assert!(validate_installer_path(&path_to_utf8_string(&folder_exe).unwrap()).is_err());

        let valid_exe = dir.join("Keryx_1.0.1_x64-setup.exe");
        std::fs::write(&valid_exe, b"MZ").unwrap();
        assert!(validate_installer_path(&path_to_utf8_string(&valid_exe).unwrap()).is_ok());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_bundled_interlinear_rejects_traversal_and_finds_manifest() {
        let dir = make_temp_dir("interlinear_res");
        let il_dir = dir.join("interlinear");
        std::fs::create_dir_all(&il_dir).unwrap();
        let manifest = il_dir.join("manifest.json");
        std::fs::write(&manifest, b"{}").unwrap();

        assert!(resolve_bundled_interlinear_file(&dir, "../secret.json").is_err());
        assert!(resolve_bundled_interlinear_file(&dir, "sub/manifest.json").is_err());
        assert!(resolve_bundled_interlinear_file(&dir, "").is_err());
        assert!(resolve_bundled_interlinear_file(&dir, "missing.json").is_err());
        assert_eq!(
            resolve_bundled_interlinear_file(&dir, "manifest.json").unwrap(),
            manifest
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn validate_external_url_allows_https_and_rejects_unsafe() {
        assert_eq!(
            validate_external_url("https://github.com/dvamain80-maker/keryx"),
            Ok("https://github.com/dvamain80-maker/keryx")
        );
        assert!(validate_external_url("").is_err());
        assert!(validate_external_url("http://example.com").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("https://example.com/a b").is_err());
        assert!(validate_external_url("https://example.com/\n").is_err());
    }

    #[test]
    fn computes_windowed_projector_bounds_centered_and_16_9() {
        let (x, y, w, h) = compute_windowed_projector_bounds(0, 0, 1920, 1080, 1.0);
        assert_eq!(w, 1120);
        assert_eq!(h, 630);
        assert_eq!(x, 400);
        assert_eq!(y, 225);

        let (sx, sy, sw, sh) = compute_windowed_projector_bounds(100, 50, 1366, 768, 1.0);
        assert!(sw >= 640 && sw <= 1120);
        assert!(sh >= 360 && sh <= 630);
        assert!(sx > 100 && sy > 50);
    }
}
