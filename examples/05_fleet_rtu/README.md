<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 05_fleet_rtu

The board as a remote unit (an **RTU**) of an AyMON centre. It dials the centre's MQTT broker, says who it is and
describes its points when the centre asks; an engineer adopts it there, and from then on its values are the
centre's points and the centre switches its LED.

| Point | Value | Direction |
|---|---|---|
| `AI1` | the chip's temperature, °C, every 2 s | board → centre |
| `DI0` | the BOOT button, 1 = pressed | board → centre |
| `DO0` | the kit's LED, 1 = lit | centre → board |

The centre here is AyMON's example
[PRJEDU_rtus](https://docs.aymon.ca/PRJEDU_rtus/) (in the AyMON repository, `examples/protocols/PRJEDU_rtus`):
three simulated pump stations' RTUs, R01 to R03, on a broker in the station `PUMPS/ST1`. The board joins them as
**R04**. AyMON's guide [A fleet of RTUs](https://docs.aymon.ca/docs/18_A_Fleet_of_RTUs/) explains the centre.

## The centre (a computer with AyMON 4.4.5.889 or later)

PRJEDU_rtus listens on this computer only. For a board on your network, change three things:

1. `db/db_HUB.xml`, the `<con id="CN_MQ">` line: `con_host="127.0.0.1"` → `con_host="0.0.0.0"` (every address of
   the computer), and `con_acl="127.0.0.1"` → your network, for example `con_acl="127.0.0.1, 192.168.1.*"`.
2. `db/db_HUB.js`: add the board to the logins the example makes at its start:
   `var RTUS = ["R01", "R02", "R03", "R04"];`
3. Let the computer's firewall accept TCP 1887.

Start it (`run.bat` or `./run.sh`). `log/rtu_logins.txt` now has a line `R04 rtu.PUMPS.ST1.R04 <password>`: the
board's login. The example makes new passwords at every start of the centre (a demonstration: no password is
kept in its files), so after a restart of the centre the board needs the new one.

## The board

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the connection `CN_FLEET`, the points, the timer |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

In `main.xml`, the `<con id="CN_FLEET">` line:

| Field | |
|---|---|
| `con_host` | the centre computer's address, or its host name |
| `con_port` | 1887 (PRJEDU_rtus' broker) |
| `pro_pwd` | the password from the centre's `log/rtu_logins.txt`. It goes onto the board only: never into a repository |
| `pro_pfx`, `pro_mqtt_nid`, `pro_mqtt_rid`, `pro_usr` | `PUMPS`, `ST1`, `R04`, `rtu.PUMPS.ST1.R04`: as they are |
| `rtu_hw` | the kind of RTU the board says it is (`pump-rtu-mini`): the centre chooses its profile by it |

The board needs a network first: Wi-Fi saved on it, or a W5500 ([06_w5500](../06_w5500/)).

## Adopting it

On the centre (`python shell.py`, PRJEDU_rtus' shell):

```
PUMPS/HUB> fleet list CN_MQ
[.., {"key":"ST1/$R04","document":"PUMPS/ST1","id":"R04","state":"unknown", ..,"dsc":"4cb07c082358c473", ..}]
PUMPS/HUB> fleet adopt CN_MQ ST1/$R04
{"ok":1,"key":"ST1/$R04","doc":"PUMPS/ST1","id":"R04","elements":5,"dropped":2, ..,"profile":"PUMP","saved":1}
```

`<dev id="R04">` is now in `PUMPS/ST1` with `R04/AI1`, `R04/DI0` and `R04/DO0`, each with the class its `rtu_cls`
names (`cls_AI`, `cls_DI`, `cls_DO`, PRJEDU_rtus' own), and saved into the station's file. (`dropped` counts the
attributes of the board's description that the centre does not write into its own document.) The centre's page
(http://127.0.0.1:8126/) shows it. Its values arrive within seconds; the centre switches the LED with

```
PUMPS/HUB> evt.SetValue("doc('PUMPS/ST1')/id('R04/DO0')/@pro", 1)
```

and the board logs `rtu: DO0 = 1`; the value the board applied comes back to the centre's `R04/DO0`.

**Profiles.** A profile of the centre says which classes the points of one kind of RTU take. The board names its
kind in its description, with the connection's `rtu_hw` (`pump-rtu-mini`), so the centre chooses PRJEDU_rtus'
profile `PUMP` (`rtu_hw="pump-rtu*"`) by itself. A board with 4.4.6.911 did not name it, and its points took the
classes their `rtu_cls` name.

## What a point needs

Every `<io>` and `<var>` below `<data>` with a plain id is published, unless it has `rtu_pub="0"` (the timer
here). A point the centre writes has `rtu_wr="1"` (or is an `<io>` with `pro_fno`); its chain runs on the board
when the centre writes it. See [Network and MQTT](../../docs/08_network_mqtt.md#the-board-as-an-rtu-of-an-aymon-fleet).
