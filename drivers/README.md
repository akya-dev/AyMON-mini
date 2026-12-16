# Drivers

Script drivers for I2C chips. Each file is a module a project loads by name; it
runs on an AyMONmini board and, unchanged, on AyMON (for example on a
Raspberry Pi). MIT licence, see each file's header.

| File | Chip | Address | Module name in the examples |
|---|---|---|---|
| `aht20.js` | AHT20: temperature, humidity | 0x38 (fixed) | `aht` |
| `bme280.js` | BME280: temperature, pressure, humidity | 0x76 (SDO low), 0x77 (SDO high) | `bme` |
| `sht3x.js` | SHT30 / SHT31 / SHT35: temperature, humidity | 0x44 (ADDR low), 0x45 (ADDR high) | `sht` |
| `bh1750.js` | BH1750: light in lux | 0x23 (ADDR low), 0x5C (ADDR high) | `bh` |
| `ssd1306.js` | SSD1306: 128x64 or 128x32 OLED | 0x3C (D/C low), 0x3D (D/C high) | `oled` |

## Using a driver on the board

1. Put the file into the board's file system, by habit under `/fs/lib/`
   (the studio, or `mini_fs.py put drivers/bme280.js /fs/lib/bme280.js`).
2. Name it in `main.xml`, under `<config>`, after `main`. The `id` is the
   module's name in script:

   ```xml
   <script id="main" xdb_fnc="[SCR.prs]" src="%DB%/main.js" language="JScript"></script>
   <script id="bme" xdb_fnc="[SCR.prs]" src="%DB%/lib/bme280.js" language="JScript"></script>
   ```

3. Open the bus and call the driver from `main.js`:

   ```js
   var b = null;
   var v = {};                               // the driver's object: settings and results

   function init(evt)  { BOARD.load(); b = I2C.open("BUS0"); }   // the <i2c id="BUS0"> line of board.xml
   function start(evt) { if (!bme.begin(b, 0x76, v)) { evt.Log(3, b.err); b.err = ""; } }
   function read(evt)
   {
   	if (!bme.read(b, 0x76, v)) { evt.Log(3, b.err); b.err = ""; return; }
   	evt.Log(6, "t " + v.t + " p " + v.p + " h " + v.h);
   }
   ```

   Without a `board.xml`, open the pins directly:
   `I2C.open({sda: <pin>, scl: <pin>, hz: 400000})`.

On AyMON the bus is `I2C.open("/dev/i2c-1")` (a Raspberry Pi) and the same
calls follow. On AyMON a driver can also feed points from a raw protocol's
poll hook, with the hook's `exc` as the bus (the two `<tio>` classes go under
`<config>`, the rest under `<data>`):

```xml
<tio id="cls_S" xdb_fnc="[XDB.evt]" sta="0x0302" sta_typ="0x1142" evt="0" pro="" pro_typ="0xD418" pro_fnc="[PRO.inp]"
     evt_per="1" evt_typ="0x5204" evt_fnc="[PRO.pol]" evt_cfg="0x0002" sta_fnc="[EVT.sta,PRO.sta]"/>
<tio id="cls_F" sta="0x0302" sta_typ="0x1142" pro="0" pro_typ="0x1308"/>

<con id="CN_I2C" xdb_fnc="[CON.i2c,PRO.raw]" con_host="/dev/i2c-1"
     con_mod="CLIENT" pro_role="MASTER" con_ses="0" con_rct="1" con_tmo="1" pro_tmo="0.5" pro_try="1"
     sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
<dev id="BME" pro_con="CN_I2C" pro_adr="0x76" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<bi id="B_BME" xdb_cls="cls_S" pro_onpol="main.bme_pol(evt, exc);">
		<io id="T" xdb_cls="cls_F" pro_adr="0"/>
		<io id="P" xdb_cls="cls_F" pro_adr="1"/>
		<io id="H" xdb_cls="cls_F" pro_adr="2"/>
	</bi>
</dev>
```

```js
var v = {};
var ok = 0;
function bme_pol(evt, exc)
{
	if (!ok) ok = bme.begin(exc, exc.unit, v);
	if (ok && bme.read(exc, exc.unit, v)) exc.result([v.t, v.p, v.h]);
}
```

