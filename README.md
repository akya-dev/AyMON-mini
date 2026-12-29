# AyMONmini

![AyMONmini on an ESP32-S3 kit: script with no compiler; GPIO, I2C, SPI, PWM, ADC, UART, RS-485 and an RGB LED from script; sensor drivers written in script; Wi-Fi or W5500 Ethernet; Modbus master and slave, MQTT, Home Assistant and AyMON; installed and used from the browser](media/aymonmini.svg)

**AyMON on a microcontroller.** AyMONmini is the runtime and the script engine
of [AyMON](https://github.com/akya-dev/AyMON) built for an ESP32-S2 or
ESP32-S3. A project is the same kind of XML document and the same script as on
AyMON: timers, chains of functions, alarms and a JavaScript-like language. The
board adds its own pins and buses, a file system for the project, a shell on its
console and a page in your browser.

It is meant for three jobs:

- **Learning and hobby work.** Read a sensor, drive a LED or a relay, show a
  value, with a few lines of script and no compiler.
- **A small node, alone or beside AyMON.** The board reads the sensors, meters and
  drives on an RS-485 line as their Modbus master, answers a master itself over the
  network or RS-485, or joins an AyMON centre as a remote unit (an RTU) over MQTT,
  with TLS if you like.
- **Trying a driver on two platforms.** A sensor driver written in script for
  the board also runs on AyMON on a Raspberry Pi.

Documentation: **[docs.aymon.ca/mini](https://docs.aymon.ca/mini/)** — the same
pages as [docs/](docs/README.md) here.

## Try it without a board

**[mini.demo.aymon.ca](https://mini.demo.aymon.ca/)** gives you a simulated
ESP32-S3 kit in the browser, with nothing to install. The runtime, the script
engine and the shell are AyMONmini's own; only the hardware is simulated.

[![The demo page: the board's shell on the left; on the right the simulated kit with its LED lit, an AHT20 sensor on its wires and sliders for temperature and humidity](media/demo.jpg)](https://mini.demo.aymon.ca/)

- **LED and button.** Press the button and the LED blinks at the next speed.
- **Temperature sensor.** Warm an AHT20 on the I2C bus and watch the LED light
  above 30 °C, or cut the sensor off and see the error in the log.
- **The shell and the program.** Type any [shell command](docs/03_shell.md) or
  line of script, change `main.js` and run it again.

The board is yours alone for ten minutes and is gone when you close the page.
It has no network, so the Wi-Fi, MQTT and Modbus examples need a real kit.

## Start in fifteen minutes

1. Open the **[installer page](https://docs.aymon.ca/mini/install/)** in
   Chrome or Edge on a computer (it uses Web Serial; nothing to install).
2. Choose your kit, connect it with a USB cable and press **Install**.
3. When the page asks, enter your Wi-Fi network's name and password. They go to
   the board only; the board keeps them and joins at every start.
4. The page opens the board's console. Type `ver`: the first line names the
   release and the image.
5. Send an example to the board from the same page, for example
   [01_blink](examples/01_blink/), and the board restarts with it.

Each step is described in [Installing](docs/01_install.md) and
[First steps](docs/02_first_steps.md). The command-line way (`esptool`) is
there too.

## Kits

The image is chosen by the chip, the flash size and the kind of PSRAM. Kits
with the same chip and flash run the same image; what differs from kit to kit
(the LED, the buttons, the I2C pins) is in the kit's board map in
[boards/](boards/).

| Kit | Image | On the kit | Console | Status |
|---|---|---|---|---|
| ESP32-S3-DevKitC-1 N8R2 | `esp32s3-8mb` | RGB LED (WS2812) on GPIO48 or GPIO38, by the board's revision | USB-to-UART port and native USB | not run on this kit yet |
| ESP32-S3-DevKitC-1 N16R8 | `esp32s3-16mb-opi` | as above | as above | not run on this kit yet |
| LOLIN (Wemos) S2 Mini | `esp32s2-4mb` | LED on GPIO15 | native USB only | not run on this kit yet |
| Seeed Studio XIAO ESP32-S3 | `esp32s3-8mb-opi` | LED on GPIO21 | native USB only | not run on this kit yet |
| Any ESP32-S3 kit with 4 MB of flash | `esp32s3-4mb` | — | — | not run on this kit yet |
| Any of the above + a W5500 Ethernet module | the kit's image | wired network | — | not run on this kit yet |

"Not run on this kit yet" means what it says: the release has not been run on
that kit. The status changes in the table and in the kit's page when it has.

## What is in a release

Each release (tag `v4.4.6.<n>`, the same number as the AyMON release it is
built with) carries, for every image:

| File | What it is |
|---|---|
| `aymonmini-<version>-<image>.bin` | the whole flash: boot loader, partition table and application, written at address 0x0. For the first installation |
| `aymonmini-<version>-<image>-app.bin` | the application alone: an update. The files on the board stay |
| `<image>.spdx` | the software bill of materials of that image |
| `SHA256SUMS`, `LICENSE`, `NOTICE` | checksums, the licence and the third-party notices |

The board's file system is not in the image. At its first start the board
formats an empty one and writes a `README.txt` into it.

## What it does and what it does not

The board runs:

- the XML project and its scripts, timers (periodic, or at a time of day) and
  [function blocks](docs/11_function_blocks.md): delays, sums, filters, a
  thermostat, a PID;
- GPIO, I2C, SPI, PWM, ADC and UART from script; pins and I2C / SPI chips as
  points in the XML too;
- a Modbus slave, TCP and RTU, and a Modbus RTU master (RS-485);
- an MQTT client, plain or with TLS: an RTU of an AyMON fleet, and publish /
  subscribe from script;
- Wi-Fi, its own access point, and a W5500 Ethernet module;
- a [page in your browser](docs/10_web_page.md) with the console, the values and
  the files, over https and behind a password. It is off until you turn it on.

It does not have: web pages of the project's own, a Modbus master over TCP, SQL,
history records, clustering or replication, and it does not update itself over the
network. Those are AyMON's or a later release's; a board and an AyMON centre work
together over Modbus or MQTT.

An ESP32-S2 without PSRAM has too little memory for TLS.

## Documentation

| | |
|---|---|
| [01 Installing](docs/01_install.md) | the browser installer, `esptool`, which image for which board |
| [02 First steps](docs/02_first_steps.md) | the console, `ver`, Wi-Fi, the first example |
| [03 The shell](docs/03_shell.md) | every command of the console |
| [04 Files](docs/04_files.md) | the file system, sending files, safe mode |
| [05 A project](docs/05_project.md) | `main.xml`, `main.js`, `init` and `start`, `board.xml` |
| [06 Drivers](docs/06_drivers.md) | sensor drivers written in script |
| [07 The language](docs/07_language.md) | where the script language differs from JavaScript |
| [08 Network and MQTT](docs/08_network_mqtt.md) | Wi-Fi, W5500, Modbus TCP and RTU slave, Modbus RTU master, fleet RTU, MQTT from script, TLS |
| [09 Troubleshooting](docs/09_troubleshooting.md) | symptoms and what to do |
| [10 The web page](docs/10_web_page.md) | the board's page: password, https, a phone and the board's access point |
| [11 Function blocks](docs/11_function_blocks.md) | delays, sums, filters, a thermostat and a PID without script |
| [Examples](examples/README.md) | eight projects that run unchanged on every kit |
| [Kits](boards/README.md) | each kit's image, console, LED and board map |

## Sharing drivers and projects

This repository takes no pull requests. To share a driver or a project, keep it
in a repository or gist of your own under MIT (or another permissive licence)
and post a link in
[Discussions → Show and tell: drivers and projects](https://github.com/akya-dev/AyMON-mini/discussions/categories/show-and-tell).
A line in [drivers/COMMUNITY.md](drivers/COMMUNITY.md) points to it. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## Questions and problems

| | |
|---|---|
| **Search** | [docs.aymon.ca/mini](https://docs.aymon.ca/mini/) |
| **Ask your AI assistant** | give it [llms-full.txt](https://docs.aymon.ca/llms-full.txt): every page of the site, AyMONmini included, in one file |
| **Ask a person** | [Discussions → Q&A](https://github.com/akya-dev/AyMON-mini/discussions/categories/q-a), read about once a week |
| **Something is broken** | [Issues](https://github.com/akya-dev/AyMON-mini/issues/new/choose) |
| **A security problem** | privately, by e-mail to security@aymon.ca |

## Licence

| What | Terms |
|---|---|
| **The board images** (the release files) | **LICENSE Part A.** Free, on any number of devices, for any purpose, **commercial use included**. You may pass the images on unmodified — as files, pre-loaded on a kit, inside a product — with `LICENSE` and `NOTICE` or a link to the release. You may not modify or patch them. |
| **Everything in this repository** (examples, board maps, drivers, documentation, installer page, tools) | **LICENSE Part B: MIT.** |
| **Third-party components** inside the images | their own licences, listed in [NOTICE](NOTICE); full texts in [licenses/](licenses/). |

The images implement the mechanisms of the patent application listed in
AyMON's [PATENTS](https://github.com/akya-dev/AyMON/blob/main/PATENTS) file
(pending). Part A gives a patent licence only to run the images and to pass
them on as Part A allows; the MIT licence of Part B grants none beyond that.
Read [LICENSE](LICENSE) for the exact terms.

The copyright in AyMONmini belongs to Şenol Erçetin; AKYA Canada Inc. holds an
exclusive licence to it and is the commercial licensor. Licensing questions:
licensing@aymon.ca.

## AyMON

AyMONmini is the small member of the family. The engine itself — Windows and
Linux, every protocol, history, clustering, the examples — is
[AyMON](https://github.com/akya-dev/AyMON), documented at
[docs.aymon.ca](https://docs.aymon.ca/).
