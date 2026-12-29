# First steps

After [installing](01_install.md), everything is done on the board's
**console**: a text line over the USB cable. It shows the board's log and takes
commands; anything that is not a command is run as script.

## The console

Kits have one of two kinds of USB port, and some have both:

| Port | On which kits | Settings |
|---|---|---|
| a **USB-to-UART** chip (CP210x, CH34x ..) wired to the ESP32's UART0 | ESP32-S3-DevKitC-1 (the port marked UART), many generic kits | 115200 baud, 8 data bits, no parity, 1 stop bit |
| the chip's **own USB** | LOLIN S2 Mini, XIAO ESP32-S3, the DevKitC-1's port marked USB | the speed setting does not matter |

The shell is the same on both, and on a kit that has both ports it answers on
each; a start line says so: `CON the shell on UART0 and on the chip's USB (..) at once`.
On an ESP32-S2 (LOLIN S2 Mini) the chip's USB is also where the chip's own
start-up lines come, and the port restarts the chip when its RTS line falls:
`tools/mini_fs.py` keeps RTS and DTR off; a terminal or a browser page that
raises them when it opens the port restarts the board when it closes it.

Any of these opens it:

- the **console on the installer page** ([docs.aymon.ca/mini/install](https://docs.aymon.ca/mini/install/)),
- **PuTTY** on Windows: connection type Serial, the COM port, speed 115200,
- `python -m serial.tools.miniterm COM5 115200` (pyserial) on any system, or
  `screen /dev/ttyACM0 115200` on Linux and macOS.

Use a terminal that understands ANSI escape codes (the three above do): the
shell redraws its line with them. The Arduino IDE's serial monitor does not.

Press Enter. The prompt is the name of the document that runs: `MAIN> ` when no
project runs, the project's own id when one does, `safe> ` in safe mode.

Opening the port can restart a kit whose USB-to-UART chip drives the reset
line. The board then prints its start lines again; nothing is lost.

## `ver`

```
MAIN> ver
AyMONmini 4.4.6.983 esp32s3-16mb-opi
firmware : AyMONmini rtscr, ESP-IDF v6.1.1, built Dec 27 2026; flash: 4 lines at 80 MHz
AyDATA   : 4.4.6.983
document : MAIN (no project)
files    : /fs, 16.0 of 7872.0 KB used
memory   : 8312.4 KB free, 8290.1 KB at the least
log      : printed up to level 5, 12 record(s) kept
```

The first line is the one to quote in a question or a bug report: the release
and the image. The others say which document runs (and why: `main.xml`,
`main.js alone`, `no project`, `safe mode`), how full the file system is, and
how much memory is free now and was free at the least since the start. `flash:` is
how fast the board reads its program; an ESP32-S2 that says `2 lines` runs scripts at
two thirds of its speed ([Updating](01_install.md#updating)).

`help` lists every command and then the script scopes; `help GPIO` shows one
scope. [The shell](03_shell.md) describes them all.

## Try a line of script

Anything that is not a command is evaluated:

```
MAIN> 1 + 2
3
MAIN> CHIP.temp()
31.5
MAIN> GPIO.open(15, "out").set(1)
```

`CHIP.temp()` reads the chip's own temperature sensor, in degrees Celsius. It
is not the room's temperature: the chip warms itself a few degrees.

The last line switches on the LED of a LOLIN S2 Mini (GPIO15). Use your kit's
LED pin: GPIO21 on a XIAO ESP32-S3. A pin that a running project holds is
refused; with no project nothing holds it. A variable lives only for the line
that made it: what must be kept belongs in a project.

The ESP32-S3-DevKitC-1's LED is an RGB LED (a WS2812), which a plain output
cannot drive. It takes three colour values, 0 to 255:

```
MAIN> LED.rgb(48, 0, 0, 40)
```

That is GPIO48 on most DevKitC-1 boards; on revision 1.1 it is GPIO38.

## Wi-Fi

If you gave your network's name and password on the installer page, the board
already joined it. Otherwise:

```
MAIN> wifi scan
MAIN> wifi join MyNetwork MyPassword save
```

`save` keeps the network on the board, and the board joins it at every start,
before the project runs. A name with spaces goes in quotes:
`wifi join "My Network" MyPassword save`. The line with the password is not
kept in the shell's history, and the password is never printed.

| Command | Does |
|---|---|
| `wifi` | the state: the network, the address, the signal |
| `wifi scan` | the networks in range |
| `wifi join SSID [PASSWORD] [save]` | joins a network; `save` keeps it for the next starts |
| `wifi forget` | forgets the saved network |
| `wifi off` | leaves the network and switches the radio off |

Without a terminal at hand the network can be picked from a phone:
[the board's own access point](10_web_page.md#from-a-phone-the-boards-own-access-point).

A project never needs to carry a password: it uses the network the board
joined. See [Network and MQTT](08_network_mqtt.md).

## The board's web page

Once the board is on a network it can show its files, values and log in a browser. The
page is off until you give it a password:

```
MAIN> web pass "a long password"
MAIN> web on
MAIN> web
```

The last line prints its address. [The web page](10_web_page.md) says what it can do and
why the browser warns the first time.

## The first example

An example is a few files for the board's file system: `main.js`, often a
`main.xml`, and a `board.xml` for your kit. Each example's README lists them.

1. Take [examples/01_blink](../examples/01_blink/) and the board map of your
   kit from [boards/](../boards/).
2. Send them to the board: with the **studio** on the installer page, with the
   board's own web page, or from a computer with `tools/mini_fs.py`:

   ```
   python tools/mini_fs.py --port COM5 put examples/01_blink/main.xml
   python tools/mini_fs.py --port COM5 put examples/01_blink/main.js
   python tools/mini_fs.py --port COM5 put boards/<your kit>/board.xml
   ```

3. Start it: `start` on the console, or `reboot`.

The LED blinks, and the console shows the example's log lines. To stop it:
`stop`. [Files](04_files.md) has the details, [A project](05_project.md)
explains what the files contain.
