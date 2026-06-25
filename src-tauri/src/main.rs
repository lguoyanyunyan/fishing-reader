#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::Mutex;

use encoding_rs::Encoding;
use regex::Regex;
use serde::Serialize;
use tauri::{
    image::Image,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

struct ChapterMeta {
    title: String,
    /// Byte offset in the decoded UTF-8 string.
    start: usize,
    /// Byte offset in the decoded UTF-8 string.
    end: usize,
}

#[allow(dead_code)]
struct CachedBook {
    text: String,
    chapters: Vec<ChapterMeta>,
    name: String,
    size: u64,
    encoding: String,
}

struct AppState {
    books: Mutex<HashMap<String, CachedBook>>,
    /// Whether the user has hidden the window to tray for the first time.
    first_tray_hide: std::sync::atomic::AtomicBool,
    /// Whether closing the window should minimise to tray (true) or quit (false).
    close_to_tray: std::sync::atomic::AtomicBool,
}

// ---------------------------------------------------------------------------
// Payloads returned to the frontend
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
struct ChapterInfo {
    title: String,
}

#[derive(Serialize)]
struct BookMeta {
    book_id: String,
    name: String,
    size: u64,
    encoding: String,
    chapters: Vec<ChapterInfo>,
}

#[derive(Serialize)]
struct ChapterPayload {
    title: String,
    text: String,
}

// ---------------------------------------------------------------------------
// Encoding detection – mirrors the frontend TextDecoder fallback chain
// ---------------------------------------------------------------------------

fn detect_and_decode(bytes: &[u8]) -> (String, &'static str) {
    let encodings: &[&'static Encoding] = &[
        encoding_rs::UTF_8,
        encoding_rs::GB18030,
        encoding_rs::GBK,
    ];

    for enc in encodings {
        let (decoded, _, had_errors) = enc.decode(bytes);
        if !had_errors {
            return (decoded.into_owned(), enc.name());
        }
    }

    // Last resort – accept replacement characters
    let (decoded, _, _) = encoding_rs::UTF_8.decode(bytes);
    (decoded.into_owned(), "utf-8 (lossy)")
}

// ---------------------------------------------------------------------------
// Chapter detection – mirrors the frontend parseChapters() regex
// ---------------------------------------------------------------------------

fn parse_chapters(text: &str) -> Vec<ChapterMeta> {
    // (?im) = case-insensitive + multiline (^ / $ match line boundaries)
    let re = Regex::new(
        r"(?im)^\s*((?:第[零〇一二两三四五六七八九十百千万0-9]{1,8}[章节回卷部篇集][^\n]*)|(?:卷[零〇一二两三四五六七八九十百千万0-9]{1,8}[^\n]*)|(?:Chapter\s+[0-9]+[^\n]*))$",
    )
    .expect("chapter regex must compile");

    let matches: Vec<_> = re.find_iter(text).collect();

    if matches.is_empty() {
        return vec![ChapterMeta {
            title: "全文".to_string(),
            start: 0,
            end: text.len(),
        }];
    }

    matches
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let start = m.start();
            let end = matches
                .get(i + 1)
                .map(|next| next.start())
                .unwrap_or(text.len());
            let title: String = m.as_str().trim().chars().take(80).collect();
            ChapterMeta { title, start, end }
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Text normalisation – strip BOM, normalise line endings, trim
// ---------------------------------------------------------------------------

fn normalize_text(text: &str) -> String {
    text.replacen('\u{FEFF}', "", 1)
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .trim()
        .to_string()
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

/// Open a book file, detect encoding, identify chapters, and cache the full
/// text in memory.  Returns metadata + chapter list to the frontend.
#[tauri::command]
fn open_book(path: String, state: tauri::State<AppState>) -> Result<BookMeta, String> {
    let path_ref = Path::new(&path);
    let name = path_ref
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document.txt")
        .to_string();

    let bytes = fs::read(path_ref).map_err(|e| format!("无法读取文件: {e}"))?;
    let size = bytes.len() as u64;

    let (text, encoding) = detect_and_decode(&bytes);
    let text = normalize_text(&text);
    let chapters = parse_chapters(&text);

    let chapters_info: Vec<ChapterInfo> = chapters
        .iter()
        .map(|c| ChapterInfo {
            title: c.title.clone(),
        })
        .collect();

    let book_id = path.clone();

    let mut books = state
        .books
        .lock()
        .map_err(|e| format!("内部错误: {e}"))?;
    books.insert(
        book_id.clone(),
        CachedBook {
            text,
            chapters,
            name: name.clone(),
            size,
            encoding: encoding.to_string(),
        },
    );

    Ok(BookMeta {
        book_id,
        name,
        size,
        encoding: encoding.to_string(),
        chapters: chapters_info,
    })
}

/// Return the text of a single chapter from the in-memory cache.
#[tauri::command]
fn read_chapter(
    book_id: String,
    chapter_index: usize,
    state: tauri::State<AppState>,
) -> Result<ChapterPayload, String> {
    let books = state
        .books
        .lock()
        .map_err(|e| format!("内部错误: {e}"))?;
    let book = books.get(&book_id).ok_or("书籍未打开，请重新选择文件")?;

    let chapter = book
        .chapters
        .get(chapter_index)
        .ok_or("章节索引超出范围")?;

    let text = book.text[chapter.start..chapter.end]
        .trim()
        .to_string();

    Ok(ChapterPayload {
        title: chapter.title.clone(),
        text,
    })
}

#[tauri::command]
fn app_ready() -> &'static str {
    "ok"
}

#[tauri::command]
fn set_close_to_tray(
    enabled: bool,
    state: tauri::State<AppState>,
) -> Result<(), String> {
    state
        .close_to_tray
        .store(enabled, std::sync::atomic::Ordering::Relaxed);
    Ok(())
}

// ---------------------------------------------------------------------------
// Persistence – settings & progress stored in Tauri app data directory
// ---------------------------------------------------------------------------

fn data_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("无法获取数据目录: {e}"))
}

