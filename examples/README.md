<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# Examples

Each example is a small project: a `main.xml`, a `main.js`, sometimes a driver. It runs unchanged on every kit in
[boards/](../boards/): the pins come from the kit's `board.xml`, which goes to the board beside the example's
files.

| Example | What it shows | Needs |
|---|---|---|
| [01_blink](01_blink/) | the kit's LED blinks; an RGB LED changes colour | the kit alone |
| [02_chip_temp](02_chip_temp/) | the chip's temperature in the log and to an MQTT broker | a broker (optional) |
| [03_i2c_sensor](03_i2c_sensor/) | temperature and humidity from an AHT20 sensor | an AHT20 module on I2C |
| [04_modbus_slave](04_modbus_slave/) | the board's values and LED for a Modbus TCP master (SCADA, PLC, AyMON) | the network |
| [05_fleet_rtu](05_fleet_rtu/) | the board as a remote unit (RTU) of an AyMON centre | an AyMON centre |
| [06_w5500](06_w5500/) | a wired network through a W5500 module, a Modbus slave on it | a W5500 module |
| [07_home_assistant](07_home_assistant/) | the board appears in Home Assistant by itself (MQTT discovery) | Home Assistant with its MQTT broker |
| [08_modbus_master](08_modbus_master/) | temperature and humidity from a sensor on an RS-485 line: the board is the Modbus RTU master | an RS-485 transceiver module, an XY-MD02 sensor |

## Sending an example

With the **studio** on the installer page, or from a computer:

```
python tools/mini_fs.py --port COM5 put examples/01_blink/main.xml
python tools/mini_fs.py --port COM5 put examples/01_blink/main.js
python tools/mini_fs.py --port COM5 put boards/<your kit>/board.xml
python tools/mini_fs.py --port COM5 cmd start
```

Each example's README lists its files. A file sent again replaces the board's copy; `start` opens the project
again. An example that uses the network needs the board on it first: Wi-Fi saved on the board
([First steps](../docs/02_first_steps.md#wi-fi)), or a W5500 ([06_w5500](06_w5500/)). An example holds no Wi-Fi
password.

## The kit's lines

The examples open the kit's parts by the ids of its board map:

| Id | Used by | |
|---|---|---|
| `RGB` or `LED` | 01, 04, 05, 07 | the kit's LED: an RGB LED (WS2812) driven with `LED.rgb`, or a plain LED, whose `init` is its off level |
| `KEY` | 04, 05 | the BOOT button, 0 while pressed |
| `BUS0` | 03 | the I2C bus for the sensor |
| `ETH` | 06 | the W5500 module |
| `RS485` | 08 | the serial line to an RS-485 transceiver module |

The examples that light the LED find out which kind the kit has from `BOARD.info()`, so one `main.js` drives both
kinds.

**Status:** the examples were run on a PC simulator of the board with every kit's map. Not run on any of these
kits yet; AyMONmini 4.4.6.
