# Fishing Reader Prototype

A low-distraction local novel reader prototype aimed at a future Tauri desktop app.

The frontend has no runtime npm dependencies, so the reading experience can be tested in a browser first. After Rust/Cargo and the Tauri CLI are available, the same frontend can run inside the Tauri shell.

## Implemented

- Open local `.txt` files
- Drag and drop `.txt` files into the reader
- Try UTF-8 / GB18030 / GBK decoding
- Detect common chapter headings
- Chapter list and chapter jump
- Previous/next chapter and previous/next page
- Save reading position in `localStorage`
- Clear saved progress and reset local reading settings
- Four eye-friendly themes
- Font size, line height, and opacity controls
- Custom window title text
- Collapsible side panel and hideable toolbar
- Stealth display mode and quick privacy screen
- Search across the current book, with result jump
- Tauri 2 project config and minimal Rust entry
- Tauri global API bridge for native window title sync
- Tauri bridge for native always-on-top state
- Rust commands: `app_ready` and `read_text_file`

## Technical Chain

See [docs/技术链.md](docs/技术链.md) for the full development chain, including the current browser prototype stack, the future Tauri desktop stack, environment requirements, commands, and verification steps.

## Shortcuts

- `Esc`: restore side panel, toolbar, and normal reading view
- `Alt + Q`: toggle privacy screen
- `Alt + S`: show/hide side panel
- `Alt + H`: show/hide toolbar
- `Alt + T`: cycle theme
- `Alt + M`: toggle stealth mode
- `Alt + Left / Right`: previous/next page
- `Alt + Up / Down`: previous/next chapter

## Browser Preview

```powershell
npm.cmd run dev
```

Open:

```text
http://localhost:5173
```

You can also open `index.html` directly for basic testing.

## Tauri Run

Rust/Cargo is required before running the desktop shell.

```powershell
npm.cmd install
npm.cmd run tauri:dev
```

Rust/Cargo and the local Tauri CLI have been installed and verified on this machine. If a new terminal cannot find `cargo`, reopen the terminal or add `%USERPROFILE%\.cargo\bin` to `Path`.

The release executable is generated at:

```text
src-tauri\target\release\fishing-reader.exe
```
