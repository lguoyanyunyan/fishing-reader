import {
  closeNativeWindow,
  isTauriRuntime,
  loadNativeProgress,
  loadNativeSettings,
  minimizeNativeWindow,
  openNativeBook,
  readNativeChapter,
  saveNativeProgress,
  saveNativeSettings,
  setNativeAlwaysOnTop,
  setNativeCloseToTray,
  setNativeTitle,
  startNativeDrag,
  toggleNativeMaximize
} from "./tauri-bridge.js";

const DEFAULT_SETTINGS = {
  theme: "paper",
  title: "Notes",
  fontSize: 18,
  lineHeight: 1.75,
  opacity: 0.96,
  alwaysOnTop: false,
  closeToTray: true,
  panelCollapsed: false,
  toolbarHidden: false,
  stealth: false
};

const state = {
  book: null,
  nativeBook: null,
  chapters: [],
  currentChapter: 0,
  settings: { ...DEFAULT_SETTINGS }
};

const elements = {
  app: document.querySelector("#app"),
  fileInput: document.querySelector("#fileInput"),
  appTitle: document.querySelector("#appTitle"),
  titlebar: document.querySelector("#titlebar"),
  titlebarTitle: document.querySelector("#titlebarTitle"),
  windowMinimize: document.querySelector("#windowMinimize"),
  windowMaximize: document.querySelector("#windowMaximize"),
  windowClose: document.querySelector("#windowClose"),
  titleInput: document.querySelector("#titleInput"),
  themeSelect: document.querySelector("#themeSelect"),
  fontSize: document.querySelector("#fontSize"),
  lineHeight: document.querySelector("#lineHeight"),
  opacity: document.querySelector("#opacity"),
  opacityValue: document.querySelector("#opacityValue"),
  alwaysOnTop: document.querySelector("#alwaysOnTop"),
  closeToTray: document.querySelector("#closeToTray"),
  bookName: document.querySelector("#bookName"),
  progressText: document.querySelector("#progressText"),
  readerScroll: document.querySelector("#readerScroll"),
  readerContent: document.querySelector("#readerContent"),
  dropOverlay: document.querySelector("#dropOverlay"),
  searchInput: document.querySelector("#searchInput"),
  searchResults: document.querySelector("#searchResults"),
  chapterList: document.querySelector("#chapterList"),
  collapsePanel: document.querySelector("#collapsePanel"),
  showPanel: document.querySelector("#showPanel"),
  toggleToolbar: document.querySelector("#toggleToolbar"),
  privacyToggle: document.querySelector("#privacyToggle"),
  privacyScreen: document.querySelector("#privacyScreen"),
  restoreUi: document.querySelector("#restoreUi"),
  prevPage: document.querySelector("#prevPage"),
  nextPage: document.querySelector("#nextPage"),
  prevChapter: document.querySelector("#prevChapter"),
  nextChapter: document.querySelector("#nextChapter"),
  stealthMode: document.querySelector("#stealthMode"),
  clearProgress: document.querySelector("#clearProgress"),
  resetSettings: document.querySelector("#resetSettings")
};

const SETTINGS_KEY = "fishing-reader-settings";
const LAST_BOOK_KEY = "fishing-reader-last-book";

