# Installing

An AyMONmini release is a set of images, one per chip, flash size and kind of
PSRAM. You write the image that fits your board once; after that the project
lives in the board's file system and is changed without writing the image again.

## Which image

| Image | Chip | Flash | PSRAM | Application space | Space for your files |
|---|---|---|---|---|---|
| `esp32s2-4mb` | ESP32-S2 | 4 MB | none or quad, found at start | 2 MB | 1.94 MB |
| `esp32s3-4mb` | ESP32-S3 | 4 MB | none or quad, found at start | 2 MB | 1.94 MB |
| `esp32s3-8mb` | ESP32-S3 | 8 MB | none or quad, found at start | 2.5 MB (two slots) | 2.69 MB |
| `esp32s3-8mb-opi` | ESP32-S3 | 8 MB | octal | 2.5 MB (two slots) | 2.69 MB |
| `esp32s3-16mb-opi` | ESP32-S3 | 16 MB | octal | 4 MB (two slots) | 7.69 MB |

Every image runs the same firmware. They differ only in how the flash is
divided and in how PSRAM is reached. The 8 and 16 MB images keep a second
application slot and a small area for compiled scripts free for later
releases, so that a later release can use them without moving your files.

How to tell what your board has:

- **The kit's name or the module's marking** usually says it. On ESP32-S3
  modules `N8R2` means 8 MB of flash and 2 MB of quad PSRAM, `N16R8` 16 MB of
  flash and 8 MB of octal PSRAM. A chip or module with **R8** has octal PSRAM.
- **The kit table** in the [README](../README.md#kits) names the image for each
  kit that has a board map.
- **The board itself** says at every start what it found:
  `PSRAM 2048 KB in the heap`, or `PSRAM none found -- the image runs without it`.

An image with **quad** PSRAM support also starts on a board without PSRAM. An
**octal** image is for boards with octal PSRAM only; on those boards GPIO35,
GPIO36 and GPIO37 belong to the PSRAM and cannot be used.

## From the browser

The installer page is at **[docs.aymon.ca/mini/install](https://docs.aymon.ca/mini/install/)**.
It uses Web Serial, so it needs **Chrome or Edge on a desktop computer**
(Windows, macOS, Linux). Firefox and Safari do not have Web Serial.

1. Connect the board with a USB cable that carries data (some cables only
   charge).
2. Open the page and choose your kit. The kit decides the image: the page cannot
   see the flash size or the PSRAM.
3. Press **Install** and choose the board's port in the browser's list.
4. Wait until the page says the image is written. The board restarts.
5. The page asks for your Wi-Fi network's name and password (the Improv
   step). They are sent to the board over the cable and kept on the board; the
   page keeps nothing. The board joins the network and the page shows its
   address. You can skip this step and set Wi-Fi later from the console
   ([First steps](02_first_steps.md#wi-fi)).
6. Open the console on the same page and type `ver`.

The same page has a **studio** for the board's files: a list, an editor,
sending a file, `start` and `reboot`. See [Files](04_files.md).

### If the page cannot connect

- **No port in the list.** Try another cable or another USB port. A kit with a
  USB-to-UART chip (the DevKitC's "UART" port) may need its driver on an older
  Windows: CP210x or CH34x, as printed on the chip. A kit that uses the chip's
  own USB (S2 Mini, XIAO ESP32-S3, the DevKitC's "USB" port) needs no driver.
- **The port opens but writing does not start.** Put the board into its
  download mode by hand: hold **BOOT** (on some kits marked `0` or `B`), press
  and release **RESET** (`RST`, `EN`, `R`), then release BOOT. Press
  **Install** again.
- **After writing, the board does not answer.** On a board that uses the chip's
  own USB the port disappears and comes back as another port when the firmware
  starts: press RESET once, then choose the new port.

## From the command line

`esptool` is Espressif's flashing tool (Python, `pip install esptool`). Take
the files from the release on GitHub:
[github.com/akya-dev/AyMON-mini/releases](https://github.com/akya-dev/AyMON-mini/releases).

Check the file first. On Linux and macOS:

```
sha256sum -c SHA256SUMS --ignore-missing
```

On Windows (compare the result with the line in `SHA256SUMS`):

```
certutil -hashfile aymonmini-4.4.6.983-esp32s3-16mb-opi.bin SHA256
```

Write the whole image at address 0x0:

```
esptool --chip esp32s3 --port COM5 write-flash 0x0 aymonmini-4.4.6.983-esp32s3-16mb-opi.bin
```

Use `--chip esp32s2` for the S2 image; on Linux the port is `/dev/ttyACM0` or
`/dev/ttyUSB0`, on macOS `/dev/cu.usbmodem..` or `/dev/cu.usbserial..`. An
esptool older than version 5 spells the command `write_flash`.

Then press RESET, or unplug and plug in the board.

## Updating

A new release's **application** file (`-app.bin`) replaces the firmware and
leaves everything else as it is: your files, the saved Wi-Fi network and the
web page's password.

```
esptool --chip esp32s3 --port COM5 write-flash 0x10000 aymonmini-4.4.6.983-esp32s3-16mb-opi-app.bin
```

The address is 0x10000 for every image. Use the application file of the
**same image** you installed: the images divide the flash differently.

Writing the **whole** image again also keeps your files — the file system lies
after the application, outside what the image writes — but it overwrites the
small area where the board keeps its settings, so the saved Wi-Fi network, the
web page's password and its certificate are forgotten. **Erasing** the board (`esptool erase-flash`, or an "erase" option on
the installer page) removes the files too; copy them to your computer first
(`tools/mini_fs.py get`, see [Files](04_files.md)).

**From an older release to 4.4.6.983** the flash is divided the same way, so the application
file is enough:

- **From 4.4.6.953** nothing in a project has to change. One thing the application file
  does not bring: the flash is read over four lines instead of two now, and the start
  program at the beginning of the flash switches that on. On an **ESP32-S2** it makes
  scripts 1.5 to 1.7 times as fast, so write the *whole* image once there; on an ESP32-S3
  it is a few per cent. `ver` shows what a board has: `flash: 4 lines at 80 MHz`.
- **From 4.4.6.911** the script language changed: `7 / 2` is 3.5 now, a function no longer
  sees the variables of the function that called it, and more. Read
  [Coming from 4.4.6.911](07_language.md#coming-from-446911) before you update a board whose
  project matters, and look at its log once afterwards.

## The first start

At its first start the board finds no file system and formats one; this takes a
few seconds. It writes a `README.txt` into it, finds no project and runs an
empty document. The console shows lines like these:

```
AyMONmini 4.4.6.983 esp32s3-16mb-opi: the runtime + AyMON's script engine, the project from LittleFS (/fs), the shell on the console
CON the shell on UART0 and on the chip's USB (USB-Serial-JTAG) at once
BOOT reset by power-on, 0 crash(es) in a row (safe mode at 3), the BOOT key and Ctrl-C read for 1000 ms
PSRAM 8192 KB in the heap
FS /fs: 16384 of 8060928 bytes used, mounted in 2650.3 ms -- it did not mount and was formatted (an empty file system)
OPEN no project opened -- an empty document runs; put main.xml or main.js, then 'start'
SHELL AyMONmini -- 'help' lists the commands; anything else is script
```

(The numbers depend on the board. Other lines about memory may come between
them.)

Go on with [First steps](02_first_steps.md).
