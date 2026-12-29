<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# Kits

A folder per kit: the image to install, the console port, the LED and button, and a **board map**
(`board.xml`) that names the kit's pins. The [examples](../examples/) open the pins by the map's names, so the same
`main.js` runs on every kit; only `board.xml` changes.

| Kit | Image | LED | Console |
|---|---|---|---|
| [ESP32-S3-DevKitC-1](esp32-s3-devkitc-1/) N8R2 / N16R8 | `esp32s3-8mb` / `esp32s3-16mb-opi` | WS2812 on GPIO48 (v1.0) or GPIO38 (v1.1) | UART port and USB port |
| [LOLIN S2 Mini](lolin-s2-mini/) | `esp32s2-4mb` | GPIO15 | USB only (the chip's own) |
| [Seeed Studio XIAO ESP32S3](xiao-esp32s3/) | `esp32s3-8mb-opi` | GPIO21 (lit when low) | USB only (the chip's own) |
| [Any ESP32-S3 kit](generic-esp32s3/) | by flash and PSRAM | the kit's own: edit the map | its USB port |
| [W5500 module](w5500-module/) on any of them | the kit's own | | |

**Status:** none of these kits has been run yet. The same chips were tested on other boards, AyMONmini 4.4.6.
A kit's page changes when a run on that kit says so.

## The board map

`board.xml` is a list of lines, each with an id the project opens it by:

```xml
<board id="XIAO_ESP32S3">
	<gpio id="LED" pin="21" dir="out" init="1"/>
	<gpio id="KEY" pin="0" dir="in" pull="up"/>
	<i2c id="BUS0" sda="5" scl="6" hz="100000"/>
</board>
```

Put it beside the project's files as `/board.xml`; `BOARD.load()` in `init` reads it, then `GPIO.open("KEY")`,
`I2C.open("BUS0")`, `NET.eth("ETH")` open a line by its id with the map's settings. A `<con>` in `main.xml` does
the same with `con_host="BUS0"` or `con_port="RS485"`. The format, every kind of line and its settings:
[docs/05_project.md](../docs/05_project.md).

The examples use these ids:

| Id | Line |
|---|---|
| `RGB` | a WS2812 RGB LED (`<gpio id="RGB" pin=".."/>`), driven with `LED.rgb("RGB", r, g, b)` |
| `LED` | a plain LED (`<gpio id="LED" pin=".." dir="out" init=".."/>`); `init` is its **off** level: 0 for an LED lit by a high pin, 1 for one lit by a low pin |
| `KEY` | the BOOT button, `dir="in" pull="up"`: reads 0 while pressed |
| `BUS0` | an I2C bus for a sensor |
| `ETH` | a W5500 module (commented in each map until one is wired) |
| `RS485` | a serial line to an RS-485 transceiver module, for the board as a Modbus RTU master or slave |

A map has `RGB` or `LED`, not both. A kit not listed: start from [generic-esp32s3](generic-esp32s3/) and keep
the ids.

## Pins every map leaves out

- **GPIO19 and GPIO20**, the chip's own USB on the S2 and S3. A release image runs its console there:
  `GPIO.open` and `LED.rgb` refuse them.
- The **strapping pins** (S3: 0, 3, 45, 46; S2: 0, 45, 46), read while the chip starts. GPIO0 is the BOOT button.
- The **flash and PSRAM pins** (26 .. 32, and 33 .. 37 with octal PSRAM).
- **UART0** (GPIO43 / 44) where it is the kit's console.
