<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# Any ESP32-S3 kit

A starting map for an ESP32-S3 kit that has no folder of its own here.

**Status:** Not run on this kit yet; the same chip was tested on another board, AyMONmini 4.4.6.

| | |
|---|---|
| Image | By the kit's flash and PSRAM: 4 MB flash `esp32s3-4mb`; 8 MB flash and no or quad PSRAM `esp32s3-8mb`; 8 MB flash and octal PSRAM `esp32s3-8mb-opi`; 16 MB flash and octal PSRAM `esp32s3-16mb-opi`. A module or chip marked R8 has octal PSRAM, R2 quad. |
| Console | The kit's USB port: a USB-to-UART chip (UART0, GPIO43 / 44) or the chip's own USB (USB-Serial-JTAG, GPIO19 / 20). Kits with two ports answer on both. |
| LED | **An example:** a plain LED on GPIO2, lit when high. Look up your kit's LED. A WS2812 RGB LED: replace the line with `<gpio id="RGB" pin=".."/>`. A LED lit when its pin is low: `init="1"`. |
| Button | BOOT = GPIO0 on almost every kit, low while pressed. Line `KEY`. |
| I2C | Line `BUS0`: SDA GPIO8, SCL GPIO9 (Espressif's default pins). Any two free pins work. |
| RS-485 | Line `RS485`: TX GPIO17, RX GPIO18, DE GPIO16, to a 3.3 V transceiver module; any free pins work. See [08_modbus_master](../../examples/08_modbus_master/). |
| W5500 | A commented line `ETH`: SCLK GPIO12, MOSI GPIO11, MISO GPIO13, CS GPIO10. See [w5500-module](../w5500-module/). |

## Making it your kit's map

1. Copy [board.xml](board.xml) and change the LED line to your kit's LED (its maker's pinout names it).
2. Keep `KEY` on GPIO0 unless your kit's button is elsewhere.
3. Move `BUS0` if GPIO8 / 9 are used on your kit.
4. Check that no line is on a pin from the list below.

A line id stays the same (`RGB` or `LED`, `KEY`, `BUS0`, `RS485`, `ETH`): the [examples](../../examples/) open the lines
by these ids, so they run on your map unchanged.

## Pins to leave alone

| Pins | Why |
|---|---|
| GPIO19, GPIO20 | The chip's own USB. A release image runs its console there: `GPIO.open` and `LED.rgb` refuse them. |
| GPIO43, GPIO44 | UART0, the console on a USB-to-UART port. |
| GPIO0, 3, 45, 46 | Strapping pins, read while the chip starts. |
| GPIO26 .. 32 | The module's flash and PSRAM. |
| GPIO33 .. 37 | Used by octal flash or octal PSRAM (R8 modules: 35 .. 37). |

## Sources

- ESP32-S3 Series Datasheet (Espressif): strapping pins, flash and PSRAM pins, USB and UART0 pins.
- Arduino-ESP32 `variants/esp32s3/pins_arduino.h`: the default I2C and SPI pins.
