<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 07_home_assistant

The board appears in Home Assistant by itself, through MQTT discovery: a device "AyMONmini aymonmini-1" with a
**Chip temperature** sensor and an **LED** switch. Nothing is configured on Home Assistant's side.

## What Home Assistant needs

The MQTT integration and a broker it uses: the Mosquitto broker add-on is the usual one. Make a Home Assistant
user for the board (Settings → People → Users); the add-on lets it log in to the broker.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the broker connection `CN_MQ`, the timer `T_STEP` (10 s) |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

In `main.xml`, the `<con id="CN_MQ">` line:

| Field | |
|---|---|
| `con_host` | the broker's address (Home Assistant's, with the add-on). A name works once the board resolves names on its network. |
| `con_port` | 1883 |
| `pro_usr`, `pro_pwd` | the board's user and password. They go onto the board only: never into a repository |
| `pro_cid` | the board's name in Home Assistant (letters, digits, `-` and `_`), one per board |

The board needs a network first: Wi-Fi saved on it, or a W5500 ([06_w5500](../06_w5500/)).

## What happens

| Topic | Who | What |
|---|---|---|
| `homeassistant/sensor/<pro_cid>_temp/config` | board | the sensor's description: JSON, retained, QoS 1 |
| `homeassistant/switch/<pro_cid>_led/config` | board | the switch's description |
| `aymonmini/<pro_cid>/temp` | board | the chip's temperature every 10 s |
| `aymonmini/<pro_cid>/led` | board | the LED's state, `ON` or `OFF`, retained |
| `aymonmini/<pro_cid>/led/set` | Home Assistant | the switch: `ON` or `OFF` |
| `homeassistant/status` | Home Assistant | `online` when it starts: the board sends its descriptions again |

The descriptions go out at the first 10-second turn after the connection is up, and again after every
reconnection and every `homeassistant/status` = `online`. The log says:

```
LOG 5 ha: the LED is an LED on GPIO21
LOG 5 ha: discovery sent for aymonmini-1
LOG 5 ha: LED ON
```

The sensor has `expire_after` 60: Home Assistant shows it unavailable a minute after the board went quiet.

## How it is written

- `start` subscribes to `homeassistant/status` and to the switch's topic once; the board keeps the filters
  while the connection is down and sends them at every connect.
- `step`, every 10 s, looks whether the connection is up (the low four bits of `CN_MQ`'s `sta` are 3), sends the
  descriptions if they have not gone since it came up, then the temperature.
- The descriptions are built as objects and sent with `JSON.stringify`, retained and QoS 1, so Home Assistant
  finds them after its own restart too.
- `on_led(exc, cid, topic, msg)` runs for every switch command; `exc.evt` is the connection's event, used here
  for its log.

To add a value: one more `..._config` message in `announce` with its own `unique_id` and `state_topic`, and its
state in `step`.
