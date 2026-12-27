# PRG format, as mj reads it

The binary formats mj reads from a Connect IQ `.prg`: the section list, the data, code and symbol sections, constant containers, app settings and resources. Every fact here can be checked against a hex dump of a PRG built from `fixtures/` (`xxd fixtures/basic/bin/Basic.prg | head`). Integers are big-endian unless a section says otherwise.

## Sections

A PRG is a run of sections: `u32 tag`, `u32 length`, then `length` bytes of payload. Reading stops at the end of the file, when fewer than 8 bytes remain, or at a section whose tag and length are both 0. A section longer than the bytes left is an error: `truncated PRG: section 0x<tag in hex> at byte <offset of its tag> is <length> bytes long, but only <bytes left after the length field> are left`. mj records every section it passes as `{ sentinel: tag, offset: offset of the tag in the file, length }`, in file order.

| Tag | Section | What mj does with it |
| --- | --- | --- |
| `0xd000d000` | header | read |
| `0xd000d00d` | header, version 2 | read, same as the header |
| `0x6060c0de` | entry points | read |
| `0x6000db01` | permissions | read |
| `0xda7ababe` | data | kept whole, then parsed |
| `0xc0debabe` | code | kept whole |
| `0xc0de10ad` | extended code | read |
| `0xc1a557b1` | link table | read |
| `0xc0de7ab1` | pc to line number | read after every section |
| `0xf00d600d` | resources | kept whole |
| `0xdefeca7e` | background resources | recorded only |
| `0xd00dface` | glance resources | recorded only |
| `0x0ece7105` | exceptions | read |
| `0xeece7105` | extended exceptions | read |
| `0x5e771465` | settings (property defaults) | read by `propertyDefaults` |
| `0x5717b015` | symbols | read |
| `0xbaada555` | string resource symbols | recorded only |
| `0xe1c0de12` | developer signature | read by `signerOf` |
| `0x00005161` | app store signature | recorded only |
| `0xd0000d1e` | debug strings | read for the line table; its absence marks a release build |
| `0xface00ff` | watch face config (`<watchface-config>` resources) | protobuf: styles, complication slots and their types, accent and complication colours, each with a default index (`src/prg/watchface-config.ts`) |

### Header

`u8 version`, then three `u8`s: the API version. If at least 8 bytes remain: `u32` background data offset, `u32` background code offset. If at least 1 byte remains: one `u8` mj skips. If at least 16 bytes remain: two `u32`s mj skips, then `u32` glance data offset, `u32` glance code offset. Absent values are 0.

### Entry points

`u16 count`, then per entry point: 16 bytes of UUID (mj keeps it as 32 lowercase hex digits), `u32` module symbol, `u32` class symbol, `u32` label symbol, `u32` icon reference, `u32` app type (mj keeps the low 8 bits).

### Permissions

`u16 count`, then that many `u32` symbol ids, stopping early if fewer than 4 bytes remain. A permission is stored as its module's symbol, `Toybox_<Module>`. The module is the manifest id except `AudioInput`, which is stored as `AudioCapture`.

### Link table

`u16 count`, then per entry `u32` module symbol, `u32` class symbol.

### Exceptions and extended exceptions

`u16 count`, then per entry three 24-bit unsigned integers: try begin, try end, handler. In the extended section the three are offsets into the extended code pages (see below).

### Extended code

`u32` page size, `u32` page count, one `u32` per page (mj ignores them; `fixtures/extcode` has 0 for its full first page and `0x91b` for its second, so they may count bytes left free), `u32 n`, `n` bytes of padding, then the pages: every remaining byte. mj appends the pages to the code section, so one `code` array holds both. `extCodeBase` is the code section's length before the append, or `null` without extended code. Extended exception entries are shifted by `extCodeBase` (all three fields) and added to the exception list.

### Address spaces

A 32-bit reference carries its space in the top 4 bits: `0x0` data, `0x1` code, `0x2` API data, `0x3` API code, `0x4` native (an index into the link table), `0x5` extended code, `0x8` symbol. The low 24 bits are the offset. A code reference becomes a pc in mj's joined `code` array: extended-code references are `extCodeBase + offset` when there is extended code, everything else is the offset.

### Symbols

