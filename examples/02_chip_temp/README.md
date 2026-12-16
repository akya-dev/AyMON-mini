<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 02_chip_temp

Every 5 seconds the chip's own temperature (`CHIP.temp()`) goes into the log and, retained, to an MQTT broker on
the topic `aymonmini/<pro_cid>/chip_temp`.

It is the chip's temperature, not the room's: the chip warms itself a few degrees above it.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the timer `T_READ`, the value `TEMP`, the broker connection `CN_MQ` |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` (not used by this example; harmless) |

## What to change

In `main.xml`, the `<con id="CN_MQ">` line:

| Field | |
|---|---|
| `con_host` | your broker's IP address (Mosquitto, Home Assistant's, AyMON's). A host name works on Wi-Fi, and on a W5500 opened with `dns`. |
| `con_port` | 1883 |
| `pro_cid` | this board's name, one per board: it is also part of the topic |
| `pro_usr`, `pro_pwd` | add them when the broker wants a login (never commit a real password) |

Without a broker, delete the `<con>` line: the log lines still come.

## What happens

```
LOG 5 chip_temp: every 5 s, to aymonmini/aymonmini-1/chip_temp
LOG 5 chip_temp: 31.5 C
```

On a computer: `mosquitto_sub -h <broker> -t "aymonmini/#" -v`. While the broker is away the board keeps
reading and logging; the connection comes back by itself (`con_rct`, 10 s), and the next value goes out then.