fn read_json_file(path: &std::path::Path) -> Result<Option<String>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(path).map_err(|e| format!("读取文件失败: {e}"))?;
    Ok(Some(content))
}

fn write_json_file(path: &std::path::Path, json: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建数据目录失败: {e}"))?;
    }
    fs::write(path, json).map_err(|e| format!("写入文件失败: {e}"))
}

#[tauri::command]
fn load_settings(app: tauri::AppHandle) -> Result<Option<String>, String> {
    read_json_file(&data_dir(&app)?.join("settings.json"))
}

#[tauri::command]
fn save_settings(settings: Option<String>, app: tauri::AppHandle) -> Result<(), String> {
    let dir = data_dir(&app)?;
    let path = dir.join("settings.json");
    match settings {
        Some(json) => write_json_file(&path, &json),
        None => {
            if path.exists() {
                fs::remove_file(&path).map_err(|e| format!("删除设置文件失败: {e}"))?;
            }
            Ok(())
        }
    }
}

#[tauri::command]
fn load_progress(app: tauri::AppHandle) -> Result<Option<String>, String> {
    read_json_file(&data_dir(&app)?.join("book-progress.json"))
}

#[tauri::command]
fn save_progress(progress: Option<String>, app: tauri::AppHandle) -> Result<(), String> {
    let dir = data_dir(&app)?;
    let path = dir.join("book-progress.json");
    match progress {
        Some(json) => write_json_file(&path, &json),
        None => {
            if path.exists() {
                fs::remove_file(&path).map_err(|e| format!("删除进度文件失败: {e}"))?;
            }
            Ok(())
        }
    }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            books: Mutex::new(HashMap::new()),
            first_tray_hide: std::sync::atomic::AtomicBool::new(true),
            close_to_tray: std::sync::atomic::AtomicBool::new(true),
        })
        .invoke_handler(tauri::generate_handler![
                app_ready,
                open_book,
                read_chapter,
                load_settings,
                save_settings,
                load_progress,
                save_progress,
                set_close_to_tray
            ])
        .setup(|app| {
            // -----------------------------------------------------------
            // System tray – minimise to tray instead of quitting
            // -----------------------------------------------------------

            let icon = {
                let rgba = include_bytes!("../icons/tray-icon.rgba");
                Image::new_owned(rgba.to_vec(), 32, 32)
            };

            let show_hide = MenuItemBuilder::with_id("show_hide", "显示/隐藏")
                .build(app)?;
            let quit = MenuItemBuilder::with_id("quit", "退出")
                .build(app)?;
            let menu = MenuBuilder::new(app)
                .item(&show_hide)
                .separator()
                .item(&quit)
                .build()?;

            let _tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .tooltip("Fishing Reader — 右键托盘图标退出")
                .on_menu_event(|app, event| {
                    match event.id().as_ref() {
                        "show_hide" => {
                            if let Some(window) = app.get_webview_window("main") {
                                if window.is_visible().unwrap_or(false) {
                                    let _ = window.hide();
                                } else {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            // Intercept window close → hide to tray instead of quitting.
            if let Some(window) = app.get_webview_window("main") {
                let w = window.clone();
                let app_handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        let state = app_handle.state::<AppState>();
                        if state.close_to_tray.load(std::sync::atomic::Ordering::Relaxed) {
                            api.prevent_close();
                            if state.first_tray_hide.swap(false, std::sync::atomic::Ordering::Relaxed) {
                                let _ = w.set_title("已隐藏到系统托盘 — 右键托盘图标退出");
                            }
                            let _ = w.hide();
                        }
                        // else: let the window close normally (app will exit)
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running fishing reader");
}
