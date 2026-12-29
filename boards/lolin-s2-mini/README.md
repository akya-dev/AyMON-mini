<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# LOLIN S2 Mini

Wemos' small ESP32-S2 board: one USB-C port on the chip's own USB, one LED, two buttons.

**Status:** Not run on this kit yet; the same chip was tested on another board, AyMONmini 4.4.6.

| | |
|---|---|
| Image | `esp32s2-4mb`. The maker's page names an ESP32-S2FH4 (4 MB flash, no PSRAM); boards with an ESP32-S2FN4R2 (2 MB PSRAM) take the same image. |
| Console | The USB-C port only: the chip's own USB (USB-OTG CDC). It is a new port after every reset. The port restarts the chip when RTS falls: `tools/mini_fs.py` opens it with RTS and DTR off and leaves them so; a terminal or a browser page that raises them at open restarts the board when it closes the port. ESP-IDF's own start lines come on this port only. |
| LED | A plain LED on GPIO15, lit when the pin is high. Line `LED` in `board.xml`. |
| Button | The button marked 0 = GPIO0, low while pressed. Line `KEY`. The other button is RST. |
| I2C | Line `BUS0`: SDA GPIO33, SCL GPIO35 (where the kit's Arduino support puts them). |
| RS-485 | Line `RS485`: TX GPIO17, RX GPIO18, DE GPIO16, to a 3.3 V transceiver module. See [08_modbus_master](../../examples/08_modbus_master/). |
| W5500 | A commented line `ETH` in `board.xml`: SCLK GPIO7, MOSI GPIO11, MISO GPIO9, CS GPIO12. See [w5500-module](../w5500-module/). |

## Installing

The S2 has no USB-to-UART chip: the installer needs the chip in its download mode. Hold the button marked 0,
press and release RST, release 0, then press Install. After the install press RST once and connect again: the
board's USB port is a new one when the image starts.

## The map

[board.xml](board.xml) names the lines the [examples](../../examples/) use. Put it on the board with the
project's files:

```
python tools/mini_fs.py --port COM5 put boards/lolin-s2-mini/board.xml
```

## Pins to leave alone

| Pins | Why |
|---|---|
| GPIO19, GPIO20 | The chip's own USB, the board's only port. A release image runs its console there: `GPIO.open` and `LED.rgb` refuse them. |
| GPIO0, 45, 46 | Strapping pins, read while the chip starts. GPIO0 is the button marked 0. |
| GPIO26 .. 32 | The flash (and PSRAM). |
| GPIO22 .. 25 | Do not exist on the ESP32-S2. |

## Sources

- LOLIN S2 Mini (Wemos): <https://www.wemos.cc/en/latest/s2/s2_mini.html>
- Arduino-ESP32 `variants/lolin_s2_mini/pins_arduino.h`: LED_BUILTIN 15, SDA 33, SCL 35, SPI 7 / 9 / 11 / 12.
- CircuitPython `ports/espressif/boards/lolin_s2_mini/pins.c`: BUTTON GPIO0, LED GPIO15.
- ESP32-S2 Series Datasheet (Espressif): strapping pins, flash pins, USB pins.
