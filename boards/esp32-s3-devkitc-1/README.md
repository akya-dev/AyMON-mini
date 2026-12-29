<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# ESP32-S3-DevKitC-1

Espressif's ESP32-S3 kit with two USB ports and a WS2812 RGB LED.

**Status:** Not run on this kit yet; the same chip was tested on another board, AyMONmini 4.4.6.

| | |
|---|---|
| Image | N8R2 (8 MB flash, 2 MB quad PSRAM): `esp32s3-8mb`. N16R8 (16 MB flash, 8 MB octal PSRAM): `esp32s3-16mb-opi`. The module's label names it (ESP32-S3-WROOM-1-**N8R2** / **N16R8**). |
| Console | Either USB port. **UART**: the USB-to-UART chip on the chip's UART0 (GPIO43 / 44). **USB**: the chip's own USB (USB-Serial-JTAG, GPIO19 / 20). The shell answers on both at once. The USB port is a new port after every reset; the UART port stays. |
| LED | A WS2812 RGB LED: GPIO48 on board v1.0, GPIO38 on v1.1. Line `RGB` in `board.xml`; `LED.rgb("RGB", r, g, b)`. |
| Button | BOOT = GPIO0, low while pressed. Line `KEY`. RST restarts the chip. |
| I2C | Line `BUS0`: SDA GPIO8, SCL GPIO9 (header J1 pins 12 and 15). |
| RS-485 | Line `RS485`: TX GPIO17, RX GPIO18, DE GPIO16 (header J1 pins 10, 11 and 9), to a 3.3 V transceiver module. See [08_modbus_master](../../examples/08_modbus_master/). |
| W5500 | A commented line `ETH` in `board.xml`: SCLK GPIO12, MOSI GPIO11, MISO GPIO13, CS GPIO10. See [w5500-module](../w5500-module/). |

## The map

[board.xml](board.xml) names the lines the [examples](../../examples/) use. Put it on the board with the
project's files:

```
python tools/mini_fs.py --port COM5 put boards/esp32-s3-devkitc-1/board.xml
```

**Board revision.** The LED is on GPIO48 on a v1.0 board and on GPIO38 on a v1.1 board. The map says 48. If
[01_blink](../../examples/01_blink/) does not light it, change `pin="48"` to `pin="38"` in `board.xml`.

## Pins to leave alone

| Pins | Why |
|---|---|
| GPIO19, GPIO20 | The chip's own USB, the port marked USB. A release image runs its console there: `GPIO.open` and `LED.rgb` refuse them. |
| GPIO43, GPIO44 | UART0, the port marked UART. The shell answers there. |
| GPIO0, 3, 45, 46 | Strapping pins, read while the chip starts. GPIO0 is the BOOT button. Do not pull 3, 45 or 46 at start. |
| GPIO26 .. 32 | The module's flash and PSRAM; not on the headers. |
| GPIO35, 36, 37 | On an N16R8 the octal PSRAM uses them. On an N8R2 they are free. |

## Sources

- ESP32-S3-DevKitC-1 user guides, v1.0 and v1.1 (Espressif):
  <https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/>
- ESP32-S3 Series Datasheet (Espressif): strapping pins, flash and PSRAM pins.
- Arduino-ESP32 `variants/esp32s3/pins_arduino.h`: the default I2C and SPI pins.
