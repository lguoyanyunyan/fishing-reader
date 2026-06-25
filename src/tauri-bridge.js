export function isTauriRuntime() {
  return Boolean(window.__TAURI__);
}

export async function invokeNative(command, args = {}) {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return null;
  return invoke(command, args);
}

export async function setNativeTitle(title) {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow) return;

  try {
    await currentWindow.setTitle(title || "Notes");
  } catch {
    // The browser preview does not expose native window controls.
  }
}

export async function setNativeAlwaysOnTop(enabled) {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.setAlwaysOnTop) return;

  try {
    await currentWindow.setAlwaysOnTop(Boolean(enabled));
  } catch {
    // Keep the browser preview and unsupported platforms quiet.
  }
}

export async function minimizeNativeWindow() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.minimize) return;
  await currentWindow.minimize();
}

export async function toggleNativeMaximize() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.toggleMaximize) return;
  await currentWindow.toggleMaximize();
}

export async function closeNativeWindow() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.close) return;
  await currentWindow.close();
}

export async function startNativeDrag() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.startDragging) return;
  await currentWindow.startDragging();
}

/** Hide the window (keep app alive in tray). */
export async function hideNativeWindow() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.hide) return;
  await currentWindow.hide();
}

/** Restore a hidden window. */
export async function showNativeWindow() {
  const currentWindow = getCurrentNativeWindow();
  if (!currentWindow?.show) return;
  await currentWindow.show();
}

// ---------------------------------------------------------------------------
// Two-phase native book API: open → read chapter by chapter
// ---------------------------------------------------------------------------

/**
 * Open a book on the Rust side.  Returns metadata + chapter list.
 * @param {string} path  Absolute file path.
 * @returns {Promise<{book_id:string, name:string, size:number, encoding:string, chapters:{title:string}[]} | null>}
 */
export async function openNativeBook(path) {
  if (!isTauriRuntime() || !path) return null;
  return invokeNative("open_book", { path });
}

/**
 * Read a single chapter from a previously opened book.
 * @param {string} bookId
 * @param {number} chapterIndex
 * @returns {Promise<{title:string, text:string} | null>}
 */
export async function readNativeChapter(bookId, chapterIndex) {
  if (!isTauriRuntime() || !bookId) return null;
  return invokeNative("read_chapter", { bookId, chapterIndex });
}

// ---------------------------------------------------------------------------
// Persistence – settings & progress stored in Tauri app data directory
// ---------------------------------------------------------------------------

/**
 * Load settings from the Rust backend (app data dir).
 * @returns {Promise<object | null>}
 */
export async function loadNativeSettings() {
  if (!isTauriRuntime()) return null;
  const json = await invokeNative("load_settings");
  if (json === null || json === undefined) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Save settings to the Rust backend.
 * Pass `null` to delete the persisted file.
 */
export async function saveNativeSettings(settings) {
  if (!isTauriRuntime()) return;
  await invokeNative("save_settings", {
    settings: settings ? JSON.stringify(settings) : null
  });
}

/**
 * Load reading progress from the Rust backend.
 * @returns {Promise<object | null>}
 */
export async function loadNativeProgress() {
  if (!isTauriRuntime()) return null;
  const json = await invokeNative("load_progress");
  if (json === null || json === undefined) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Save reading progress to the Rust backend.
 * Pass `null` to delete the persisted file.
 */
/**
 * Toggle whether closing the window hides to tray (true) or quits (false).
 */
export async function setNativeCloseToTray(enabled) {
  if (!isTauriRuntime()) return;
  await invokeNative("set_close_to_tray", { enabled });
}

export async function saveNativeProgress(progress) {
  if (!isTauriRuntime()) return;
  await invokeNative("save_progress", {
    progress: progress ? JSON.stringify(progress) : null
  });
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function getCurrentNativeWindow() {
  const getCurrentWindow = window.__TAURI__?.window?.getCurrentWindow;
  return getCurrentWindow ? getCurrentWindow() : null;
}
