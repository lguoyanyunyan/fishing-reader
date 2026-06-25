"""Generate tray icon assets – both PNG and raw RGBA blob for Tauri's Image::new."""


def build_rgba(width: int, height: int) -> bytearray:
    cx = cy = width // 2
    radius = width // 2 - 2
    color = (71, 106, 95, 255)  # accent #476a5f
    transparent = (0, 0, 0, 0)

    raw = bytearray()
    for y in range(height):
        for x in range(width):
            dx = x - cx
            dy = y - cy
            inside = dx * dx + dy * dy < radius * radius
            raw.extend(color if inside else transparent)
    return raw


def main() -> None:
    size = 32
    rgba = build_rgba(size, size)

    # --- PNG (for docs / external use) ---
    import struct
    import zlib

    def chunk(ct: bytes, data: bytes) -> bytes:
        body = ct + data
        crc = struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
        return struct.pack(">I", len(data)) + body + crc

    raw_png = b"\x00" + bytes(rgba)  # one filter-byte per row
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw_png))
        + chunk(b"IEND", b"")
    )

    png_path = "src-tauri/icons/tray-icon.png"
    with open(png_path, "wb") as f:
        f.write(png)
    print(f"ok  {png_path}")

    # --- RGBA blob (for Tauri Image::new_owned) ---
    rgba_path = "src-tauri/icons/tray-icon.rgba"
    with open(rgba_path, "wb") as f:
        f.write(rgba)
    print(f"ok  {rgba_path}  ({len(rgba)} bytes = {size}×{size}×4)")


if __name__ == "__main__":
    main()
