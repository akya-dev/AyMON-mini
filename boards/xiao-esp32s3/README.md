<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# Seeed Studio XIAO ESP32S3

Seeed's thumb-sized ESP32-S3 board: one USB-C port on the chip's own USB, one LED, a BOOT and a RESET button.
The XIAO ESP32S3 Sense (with the camera board) is the same board; AyMONmini does not drive its camera.

**Status:** Not run on this kit yet; the same chip was tested on another board, AyMONmini 4.4.6.

| | |
|---|---|
| Image | `esp32s3-8mb-opi` (an ESP32-S3R8: 8 MB flash, 8 MB octal PSRAM). |
| Console | The USB-C port: the chip's own USB (USB-Serial-JTAG). It is a new port after every reset. The shell also answers on UART0 = D6 (TX, GPIO43) / D7 (RX, GPIO44) through a USB-to-UART adapter. |
| LED | A plain LED on GPIO21, lit when the pin is **low**. Line `LED` in `board.xml` with `init="1"` (its off level). |
| Button | B (BOOT) = GPIO0, low while pressed. Line `KEY`. R is RESET. |
| I2C | Line `BUS0`: D4 = GPIO5 SDA, D5 = GPIO6 SCL. |
| RS-485 | Line `RS485`: TX D0 = GPIO1, RX D1 = GPIO2, to a 3.3 V transceiver module that switches by itself (no DE pin). See [08_modbus_master](../../examples/08_modbus_master/). |
| W5500 | A commented line `ETH` in `board.xml`: D8 = GPIO7 SCLK, D10 = GPIO9 MOSI, D9 = GPIO8 MISO, D3 = GPIO4 CS. See [w5500-module](../w5500-module/). |

## Installing

If the install does not start: hold B, press and release R, release B, then press Install again.

## The map

[board.xml](board.xml) names the lines the [examples](../../examples/) use. Put it on the board with the
project's files:

```
python tools/mini_fs.py --port COM5 put boards/xiao-esp32s3/board.xml
```

## Pins to leave alone

| Pins | Why |
|---|---|
| GPIO19, GPIO20 | The chip's own USB, the USB-C port; not on the pads. A release image runs its console there: `GPIO.open` and `LED.rgb` refuse them. |
| GPIO43, GPIO44 | D6 and D7: UART0, where the shell answers too. The kit's own SPI chip select (D7) is one of them, so the W5500 line uses D3. |
| GPIO0, 3, 45, 46 | Strapping pins, read while the chip starts. GPIO0 is B; GPIO3 is D2: do not pull it at start. |
| GPIO33 .. 37 | The octal PSRAM; not on the pads. |

## Sources

- Seeed Studio wiki, Getting Started with XIAO ESP32S3 (Sense):
  <https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/>
- Arduino-ESP32 `variants/XIAO_ESP32S3/pins_arduino.h`: LED_BUILTIN 21, SDA 5, SCL 6, SPI 7 / 8 / 9.
- ESP32-S3 Series Datasheet (Espressif): strapping pins, an ESP32-S3R8's octal PSRAM.
