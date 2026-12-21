# Troubleshooting

Most answers are in the board's log. `log 7 100` on the console prints the last
hundred records, `log on 6` prints new ones as they come. The start lines
(reset reason, PSRAM, file system, project) come again after `reboot`.

## Installing and the console

| Symptom | Likely cause | What to do |
|---|---|---|
| The installer page lists no port | a charge-only cable; a USB-to-UART chip without its driver; a browser without Web Serial | another cable; the CP210x or CH34x driver on an older Windows; Chrome or Edge on a desktop |
| The port opens, writing never starts | the chip is not in its download mode | hold BOOT, press and release RESET, release BOOT, try again |
| After writing, the board does not answer on that port | a kit using the chip's own USB comes back as another port when the firmware starts | press RESET, choose the new port |
| The console shows garbage | the speed | 115200 baud on a USB-to-UART port |
| The board restarts when the terminal opens | the USB-to-UART chip drives the reset line | expected; nothing is lost |
| An ESP32-S2 kit restarts when the terminal closes, and may then stay silent | the S2's USB port restarts the chip when the terminal drops a control line, into download mode if the other one is still set | press RESET; use a terminal that leaves the lines off (`tools/mini_fs.py` does). A browser page (the installer's console) raises them when it opens the port, so the board restarts when the page lets the port go |
| The lines are drawn wrongly, keys print `^[[A` | the terminal does not understand ANSI escape codes | PuTTY, miniterm, screen, or the installer page's console |
| The board resets in a loop at once after an octal (`-opi`) image was written | the kit has no octal PSRAM | write the image without `-opi` for that flash size |

## The project

| Symptom or log line | Cause | What to do |
|---|---|---|
| `OPEN no project opened -- an empty document runs` | no `/fs/main.xml` and no `/fs/main.js` | send the files, then `start` |
| `SAFE mode (crashes in a row)` | the project crashed the board three times | `log 7 100` for the reason; fix or remove the file; `start` |
| `mini: <x id='..'> refused -- <x> is not in AyMONmini's contract` | an element the board does not have (web, SQL, history ..) | take it out; the rest of the project runs |
| `.. refused -- xdb_acl is not in AyMONmini's contract` (or `xdb_wri`, `xdb_dur`, `alm_adr`, `evt_thr`) | a field of the full engine | take the field out |
| `Syntax error` with a line, a column and a piece of the code | the script does not compile: a missing `;`, a JavaScript form the language does not have ([The language](07_language.md)) | fix that line. At the top of a module the whole module is lost: every call into it answers `object.function not found` |
| `Code error` with a line | an error while running, outside a `try` | the line says what; the script went on after it |
| A value is always a whole number | an image built before 4.4.6.912: the left operand of a division was an integer; or the attribute it is stored in has an integer type | `0.0 + c` on the left for an old image; a `0x0308` attribute for a fraction ([The language](07_language.md#1-numbers-are-64-bit-integers-or-doubles)) |
| A WARN line ending in `(doc/88)` | a place where the 912 or 915 number rule gives another answer than before | check the line; `Math.floor(a / b)` where a whole number was meant, `d ? x / d : 0` where a divisor can be 0 ([The language](07_language.md#1-numbers-are-64-bit-integers-or-doubles)) |
| `.. value refused -- Infinity is no integer (a division by zero?)` (or `NaN`, `-Infinity`) | from 4.4.6.915: a script wrote the result of a division by zero into an attribute with an integer type; it keeps its value | `d ? x / d : 0` ([The language](07_language.md#1-numbers-are-64-bit-integers-or-doubles)) |
| A `val_fnc` chain never runs | the type has no `0x1000` | `val_typ="0x1308"`, not `0x0308` |
| A timer never fires | `evt_cfg` missing, or the element is not below `<data>`, or its `sta` is not `0x0303` | copy the timer from [A project](05_project.md#timers) |
| The project starts, but `init` hangs everything | `init` waits for something | `init` only sets things up; waiting work goes into a timer's function |

## Pins and buses

| Symptom | Cause | What to do |
|---|---|---|
| `GPIO .. is open (close it first)` | another object (or `LED.rgb`) holds the pin | close the other object first; one pin, one owner |
| `GPIO .. is the USB console's (D- / D+)` | GPIO19 and GPIO20 are the chip's USB, and the console runs on it | use other pins |
| `BOARD.load: board.xml line N: ..` | the board map has a mistake; the line says which | fix that line ([the rules](05_project.md#the-board-map-boardxml)) |
| `.. is no line of esp32s3` | that GPIO does not exist on the chip | check the kit's pinout |
| GPIO35, 36 or 37 does nothing on an `-opi` image | they belong to the octal PSRAM | use other pins |
| A driver answers 0, `b.err` says the chip does not answer | wiring, address, power, pull-ups | on the console: `I2C.open({sda: 33, scl: 35}).scan()` with your pins lists the addresses that answer. SDA and SCL need pull-up resistors (most sensor modules carry them); the module needs 3.3 V |
| After one failed call every call answers `null` | the bus object keeps its error until cleared | `b.err = ""` after you have logged it |
| `ADC` values jump | a floating input, or the wrong attenuation | wire the input; choose `atten` for its range |

## Network

| Symptom | Cause | What to do |
|---|---|---|
| Wi-Fi does not connect: `wifi` shows no address | the network's name or password, or the network is out of range, or it is 5 GHz | the ESP32-S2 and S3 use **2.4 GHz** only; check name and password (`wifi scan` lists what the board sees) |
| The board forgot its Wi-Fi network | the whole image was written again, which overwrites the settings area | `wifi join .. save` again; an update with the `-app.bin` file keeps it |
| A host name in `con_host` is not found | the W5500 opened without `dns`, or a name the network does not know (the log line says which) | `dns: "<router>"` in `NET.eth` (or the `<eth>` line), or an IP address |
| `wifi join` says "one network at a time" | `main.js` opened the W5500 (`NET.eth`) | Wi-Fi works when `main.js` does not open the W5500 |
| Wi-Fi does not join on an ESP32-S2 | the network accepts WPA3 only | let the access point accept WPA2 too (WPA2/WPA3 mixed); the S2 image joins by WPA2 |
| A Modbus master gets no answer | not the same network; a firewall; the board's `con_ses` masters are all connected | ping the board's address (`wifi` or `NET.eth()` shows it); raise `con_ses` |
| `MQTT.publish` answers `false` | no room now: the 2 KB send buffer, or the QoS 1 messages waiting (4 KB, 16 messages) while the broker is away; or `qos` above 2 | publish less often or smaller; a connection that is down answers `true` (QoS 1 kept, QoS 0 lost) and the log says why it is down (address, port, login) |
| The fleet centre does not see the RTU | the station's name, the RTU's login, or the centre's device limit (a FREE centre serves eight) | the board's log, then the centre's (`FLEET.list`, `MQTT.unknown`) |

## Memory

`mem` on the console shows the free memory, the least it has been and the
largest free block. A board without PSRAM, an ESP32-S2 above all, has room for a
small project only: a few drivers, tens of points. When the log says
`no memory`, or the least free memory keeps falling:

- take out modules the project does not use;
- keep large texts and arrays out of variables that live for the whole run;
- move the project to an ESP32-S3 kit with PSRAM.

## Asking for help

Ask in [Discussions → Q&A](https://github.com/akya-dev/AyMON-mini/discussions/categories/q-a),
or open an [issue](https://github.com/akya-dev/AyMON-mini/issues/new/choose) if
something is broken. Include the first line of `ver`, the kit, and the log lines
around the problem. **Take any password out of what you paste.**
