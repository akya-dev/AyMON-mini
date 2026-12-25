# Drivers

A sensor or a display on I2C or SPI is driven by a **driver written in
script**: a `.js` file that the project loads as a module. Nothing is compiled
and the firmware does not change; a new chip is a new file.

The drivers are in [drivers/](../drivers/), under the MIT licence. Each file's
header says how the chip is wired, which functions it has, and how far it has
been tried (its status lines, below).

| File | Chip | Module name used in its header |
|---|---|---|
| `aht20.js` | AHT20: temperature, humidity (I2C) | `aht` |
| `bme280.js` | BME280: temperature, pressure, humidity (I2C) | `bme` |
| `sht3x.js` | SHT30 / SHT31 / SHT35: temperature, humidity (I2C) | `sht` |
| `bh1750.js` | BH1750: light in lux (I2C) | `bh` |
| `ssd1306.js` | SSD1306: a 128×64 or 128×32 OLED display (I2C) | `oled` |

The list grows with the releases; the folder is the reference.

## Using one

1. Copy the driver into the board's file system, by habit into `/fs/lib/`
   (with the studio, or `mini_fs.py put drivers/aht20.js /fs/lib/aht20.js`).
2. Name it in `main.xml`, under `<config>`. The `id` is the name the module goes
   by in script:

   ```xml
   <script id="aht" xdb_fnc="[SCR.prs]" src="%DB%/lib/aht20.js" language="JScript"></script>
   ```

3. Open the bus in `init`, call the driver from your own functions:

   ```js
   var b = null;
   var v = {};

   function init(evt)  { BOARD.load(); b = I2C.open("BUS0"); }
   function start(evt) { if (aht.begin(b, 0x38, v) == 0) evt.Log(3, b.err); }
   function read(evt)
   {
   	if (aht.read(b, 0x38, v) == 0) { evt.Log(3, b.err); b.err = ""; return; }
   	evt.Log(6, "t " + v.t + " h " + v.h);
   }
   ```

[A project](05_project.md) shows the whole project around it.

## The conventions every driver keeps

- **The bus first, the chip's address second.** Every function takes the bus
  object and the address: one driver file serves two chips on one bus, or one
  chip on each of two buses.
- **The caller's object for the results.** A read writes into an object the
  caller keeps (`v.t`, `v.h` ..) and makes no new one each time: on a board,
  memory made at every read costs time.
- **1 or 0, and the reason in `b.err`.** A function answers 1 when it worked
  and 0 when not. The reason is in the bus object's `err`: the bus's own (no
  answer from the chip) or the driver's (a checksum that does not match, a chip
  that is not the one expected). Clear it with `b.err = ""` before the next
  try: as long as it is set, every call on that bus answers `null`.
- **Waiting** for a conversion uses `Time.SleepMs(ms)`, never a loop that only
  counts.
- **Whole-number division** is `Math.floor(a / b)`: `a / b` keeps the fraction
  ([The language](07_language.md)), a datasheet's integer formula does not.

## Feeding points directly

A driver can also be the source of points, with no timer and no `SetValue` of
your own: a `<con xdb_fnc="[CON.i2c,PRO.raw]">` calls it at every poll, and the
points take the values and a state that says whether the chip answers.
[A project](05_project.md#connections) has a whole example.

## The same file on AyMON

The bus objects are the same on AyMON on a Raspberry Pi (`I2C.open("/dev/i2c-1")`
and so on), so a driver tested on a board runs there unchanged, called from a
script or feeding points; its header shows both.

## The status lines

```
// Status:  tested-on-chip | tested-on-model | untested
// Tested:  2026-12-25, AyMONmini 4.4.6.953, ESP32-S3-DevKitC-1 N16R8 (+ AyMON 4.4.6, Pi 5, AyLIB_hw)
```

`tested-on-chip` means run against the real chip on the kit named;
`tested-on-model` means run against a software model of the chip made from its
datasheet; `untested` means written and not run. Until a release has been
run on real chips, the drivers here are `tested-on-model`: try one on your
bench before you rely on it, and report what you find.

## Writing your own, and sharing it

Start from the driver closest to your chip. Keep the conventions above, put
`// SPDX-License-Identifier: MIT` (or another permissive licence) and the two
status lines in the header, and keep the file in your own repository or gist.
[drivers/COMMUNITY.md](../drivers/COMMUNITY.md) explains how to share it; this
repository takes no pull requests.
