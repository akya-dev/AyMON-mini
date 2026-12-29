<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 08_modbus_master

The board as the master of an RS-485 line: every two seconds it reads the temperature and the humidity from an
XY-MD02, a sensor with a Modbus RTU interface that costs a few dollars. The project has no line of script that talks
to the sensor; `main.xml` says what to read.

## Wiring

You need an RS-485 transceiver module for 3.3 V (MAX3485, SP3485, or one that switches by itself) between the board
and the line. The pins are the line `RS485` of your kit's `board.xml`:

| Transceiver module | ESP32-S3-DevKitC-1 | LOLIN S2 Mini | XIAO ESP32S3 | any ESP32-S3 |
|---|---|---|---|---|
| DI (TXD on some modules: the module's input) | GPIO17 | GPIO17 | D0 = GPIO1 | GPIO17 |
| RO (RXD on some modules: the module's output) | GPIO18 | GPIO18 | D1 = GPIO2 | GPIO18 |
| DE and /RE, joined | GPIO16 | GPIO16 | a module that switches by itself | GPIO16 |
| VCC, GND | 3V3, GND | 3V3, GND | 3V3, GND | 3.3 V, GND |

The module's A and B go to the sensor's A+ and B-. The sensor has its own supply, 5 V to 30 V, and its ground is
joined to the board's.

A module with a MAX485 (not MAX3485) is a 5 V part: its RO puts 5 V on the board's pin. Use a 3.3 V one.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the line `CN_BUS`, the sensor `AIR`, its points `TEMP` and `HUM` |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

Nothing to change for an XY-MD02 as it comes: unit 1, 9600 baud, no parity.

## What happens

The block `AIR_IR` sends one request every two seconds, function 4 for the input registers 1 and 2. `PRO.inp` gives
the two registers to `TEMP` and `HUM`; each point's `VAL.cnv` multiplies it by 0.1 into `val`, and `main.show` prints
them:

```
LOG 5 master: 23.5 C, 48.7 %RH
```

Without an answer the log says so at every request (`.. ERR_RECEIVE_TIMEOUT`), and the state of the block and its
points goes from `0x0303` (running) to `0x0302` (waiting). The board goes on with everything else and asks again; when
the sensor answers, the values come back by themselves. The usual causes are A and B swapped, another speed, and a
missing wire on DE.

## Another device, or more of them

- **Another device**: its manual gives the unit id (`pro_adr` of the `<dev>`), the speed and parity (`con_spd`,
  `con_par`), and for each value the table, the register and the scale: `pro_fni`, `pro_adr`, `val_cnv_dlt`.
- **A second device on the same line**: a second `<dev>` with its own `<bi>`, below the first. The board asks one after
  the other.
- **To write**, for example the relays of a relay board with unit id 2. The block reads coils 0 to 7 back every two
  seconds, so `K1` and `K2` show what the relays are:

```xml
<dev id="RELAYS" pro_con="CN_BUS" pro_adr="2" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<bi id="REL_CO" xdb_fnc="[XDB.evt]" pro_fni="1" pro_adr="0" pro_len="1" pro="" pro_typ="0xD411" pro_fnc="[PRO.inp]"
	    evt="0" evt_typ="0x5204" evt_cfg="0x0002" evt_per="2" evt_fnc="[PRO.pol]"
	    sta="0x0302" sta_typ="0x1142" sta_fnc="[EVT.sta,PRO.sta]">
		<io id="K1" pro_adr="0.0" pro="0" pro_typ="0x1111" pro_fno="5" pro_fnc="[PRO.out]" sta="0x0302" sta_typ="0x1142"/>
		<io id="K2" pro_adr="0.1" pro="0" pro_typ="0x1111" pro_fno="5" pro_fnc="[PRO.out]" sta="0x0302" sta_typ="0x1142"/>
	</bi>
</dev>
```

  In a function of the script, `evt.SetValue("id('K1')/@pro", 1);` closes the first relay.

Every field, the functions and the limits:
[The board as a Modbus RTU master](../../docs/08_network_mqtt.md#the-board-as-a-modbus-rtu-master).

## Sources

- The sensor's registers, unit id, speed and supply: the [XY-MD02 page of KMUTNB's IoT
  blog](https://iot-kmutnb.github.io/blogs/sensors/xy-md02/) and a
  [sketch for it](https://gist.github.com/maxpromer/127d5eaf34e10fb9bbba6f9986213efd).

**Status:** run on a PC simulator of the board with every kit's map and a simulated sensor; the master itself on an
ESP32-S2 and an ESP32-S3 with a real RS-485 line. Not with a real XY-MD02 yet.