`u16 count`, then per symbol `u32 id`, `u32 offset`. The rest of the section is string entries, and a symbol's offset counts from the start of the section payload to its entry. A string entry is `u8 marker` (1), `u16 length`, then UTF-8 bytes ending in a NUL. mj reads up to the NUL rather than trusting the length, and resumes after it. mj maps id to name, and name to the first id seen with it.

### Debug strings and the line table

The debug section is a run of string entries (as in the symbols section) from offset 0, ending at an entry whose marker isn't 1 or when 3 or fewer bytes remain. Each is keyed by its offset in the section.

The pc to line number section is `u16 count`, then per entry `u32 pc reference`, `u32 file`, `u32 function`, `u32 line`, stopping early if fewer than 16 bytes remain. File and function are offsets of debug strings; an unknown offset shows as `?<offset>`. The pc reference is a code-space reference (see Address spaces). mj sorts the entries by pc, keeping file order among entries at the same pc. The line for a pc is the last entry whose pc is at or before it. Several entries can share a pc (a statement spread over lines, or a function's first line and its first statement); `<app>.prg.debug.xml` keeps one per pc, in every case seen the one with the highest line, which isn't always the last in file order.

### Developer signature

512 bytes of RSA-4096 signature, then the signer's 512-byte modulus. A section shorter than 1024 bytes means no signer.

## Data section

A run of entries, each keyed by its offset from the start of the data section:

- A `u32` of `0xc1a55def` starts a class definition in the fixed form, and `0xc2a55def` one in the variable form.
- Otherwise the first byte is a marker. `1` is a string: `u16 length`, then UTF-8 ending in a NUL (read as in the symbols section). `3` is a constant container: `u32 length`, that many bytes (the container, below), then one terminator byte.
- Any other marker is an error: `unsupported data entry at <offset> (marker <marker>)`.

Strings keep a leading byte-order mark: decode UTF-8 without stripping it, everywhere in this document.

### Class definitions

Fixed form, after the tag: `u32` superclass reference (0 for none), `u32` statics symbol, `u32` parent module symbol, `u32` module symbol (non-zero when the definition is a module), `u16` app types (keep the low 15 bits), `u8` field count. Each field is `u32 key`, `u32 value`.

Variable form, after the tag: `u8` presence bits, then the superclass reference if bit 0 is set, the statics symbol if bit 1, the parent module symbol if bit 2, the module symbol if bit 3 (each absent one is 0), then `u16` app types (low 15 bits), `u16` field count. Each field is `u32 key`, `u8 type`, `u32 value`.

A field key holds the field's symbol in its top 24 bits and its flags in bits 4–7. In the fixed form the type is the key's low 4 bits. Flag 4 marks a static field, flag 2 a hidden one (a hidden method has flags 3). The value is a raw 32-bit payload whose meaning depends on the type. A Long is unsigned, and a Double's value is always 0: the initialiser sets a Double, and a Long that doesn't fit. An unknown type stops the app with `System Error`, message `field type <type>, value <value>`.

### Value types

| Code | Type | Code | Type |
| --- | --- | --- | --- |
| 0 | null | 8 | symbol |
| 1 | 32-bit integer | 9 | boolean |
| 2 | 32-bit float | 10 | module |
| 3 | string | 11 | dictionary |
| 4 | object | 14 | 64-bit integer (Long) |
| 5 | array | 15 | 64-bit float (Double) |
| 6 | method | 19 | Char |
| 7 | class | 20 | ByteArray |

## Constant containers

An array, dictionary or ByteArray constant, in a data entry or a JSON resource:

1. An optional string table: `u32 0xabcdabcd`, `u32 length`, then `length` bytes of strings. Each string is `u16 length` (counting a trailing NUL), then its bytes; drop trailing NULs. A string is keyed by its offset from the start of the table's bytes.
2. A `u32` tag (`0xda7ada7a`), then a `u32` payload length mj ignores.
3. The root: `u8 type` (5, 11 or 20), `u32 count`.
4. The contents, breadth first. The root's contents come first. Each array element and each dictionary key and value is a tagged value: `u8 type`, then its payload. An array, dictionary or ByteArray inside is only its `u8 type` and `u32 count` at that point. Its contents follow after the current container's, in the order the nested containers were met. Array contents are `count` values, dictionary contents `count` key-value pairs, ByteArray contents `count` raw bytes.

Tagged value payloads: null none; 32-bit integer `i32`; float `f32`; string a `u32` offset into the string table (an unknown offset gives `""`); boolean one byte, true when it is 1; Long `i64`; Double `f64`; Char a `u32` code point; symbol a `u32` symbol id.

An unknown value type stops the app with `System Error`, message `container value type <type>`; an unknown container type with `container type <type>`. The VM shares one parse per container. Every use gets its own copy, since the program may change it.

## Settings section

App property defaults. mj finds the section by tag; if the recorded offset holds the tag itself, the payload starts 8 bytes later. The payload is a string table and a value, as in a constant container (`0xabcdabcd` table, then `0xda7ada7a` and a `u32` mj skips), but a string at offset `o` decodes its `length − 1` bytes, and the value is depth first: an array's elements, a dictionary's key-value pairs and a ByteArray's bytes follow their `u32` count directly. The root is a dictionary from property name to default. A missing tag gives no defaults, and so does an error while reading: an unknown encoding must not crash the app.

## Resources section

Offsets in this section count from the start of its payload. It starts with a table: `u16 count`, then per entry `u32 symbol`, `u32 offset`. Each top-level entry names a kind of resource by symbol (`Drawables`, `Strings`, `Fonts`, `JsonData`, …) and points at a second table of the same shape, which lists that kind's resources by symbol and offset. `Strings` has one more level: its second table lists languages by symbol, each pointing at a table of strings. A language's symbol name is in angle brackets: `<valyrian>` for the `resources/` folder, listed first, and `<deu>` for `resources-deu/`. mj uses `eng` or `<eng>`, else the first language. A kind whose symbol has no name is keyed by its symbol id as a decimal string. An app with barrels has one more kind, `Barrels`: its table lists barrels by symbol, each pointing at a table of kinds like the first one (`fixtures/barrel`).

A resource starts with a `u8` type: 0 bitmap, 1 string, 2 font, 3 JSON, 4 animation, 6 audio.

- **String:** `u16 length`, then that many bytes of UTF-8, then a NUL the length doesn't count. mj also drops a trailing NUL inside the length.
- **JSON:** `u32 length`, then a constant container of that length.
- **Audio:** `u32 0xc001bea7`, `u8 format` (0 WAV, 1 Ogg Opus), `u32 length`, then the original file. Without that tag: `u32 length`, then the file.
- **Bitmap:** one of the forms below, told apart by the `u32` after the type byte.

### Native bitmaps

Tag `0x0c11f95e` or `0x0c11ee5e`. Offsets from the tag: `+4 u32` size (the bitmap ends `size` bytes after offset 8), `+8 u16` width, `+10 u16` height, `+12 u16` mj doesn't read (`0xffff` in every PRG seen), `+14 u16` flags, `+16 u16` bytes per row, `+18 u8` bits per pixel (1, 2, 4, 8, 16 or 24), `+19 u16` palette size, `+21` the palette (`u32` colours), then the rows, then an alpha plane (one byte per pixel) when flag `0x1` is set.

- Flag `0x40`: the pixels are an encoded image (PNG, JPEG or YUV) after the 21-byte header. A PNG is found by its signature (`89 50 4e 47`) within the first 256 bytes. Any other encoding draws as a grey (`0xff808080`) placeholder of the bitmap's size, with the warning `JPG/YUV-packed bitmaps are drawn as grey placeholders`.
- Flag `0x08`: compressed; a grey placeholder with the warning `compressed bitmaps are drawn as grey placeholders`.
- A PNG that won't decode: the warning `PNG bitmap decode failed: <message>`, then a grey placeholder.

Pixels below 8 bits share a byte, the first pixel in the lowest bits. 16-bit pixels are little-endian `u16`s, and 24-bit pixels three bytes, little-endian. A pixel's colour:

- Flag `0x2000` with no palette puts alpha in the pixel. At 16 bits it's ARGB1555: transparent unless bit 15 is set, with 5-bit channels widened as `(c << 3) | (c >> 2)`. At 8 bits it's ARGB2222: the top two bits are the alpha, times 85, and the colour is premultiplied by it, so each 2-bit channel is `c * 255 / alpha`, rounded and capped at 255.
- With a palette, the pixel is an index. A missing entry or `0xffffffff` is transparent. At 8 bits or fewer, on a device whose profile has 16-bit colour, entries are RGB565; on one with 8-bit colour they are ARGB2222, as above; otherwise each entry's low 24 bits are RGB.
- Otherwise 16 bits is RGB565: red and blue widen as `(c << 3) | (c >> 2)`, green as `(c << 2) | (c >> 4)`. 24 bits is RGB. 8 bits is RRGGBB in its low 6 bits, each channel times 85. Any other depth is the raw value.

An opaque pixel is `0xff000000 | rgb`; a transparent one is 0. With an alpha plane, a pixel of alpha 0 is 0. Other pixels' colours were premultiplied by the compiler (`x * a >> 7`). Restore each channel by multiplying by `128 / max(a >> 1, 1)`, round, cap at 255, and use `a` as the alpha.

### JPEG bitmaps

Tag `0x1c00001c` with the byte at `+10` equal to 3. These fields are little-endian. `+4 u16` header length (12, or 16 with an alpha mask; anything else is an error), `+6 u16` width, `+8 u16` height, `+12 u32` alpha mask length (header length 16 only). The image starts at `6 + header length` from the tag, and the `u32` just before it is the JPEG's length. The alpha mask (zlib-compressed) comes first, then the JPEG. The JPEG must start `ff d8`, be at least 2 bytes, fit in the section, and match the width and height.

The mask inflates to `ceil(width × height / 2)` bytes: 4 bits per pixel, low nibble first, inverted (opacity is `255 − nibble × 17`). The JPEG holds colours premultiplied by opacity. Restore them by dividing by `opacity / 255`, round, cap at 255. A pixel of opacity 0 stays 0. Without a mask, every pixel is opaque. A JPEG bitmap that won't decode gives the warning `JPEG bitmap at <offset> decode failed: <message>` and no bitmap.

### YUV bitmaps

`packingFormat="yuv"`: tag `0x1c00001c` with the byte at `+10` equal to 1. These fields are little-endian. `+4 u16` header length (24 in every PRG seen), `+6 u16` width, `+8 u16` height, `+11 u8` 1 without alpha and 4 with it, `+12 u32` alpha mask length (0 without alpha), `+16 u16` 12 in every PRG seen, then the lengths of the Y, U and V planes as three `u32`s at `+18`, `+22` and `+26`. The data starts at `6 + header length` from the tag: the mask, then Y, U and V, each zlib-compressed.

- Y is one byte per pixel, the luma divided by 4 and rounded (0–63).
- U and V are 4 bits per sample, one sample per 2×2 block (`ceil(width / 2) × ceil(height / 2)` samples, rows not padded), low nibble first: Cb and Cr divided by 16 and rounded.
- The mask is the JPEG bitmap's: 4 bits per pixel, low nibble first, opacity `255 − nibble × 17`. A transparent pixel's Y is 0 and its chroma 8.
- The compiler cuts the zlib streams of a small bitmap short (16×8 lost the last 3 bytes of U and V). mj inflates what is there and fills the rest with Y 0 and chroma 8, with the warning `YUV bitmap at <offset>: a plane inflates short of its size`.

mj rebuilds a pixel as Y × 4 and chroma × 16 − 128, converts with the JFIF (full-range BT.601) matrix, and divides by opacity as for a JPEG. That reconstruction fits the compiler's quantisation; how the watch rounds isn't measured. A YUV bitmap that won't decode gives the warning `YUV bitmap at <offset> decode failed: <message>` and no bitmap.

### Other tags

Treated as PNG-packed: a full 8-byte PNG signature within the first 96 bytes from the tag starts a PNG. `packingFormat="png"` comes out this way: tag `0x1c00001c` with the byte at `+10` equal to 2, the JPEG bitmap header with a mask length of 0, and the PNG at `6 + header length`. If there is none, or it won't decode (`PNG bitmap decode failed: <message>`), the warning `bitmap at <offset>: unsupported format 0x<tag in hex>` and no bitmap.

### Storage format

mj records how each decoded bitmap was stored, for memory and drawing costs: `{ bpp, palette, png, jpeg?, yuv? }`. A JPEG bitmap is `{ bpp: 0, palette: 0, png: false, jpeg: true }`, a YUV one `{ bpp: 0, palette: 0, png: false, yuv: true }`. A PNG-packed one (other tags, or flag `0x40`) is `{ bpp: 0, palette: 0, png: true }`. A native one is its bits per pixel and palette size with `png: false`.