async function loadSettings() {
  let saved = null;
  if (isTauriRuntime()) {
    saved = await loadNativeSettings();
  }
  if (!saved) {
    saved = readJson(SETTINGS_KEY);
  }
  if (saved) {
    state.settings = { ...DEFAULT_SETTINGS, ...saved };
  }
  applySettings();
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSettings() {
  const json = JSON.stringify(state.settings);
  // Always keep localStorage for browser fallback
  localStorage.setItem(SETTINGS_KEY, json);
  // Mirror to Tauri app data (fire-and-forget – no await needed)
  if (isTauriRuntime()) {
    saveNativeSettings(state.settings);
  }
}

function applySettings() {
  const { theme, title, fontSize, lineHeight, opacity, alwaysOnTop, closeToTray, panelCollapsed, toolbarHidden, stealth } = state.settings;
  const windowOpacity = clamp(Number(opacity) || DEFAULT_SETTINGS.opacity, 0.35, 1);
  elements.app.dataset.theme = theme;
  elements.app.classList.toggle("panel-collapsed", panelCollapsed);
  elements.app.classList.toggle("toolbar-hidden", toolbarHidden);
  elements.app.classList.toggle("stealth", stealth);
  document.documentElement.style.setProperty("--reader-font-size", `${fontSize}px`);
  document.documentElement.style.setProperty("--reader-line-height", lineHeight);
  document.documentElement.style.setProperty("--window-opacity", windowOpacity);
  document.documentElement.style.setProperty("--window-opacity-percent", `${Math.round(windowOpacity * 100)}%`);
  document.title = title || "Notes";
  setNativeTitle(title || "Notes");
  elements.appTitle.textContent = title || "Notes";
  elements.titlebarTitle.textContent = title || "Notes";
  elements.titleInput.value = title || "Notes";
  elements.themeSelect.value = theme;
  elements.fontSize.value = fontSize;
  elements.lineHeight.value = lineHeight;
  elements.opacity.value = windowOpacity;
  elements.opacityValue.textContent = `${Math.round(windowOpacity * 100)}%`;
  elements.alwaysOnTop.checked = Boolean(alwaysOnTop);
  setNativeAlwaysOnTop(alwaysOnTop);
  elements.closeToTray.checked = Boolean(closeToTray);
  setNativeCloseToTray(closeToTray);
}

async function handleFile(file) {
  // Phase 1 – Tauri native backend: encoding detection + chapter indexing on Rust side
  const meta = await openNativeBook(file.path);
  if (meta) {
    loadBookFromNative(meta);
    return;
  }

  // Phase 2 – browser fallback
  const buffer = await file.arrayBuffer();
  const text = decodeText(buffer);
  const id = `${file.name}:${file.size}:${file.lastModified}`;
  loadBook({
    id,
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    text
  });
}

function loadBook(book) {
  state.book = book;
  state.nativeBook = null;
  state.chapters = parseChapters(book.text);
  elements.searchInput.value = "";
  elements.searchResults.innerHTML = "";
  const lastBook = readJson(LAST_BOOK_KEY);
  const progress = lastBook?.id === book.id ? lastBook.progress : null;
  state.currentChapter = progress?.chapterIndex ?? 0;
  renderBook();
  renderChapter(state.currentChapter, progress?.scrollTop ?? 0);
  persistBookProgress();
}

function loadBookFromNative(meta) {
  state.nativeBook = meta;
  state.book = null;
  state.chapters = meta.chapters.map((c) => ({ title: c.title }));
  elements.searchInput.value = "";
  elements.searchResults.innerHTML = "";
  const lastBook = readJson(LAST_BOOK_KEY);
  const progress = lastBook?.id === meta.book_id ? lastBook.progress : null;
  state.currentChapter = progress?.chapterIndex ?? 0;
  renderBook();
  renderChapter(state.currentChapter, progress?.scrollTop ?? 0);
  persistBookProgress();
}

function decodeText(buffer) {
  const decoders = [
    () => new TextDecoder("utf-8", { fatal: true }).decode(buffer),
    () => new TextDecoder("gb18030").decode(buffer),
    () => new TextDecoder("gbk").decode(buffer),
    () => new TextDecoder().decode(buffer)
  ];

  for (const decode of decoders) {
    try {
      const text = decode();
      if (text && !text.includes("\uFFFD")) return normalizeText(text);
    } catch {
      // Try the next decoder.
    }
  }

  return normalizeText(new TextDecoder().decode(buffer));
}

function normalizeText(text) {
  return text.replace(/\r\n?/g, "\n").replace(/\uFEFF/g, "").trim();
}

function parseChapters(text) {
  const pattern = /^(?:\s*)((?:第[零〇一二两三四五六七八九十百千万\d]{1,8}[章节回卷部篇集].*)|(?:卷[零〇一二两三四五六七八九十百千万\d]{1,8}.*)|(?:Chapter\s+\d+.*))$/gim;
  const matches = [...text.matchAll(pattern)];

  if (!matches.length) {
    return [{ title: "全文", start: 0, end: text.length }];
  }

  return matches.map((match, index) => {
    const start = match.index ?? 0;
    const next = matches[index + 1];
    return {
      title: match[1].trim().slice(0, 80),
      start,
      end: next?.index ?? text.length
    };
  });
}

function renderBook() {
  elements.bookName.textContent = state.book?.name || state.nativeBook?.name || "未打开文件";
  elements.chapterList.innerHTML = "";
  state.chapters.forEach((chapter, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = chapter.title;
    button.title = chapter.title;
    button.addEventListener("click", () => renderChapter(index, 0));
    item.append(button);
    elements.chapterList.append(item);
  });
  updateChapterActive();
}

async function renderChapter(index, scrollTop = 0, highlightQuery = "") {
  if (!state.chapters.length) return;
  state.currentChapter = clamp(index, 0, state.chapters.length - 1);

  // Native (Tauri) path – chapter text lives in Rust, fetch on demand
  if (state.nativeBook && !state.book) {
    await renderNativeChapter(scrollTop, highlightQuery);
    return;
  }

  // Browser path – text is already in memory
  if (!state.book) return;
  const chapter = state.chapters[state.currentChapter];
  const content = state.book.text.slice(chapter.start, chapter.end).trim();
  const paragraphs = content.split(/\n{2,}|\n(?=\s{2,})/).map((line) => line.trim()).filter(Boolean);
  const title = chapter.title;

  elements.readerContent.innerHTML = "";
  const titleNode = document.createElement("p");
  titleNode.className = "chapter-title";
  titleNode.textContent = title;
  elements.readerContent.append(titleNode);

  const body = paragraphs.length ? paragraphs : [content || "本章暂无内容"];
  body.forEach((paragraph, paragraphIndex) => {
    if (paragraphIndex === 0 && paragraph.includes(title)) {
      paragraph = paragraph.replace(title, "").trim();
      if (!paragraph) return;
    }
    const node = document.createElement("p");
    node.textContent = paragraph;
    elements.readerContent.append(node);
  });

  requestAnimationFrame(() => {
    elements.readerScroll.scrollTop = scrollTop;
    if (highlightQuery) {
      highlightInReader(highlightQuery);
    }
    updateProgressText();
    updateChapterActive();
  });
}

async function renderNativeChapter(scrollTop, highlightQuery) {
  const payload = await readNativeChapter(state.nativeBook.book_id, state.currentChapter);
  if (!payload) {
    elements.readerContent.innerHTML = '<p class="empty-state">章节加载失败，请重新打开文件</p>';
    return;
  }

  const paragraphs = payload.text.split(/\n{2,}|\n(?=\s{2,})/).map((line) => line.trim()).filter(Boolean);
  const title = payload.title;

  elements.readerContent.innerHTML = "";
  const titleNode = document.createElement("p");
  titleNode.className = "chapter-title";
  titleNode.textContent = title;
  elements.readerContent.append(titleNode);

  const body = paragraphs.length ? paragraphs : [payload.text || "本章暂无内容"];
  body.forEach((paragraph, paragraphIndex) => {
    if (paragraphIndex === 0 && paragraph.includes(title)) {
      paragraph = paragraph.replace(title, "").trim();
      if (!paragraph) return;
    }
    const node = document.createElement("p");
    node.textContent = paragraph;
    elements.readerContent.append(node);
  });

  requestAnimationFrame(() => {
    elements.readerScroll.scrollTop = scrollTop;
    if (highlightQuery) {
      highlightInReader(highlightQuery);
    }
    updateProgressText();
    updateChapterActive();
  });
}

function searchBook(query) {
  elements.searchResults.innerHTML = "";
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 1) return;

  if (state.nativeBook && !state.book) {
    const item = document.createElement("li");
    const empty = document.createElement("span");
    empty.className = "empty-result";
    empty.textContent = "桌面版全文搜索功能开发中";
    item.append(empty);
    elements.searchResults.append(item);
    return;
  }

  if (!state.book) return;

  const lowerText = state.book.text.toLowerCase();
  const lowerQuery = normalizedQuery.toLowerCase();
  const results = [];
  let cursor = 0;

  while (results.length < 30) {
    const index = lowerText.indexOf(lowerQuery, cursor);
    if (index === -1) break;
    const chapterIndex = findChapterIndexByOffset(index);
    results.push({
      index,
      chapterIndex,
      chapterTitle: state.chapters[chapterIndex]?.title || "全文",
      excerpt: makeExcerpt(state.book.text, index, normalizedQuery.length)
    });
    cursor = index + Math.max(1, lowerQuery.length);
  }

  renderSearchResults(results, normalizedQuery);
}

