#!/usr/bin/env python3
"""Draw the mark at the sizes that cannot read an SVG.

Run: `python3 scripts/make_icons.py` from `site/`. It writes:

    public/favicon.ico    16/32/48, the icon every surface can read
    public/icon-180.png   the iOS home screen
    public/icon-192.png   Android, and the manifest's small icon
    public/icon-512.png   the installed app, and the splash

`public/favicon.svg` is the same geometry and serves the tab. Chrome paints the
default globe in its history, its restore-tabs card and its new-tab tiles for a
site that ships an SVG only, and iOS crops `apple-touch-icon` to a square, so a
share card in that slot arrives as a slice of its own middle.

Drawn here rather than photographed in a browser, as `make-cards.mjs` draws the
pictures with words on them: every edge is rounded to a whole pixel, and at 16
of them a browser would blur the bars into the paper.

Dependencies: none. `zlib` and `struct` are the standard library's.
"""

import struct
import zlib
from pathlib import Path

# The light theme's, from src/lib/tokens.css: an icon sits on the platform's own
# surface and never on the reader's theme.
PAPER = (0xEC, 0xEE, 0xE8)  # --paper
MUTED = (0x5A, 0x61, 0x57)  # --muted, the "then" bar
REAL = (0x1C, 0x6B, 0x54)  # --real, the "now" bar and the rule

UNITS = 22  # favicon.svg's box


class Canvas:
    """A flat RGB pixel buffer that knows how to write itself out as a PNG."""

    def __init__(self, size):
        self.size = size
        self.px = bytearray(bytes(PAPER) * size * size)

    def rect(self, x, y, w, h, colour):
        for row in range(y, y + h):
            start = (row * self.size + x) * 3
            self.px[start : start + w * 3] = bytes(colour) * w

    def to_png(self):
        stride = self.size * 3
        rows = (self.px[y * stride : (y + 1) * stride] for y in range(self.size))
        raw = b"".join(b"\0" + row for row in rows)

        def chunk(tag, data):
            body = tag + data
            return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

        return (
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", self.size, self.size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b"")
        )


def icon(size):
    """The mark alone. Square, since every platform applies its own mask."""

    def at(units):
        return round(units * size / UNITS)

    canvas = Canvas(size)
    canvas.rect(at(3), at(7), at(4), at(12), MUTED)
    canvas.rect(at(15), at(3), at(4), at(16), REAL)
    # Its foot level with the bars': hung below them it reads as a block under
    # the mark rather than as the ground "then" and "now" both stand on.
    canvas.rect(at(7), at(19 - 1.4), at(15) - at(7), max(1, at(1.4)), REAL)
    return canvas.to_png()


def ico(sizes):
    """An ICO container around PNG payloads, which every reader of one accepts."""
    blobs = [(size, icon(size)) for size in sizes]
    head = struct.pack("<HHH", 0, 1, len(blobs))
    offset = len(head) + 16 * len(blobs)
    entries = b""
    for size, blob in blobs:
        entries += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 24, len(blob), offset)
        offset += len(blob)
    return head + entries + b"".join(blob for _, blob in blobs)


if __name__ == "__main__":
    public = Path(__file__).resolve().parents[1] / "public"
    (public / "favicon.ico").write_bytes(ico((16, 32, 48)))
    for px in (180, 192, 512):
        (public / f"icon-{px}.png").write_bytes(icon(px))
