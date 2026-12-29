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
| `mini: <x id='..'> refused -- <x> is not in AyMONmini's contract` | an element the board does not have (SQL, a web server of the project's own, history ..) | take it out; the rest of the project runs |
| `.. refused -- xdb_acl is not in AyMONmini's contract` (or `xdb_wri`, `xdb_dur`, `alm_adr`, `evt_thr`, a `his_..` field) | a field of the full engine | take the field out |
| `Syntax error` with a line, a column and a piece of the code | the script does not compile: a missing `;`, a JavaScript form the language does not have ([The language](07_language.md)) | fix that line. At the top of a module the whole module is lost: every call into it answers `object.function not found` |
| `Code error` with a line | an error while running, outside a `try` | the line says what; the script went on after it |
| A value is always a whole number | the attribute it is stored in has an integer type; or the image is 4.4.6.911, where the left operand of a division decided | a `0x0308` attribute for a fraction ([The language](07_language.md#1-numbers-are-64-bit-integers-or-doubles)) |
| A warning with `(doc/88)` in it: `.. before 4.4.6.912 it gave ..` | a place where a rule for numbers, comparisons or `s[i]` that changed after 4.4.6.911 gives another answer than before | check the line; `Math.floor(a / b)` where a whole number was meant, `d ? x / d : 0` where a divisor can be 0 ([Coming from 4.4.6.911](07_language.md#coming-from-446911)) |
| An error with `(doc/92)` in it: `.. is a variable of f(), which called this function ..` | a function uses a variable of the function that called it; the engine no longer looks there | pass the value as an argument; or it is a forgotten `var` ([What a function sees](07_language.md#7-what-a-function-sees)) |
| `.. evt: this event has ended ..` | an `evt` kept in a variable and used later | keep its values instead (`evt.id`, `evt.val`) |
| `.. value refused -- Infinity is no integer (a division by zero?)` (or `NaN`, `-Infinity`) | a script wrote the result of a division by zero into an attribute with an integer type; it keeps its value | `d ? x / d : 0` ([The language](07_language.md#1-numbers-are-64-bit-integers-or-doubles)) |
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
| The board forgot its Wi-Fi network, or its web page is off | the whole image was written again, which overwrites the settings area | `wifi join .. save` again, `web pass ..` and `web on`; an update with the `-app.bin` file keeps them |
| A host name in `con_host` is not found | the W5500 opened without `dns`, or a name the network does not know (the log line says which) | `dns: "<router>"` in `NET.eth` (or the `<eth>` line), or an IP address |
| `wifi join` says "one network at a time" | `main.js` opened the W5500 (`NET.eth`) | Wi-Fi works when `main.js` does not open the W5500 |
| Wi-Fi does not join on an ESP32-S2 | the network accepts WPA3 only | let the access point accept WPA2 too (WPA2/WPA3 mixed); the S2 image joins by WPA2 |
| `NET no link on the W5500 5 s after NET.eth ..` | no cable, or the switch at its other end is off | the cable; the module's own LEDs |
| A Modbus master gets no answer over the network | not the same network; a firewall; the board's `con_ses` masters are all connected | ping the board's address (`wifi` or `NET.eth()` shows it); raise `con_ses` |
| A Modbus master gets no answer over RS-485 | A and B swapped; another speed or parity (`con_par` is even unless you write `N` or `O`); no `de` pin for a transceiver that needs one; a unit id no `<dev>` has | the master's settings against the `<con>`'s; try the two wires the other way round |
| The board is the master and a device does not answer: `.. ERR_RECEIVE_TIMEOUT` | the same as in the line above, seen from the other side: A and B swapped, the device's speed, parity or unit id is another, no `de` pin; or `pro_tmo` is shorter than the device needs | the device's manual; `xdb_log="7"` on the `<con>` and `log on 7` show the bytes sent and received. Nothing received at all: the wiring or the speed |
| `.. on_parse : checksum error` | the line is disturbed, or the device's speed or parity is another | the speed first; a common ground wire, a 120 ohm resistor at each end of a long line |
| `.. on_parse : the answer stopped after 6 of 9 byte(s)` | a loose contact, or a device that is slow inside its answer | the wiring; a longer `pro_tmo` |
| `.. on_parse : 7 byte(s) came, none an answer of unit 5 to function 03: 06 03 ..` | another device or another master talks on the line, or the device has another unit id than its `<dev>` | read the bytes: the first is the unit id, the second the function |
| `.. Modbus exception 02 (illegal data address)` | the device has no such register: often an address off by one, or the wrong table | `pro_adr` counted from 0; input registers are `pro_fni="4"`, holding registers `3` |
| `.. is no unit number (0 .. 255)`, `.. is no address (a number, or word.bit)`, `pro_len=".." is no length`, `.. do not exist, they are numbered 0 .. 65535`, `pro_fni="9" is no read`, `pro_fno="9" is no write` | the field the line names holds something no request can be made of; nothing is sent | correct the field. Register 40001 of a manual is `pro_adr="0"` with `pro_fni="3"`, 30001 the same with `4` |
| `.. NOT SENT -- <device> does not answer, only the last value written waits for it` | the project goes on writing to a device that is silent, or to a register the device says nothing about | why it is silent: the row of `ERR_RECEIVE_TIMEOUT`. The last value is sent when its turn comes, and given up when there is no answer then either: [A device that was off](08_network_mqtt.md#a-device-that-was-off) |
| `.. a number for a buffer: 'pro' needs a number's pro_typ (0x1102 is one register)` | a script writes a number to a point whose `pro_typ` is a buffer (`0xD412`) | a number's type at the point: `0x1102` one register, `0x1104` two |
| `.. pro_slave_con=".." names no <con> with pro_role="SLAVE"` | a `<dev>` the board answers for names a master's or a missing `<con>` | the id of the slave's `<con>` |
| `.. the line gives back what is sent (an RS-485 receiver left on)` | the transceiver hears itself (/RE is wired to ground) | nothing: the board passes over the echo and says it once. If a line ends with `one of the last writes, what was taken for its answer was its echo`, the device refused a write shortly before it, although that write's own line says `OK` |
| `CON.tls.connect: .. the server's certificate is not trusted: its issuer '..' is neither in con_ssl_cacert nor a built-in root` | the broker's own CA is not on the board | put the CA's PEM file on the board and name it in `con_ssl_cacert` |
| `.. the server's certificate is for another name (..)` | `con_host` is not a name in the broker's certificate | write the name the certificate has; for an address, the certificate must carry it |
| `.. the server's certificate has expired`, `.. is not valid yet` | the broker's certificate, or the board's clock (`Time.now()`) | a new certificate; let the board reach a time server |
| `.. the server did not answer the TLS handshake within 15 s (is it a TLS port?)` | `con_port` is the broker's plain port | the TLS port, usually 8883 |
| `.. not enough memory for TLS: N bytes free ..` | a handshake needs 65 KB of free heap (75 KB with a certificate of the board's own) | an ESP32-S3; on an ESP32-S2 without PSRAM the broker's plain port |
| The browser warns about the web page's certificate | the board made it itself, so no authority vouches for it | compare the fingerprint with the one `web` prints, once ([The web page](10_web_page.md#https-and-the-boards-certificate)) |
| The web page does not open | it is off (`web` says so); the address without `https://`; not the same network | `web` on the console prints its address |
| The web page is slow to open or drops, the log says a connection was not taken | too little free memory: about 26 KB for each https connection | `web tls off` (plain http, 17 KB) on a network of your own; `safe` on the console closes the project meanwhile |
| `MQTT.publish` answers `false` | no room now: the 2 KB send buffer, or the QoS 1 messages waiting (4 KB, 16 messages) while the broker is away; a connection that was never opened (its `sta`, its fields: the log says why); or `qos` above 2 | publish less often or smaller; a connection that is down answers `true` (QoS 1 kept while there is room, QoS 0 lost) and the log says why it is down (address, port, login) |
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