function renderSearchResults(results, query) {
  if (!results.length) {
    const item = document.createElement("li");
    const empty = document.createElement("span");
    empty.className = "empty-result";
    empty.textContent = "无结果";
    item.append(empty);
    elements.searchResults.append(item);
    return;
  }

  results.forEach((result) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.title = result.excerpt;

    const title = document.createElement("strong");
    title.textContent = result.chapterTitle;
    const excerpt = document.createElement("span");
    excerpt.textContent = result.excerpt;

    button.append(title, excerpt);
    button.addEventListener("click", () => {
      renderChapter(result.chapterIndex, 0, query);
      persistBookProgress();
    });
    item.append(button);
    elements.searchResults.append(item);
  });
}

function findChapterIndexByOffset(offset) {
  const index = state.chapters.findIndex((chapter, chapterIndex) => {
    const next = state.chapters[chapterIndex + 1];
    return offset >= chapter.start && offset < (next?.start ?? chapter.end);
  });
  return index === -1 ? 0 : index;
}

function makeExcerpt(text, index, queryLength) {
  const start = Math.max(0, index - 18);
  const end = Math.min(text.length, index + queryLength + 34);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < text.length ? "..." : "";
  return `${prefix}${text.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
}

function highlightInReader(query) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return;
  const lowerQuery = normalizedQuery.toLowerCase();
  let firstMark = null;

  [...elements.readerContent.querySelectorAll("p:not(.chapter-title)")].forEach((node) => {
    const text = node.textContent || "";
    const lowerText = text.toLowerCase();
    let cursor = 0;
    let matchIndex = lowerText.indexOf(lowerQuery, cursor);
    if (matchIndex === -1) return;

    const fragment = document.createDocumentFragment();
    while (matchIndex !== -1) {
      fragment.append(document.createTextNode(text.slice(cursor, matchIndex)));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(matchIndex, matchIndex + normalizedQuery.length);
      firstMark ||= mark;
      fragment.append(mark);
      cursor = matchIndex + normalizedQuery.length;
      matchIndex = lowerText.indexOf(lowerQuery, cursor);
    }
    fragment.append(document.createTextNode(text.slice(cursor)));
    node.replaceChildren(fragment);
  });

  firstMark?.scrollIntoView({ block: "center" });
}

function updateChapterActive() {
  [...elements.chapterList.querySelectorAll("button")].forEach((button, index) => {
    button.classList.toggle("active", index === state.currentChapter);
  });
}

function updateProgressText() {
  if (!state.book && !state.nativeBook) {
    elements.progressText.textContent = "准备阅读";
    return;
  }

  const maxScroll = Math.max(1, elements.readerScroll.scrollHeight - elements.readerScroll.clientHeight);
  const pageProgress = Math.round((elements.readerScroll.scrollTop / maxScroll) * 100);
  elements.progressText.textContent = `${state.currentChapter + 1}/${state.chapters.length} · ${pageProgress}%`;
}

function persistBookProgress() {
  const book = state.book || (state.nativeBook ? { id: state.nativeBook.book_id, name: state.nativeBook.name, size: state.nativeBook.size } : null);
  if (!book) return;
  const payload = {
    id: book.id,
    name: book.name,
    size: book.size,
    lastModified: book.lastModified ?? 0,
    progress: {
      chapterIndex: state.currentChapter,
      scrollTop: elements.readerScroll.scrollTop
    }
  };
  // Always keep localStorage for browser fallback
  localStorage.setItem(LAST_BOOK_KEY, JSON.stringify(payload));
  if (isTauriRuntime()) {
    saveNativeProgress(payload);
  }
}

function clearProgress() {
  localStorage.removeItem(LAST_BOOK_KEY);
  if (isTauriRuntime()) {
    saveNativeProgress(null);
  }
  elements.progressText.textContent = (state.book || state.nativeBook) ? "进度已清除" : "无保存的进度";
}

function resetSettings() {
  state.settings = { ...DEFAULT_SETTINGS };
  localStorage.removeItem(SETTINGS_KEY);
  if (isTauriRuntime()) {
    saveNativeSettings(DEFAULT_SETTINGS);
  }
  applySettings();
  elements.progressText.textContent = state.book ? "设置已恢复" : "就绪";
}

function pageBy(direction) {
  elements.readerScroll.scrollBy({
    top: direction * Math.max(220, elements.readerScroll.clientHeight * 0.82),
    behavior: "smooth"
  });
}

async function goChapter(direction) {
  if (!state.book && !state.nativeBook) return;
  await renderChapter(state.currentChapter + direction, 0);
  persistBookProgress();
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function wireEvents() {
  elements.fileInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handleFile(file);
  });
  elements.titlebar.addEventListener("dblclick", () => toggleNativeMaximize());
  elements.titlebar.addEventListener("mousedown", (event) => {
    if (event.button === 0 && event.target.closest(".titlebar-controls") === null) {
      startNativeDrag();
    }
  });
  elements.windowMinimize.addEventListener("click", () => minimizeNativeWindow());
  elements.windowMaximize.addEventListener("click", () => toggleNativeMaximize());
  elements.windowClose.addEventListener("click", () => closeNativeWindow());
  wireDragAndDrop();
  elements.themeSelect.addEventListener("change", () => updateSetting("theme", elements.themeSelect.value));
  elements.titleInput.addEventListener("input", () => updateSetting("title", elements.titleInput.value));
  elements.fontSize.addEventListener("input", () => updateSetting("fontSize", Number(elements.fontSize.value)));
  elements.lineHeight.addEventListener("input", () => updateSetting("lineHeight", Number(elements.lineHeight.value)));
  elements.opacity.addEventListener("input", () => updateSetting("opacity", Number(elements.opacity.value)));
  elements.alwaysOnTop.addEventListener("change", () => updateSetting("alwaysOnTop", elements.alwaysOnTop.checked));
  elements.closeToTray.addEventListener("change", () => updateSetting("closeToTray", elements.closeToTray.checked));

  elements.collapsePanel.addEventListener("click", () => updateSetting("panelCollapsed", true));
  elements.showPanel.addEventListener("click", () => updateSetting("panelCollapsed", false));
  elements.toggleToolbar.addEventListener("click", () => updateSetting("toolbarHidden", !state.settings.toolbarHidden));
  elements.stealthMode.addEventListener("click", () => updateSetting("stealth", !state.settings.stealth));
  elements.privacyToggle.addEventListener("click", togglePrivacyScreen);
  elements.restoreUi.addEventListener("click", restoreUi);

  elements.prevPage.addEventListener("click", () => pageBy(-1));
  elements.nextPage.addEventListener("click", () => pageBy(1));
  elements.prevChapter.addEventListener("click", () => goChapter(-1));
  elements.nextChapter.addEventListener("click", () => goChapter(1));
  elements.clearProgress.addEventListener("click", clearProgress);
  elements.resetSettings.addEventListener("click", resetSettings);
  elements.searchInput.addEventListener("input", debounce(() => searchBook(elements.searchInput.value), 120));

  elements.readerScroll.addEventListener("scroll", debounce(() => {
    updateProgressText();
    persistBookProgress();
  }, 120));

  window.addEventListener("keydown", handleShortcut, { capture: true });
}

function wireDragAndDrop() {
  let dragDepth = 0;

  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    if (hasFileDrag(event)) {
      elements.dropOverlay.hidden = false;
    }
  });

  window.addEventListener("dragover", (event) => {
    if (!hasFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });

  window.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      elements.dropOverlay.hidden = true;
    }
  });

  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    elements.dropOverlay.hidden = true;
    const file = [...(event.dataTransfer.files || [])].find((candidate) => {
      const name = candidate.name.toLowerCase();
      return candidate.type === "text/plain" || name.endsWith(".txt");
    });

    if (!file) {
      elements.progressText.textContent = "Drop a TXT file";
      return;
    }

    handleFile(file).catch((error) => {
      elements.progressText.textContent = error.message || "File load failed";
    });
  });
}

function hasFileDrag(event) {
  return [...(event.dataTransfer?.types || [])].includes("Files");
}

function updateSetting(key, value) {
  state.settings[key] = value;
  applySettings();
  saveSettings();
}

function togglePrivacyScreen() {
  elements.privacyScreen.hidden = !elements.privacyScreen.hidden;
}

function restoreUi() {
  elements.privacyScreen.hidden = true;
  elements.dropOverlay.hidden = true;
  state.settings.panelCollapsed = false;
  state.settings.toolbarHidden = false;
  applySettings();
  saveSettings();
}

function handleShortcut(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    // Close privacy screen first if it's open
    if (!elements.privacyScreen.hidden) {
      elements.privacyScreen.hidden = true;
      return;
    }
    // Toggle side panel + toolbar: hide both ↔ show both
    const hide = !state.settings.panelCollapsed || !state.settings.toolbarHidden;
    state.settings.panelCollapsed = hide;
    state.settings.toolbarHidden = hide;
    applySettings();
    saveSettings();
    return;
  }

  if (!event.altKey) return;
  const key = event.key.toLowerCase();
  const actions = {
    q: () => togglePrivacyScreen(),
    s: () => updateSetting("panelCollapsed", !state.settings.panelCollapsed),
    h: () => updateSetting("toolbarHidden", !state.settings.toolbarHidden),
    t: () => cycleTheme(),
    m: () => updateSetting("stealth", !state.settings.stealth),
    arrowleft: () => pageBy(-1),
    arrowright: () => pageBy(1),
    arrowup: () => goChapter(-1),
    arrowdown: () => goChapter(1)
  };
  const action = actions[key];
  if (action) {
    event.preventDefault();
    event.stopPropagation();
    action();
  }
}

function cycleTheme() {
  const themes = ["paper", "warm", "night", "green", "codex-cli"];
  const next = themes[(themes.indexOf(state.settings.theme) + 1) % themes.length];
  updateSetting("theme", next);
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

async function restoreLastBookHint() {
  let lastBook = null;
  if (isTauriRuntime()) {
    lastBook = await loadNativeProgress();
  }
  if (!lastBook) {
    lastBook = readJson(LAST_BOOK_KEY);
  }
  if (!lastBook?.name) return;
  elements.bookName.textContent = lastBook.name;
  elements.progressText.textContent = "重新打开同一文件可恢复进度";
}

await loadSettings();
wireEvents();
restoreLastBookHint();