## The functions

Every function takes the bus first and the chip's address second, answers 1
when it worked and 0 when not, and leaves the reason in `b.err`. `v` (`d` for
the display) is an object the caller keeps; the driver writes into it and
makes nothing new per call.

| Driver | Functions |
|---|---|
| AHT20 | `aht.begin(b, a, v)`: sends the calibration when the chip asks for it. `aht.read(b, a, v[, ms])`: one measurement, waits up to `ms` (150) -> `v.t` (C), `v.h` (%RH); CRC checked |
| BME280 | `bme.begin(b, a, v[, {os}])`: chip id 0x60 (a BMP280 is refused by name), reset, the trimming parameters; `os` = 1, 2, 4, 8, 16. `bme.read(b, a, v[, ms])`: one forced measurement -> `v.t` (C), `v.p` (Pa), `v.h` (%RH), Bosch's integer compensation |
| SHT3x | `sht.begin(b, a, v[, {rep}])`: reset, the status word (`v.status`); `rep` = `"high"`, `"medium"`, `"low"`. `sht.read(b, a, v)`: one measurement -> `v.t` (C), `v.h` (%RH); both CRCs checked |
| BH1750 | `bh.begin(b, a, v[, {mode, mt, once}])`: `mode` = `"h"` (1 lx), `"h2"` (0.5 lx), `"l"` (4 lx); `mt` = 31..254 (69); `once: 1` = a measurement at every read, else continuous. `bh.read(b, a, v)` -> `v.lux` |
| SSD1306 | `oled.begin(b, a, d[, {h}])`: `h` = 64 or 32, the init sequence and a cleared screen. `oled.clear(d)`, `oled.pixel(d, x, y[, on])`, `oled.text(d, x, y, s)` (5x7 font, 6 pixels a character, answers the next x; characters outside 32..126 show as `?`) draw into `d`; `oled.flush(b, a, d)` sends the frame |

The reasons a driver writes itself name the chip and its address, for example
`AHT20 0x38: CRC 0xDF, computed 0x20`, `AHT20 0x38: still busy after 150 ms`,
`SHT3x 0x44: humidity CRC ..`, `BME280 0x76: chip id 0x58 is a BMP280 (no humidity)`.
A chip that does not answer gives the bus's own reason, `no answer from 0x76`.
As long as `b.err` is set, every call on that bus answers `null`: clear it with
`b.err = ""` before the next try.

## Wiring

- SDA to SDA, SCL to SCL, GND to GND, and the chip's supply. The ESP32's pins
  take 3.3 V only: power the module from 3.3 V, or use a module whose
  regulator and pull-ups give 3.3 V on SDA and SCL.
- SDA and SCL need pull-up resistors, 4.7 to 10 kOhm to 3.3 V. Most sensor
  modules carry them; with several modules on one bus, the pull-ups add up
  in parallel (keep the total above about 1 kOhm).
- 100 kHz works for all five; 400 kHz is better for the display (a full frame
  is 1 KB on the wire).
- `I2C.open(..).scan()` on the console lists the addresses that answer.

## Memory and time

Measured in AyMONmini's PC simulator, 32-bit build, after `begin` and one `read` (the
compiled driver and its objects): AHT20 7.1 KB, BME280 14.5 KB, SHT3x 7.1 KB,
BH1750 5.8 KB, SSD1306 14.8 KB (its frame alone is 2 KB). A read waits for
the chip's conversion: AHT20 about 80 ms, BME280 about 10 ms at `os: 1`
(longer with more oversampling), SHT3x 16 / 7 / 5 ms by `rep`, BH1750 none in
continuous mode (one measurement time with `once: 1`).

## Status

Each header carries two lines:

```
// Status:  tested-on-model
// Tested:  2026-12-15, AyMONmini 4.4.6 (build 905), chip model in AyMONmini's PC simulator
```

`tested-on-chip` = run against the real chip on the kit named;
`tested-on-model` = run against a software model of the chip written from its
datasheet, not against the chip; `untested` = written, not run. All five are
`tested-on-model` until they have run on real chips: try one on a bench
before you rely on it. [COMMUNITY.md](COMMUNITY.md) says more about the status
lines and how to share a driver of your own.
