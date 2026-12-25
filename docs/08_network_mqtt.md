# Network and MQTT

A board reaches a network over **Wi-Fi** or over a **W5500** Ethernet module.
On it, the board can be a **Modbus TCP slave**, an **RTU of an AyMON fleet**
(MQTT), and publish and subscribe from script (**MQTT.publish** /
**MQTT.subscribe**), with **TLS** to the broker if you want it. On a **serial
line** (RS-485) it is a Modbus RTU slave. The board also has a
[web page](10_web_page.md) of its own, for its files, values and log.

## Wi-Fi

The board is a Wi-Fi station: it joins a network (2.4 GHz) and takes its
address from it (DHCP).

**The network is the board's, not the project's.** You tell the board once,
with the installer page's Wi-Fi step, on the console, or
[from a phone](10_web_page.md#from-a-phone-the-boards-own-access-point):

```
wifi join MyNetwork MyPassword save
```

The board keeps it and joins it at every start, **before** the project runs.
So a project never carries a password and runs unchanged on any board, whatever
network that board is on. When the network goes away, the board joins it again by
itself as soon as it is back. The `wifi` commands are in
[The shell](03_shell.md#wi-fi). A password never appears in a log line, in
`ver` or in the shell's history.

From script:

| Call | Does |
|---|---|
| `NET.wifi()` | the state as text: `<network> ip <address> mask <mask> gw <gateway> rssi <dBm> mac <mac> up` (or `down`, `connecting`); `""` when Wi-Fi is off |
| `NET.wifi({ssid: "..", pwd: ".."})` | joins that network, in the background; answers 1 at once |
| `NET.wifi(false)` | leaves the network and switches the radio off |

`NET.wifi({..})` is for a project that must choose its own network; most
projects never call it.

A connection's `con_host` may be a **host name** (`broker.lan`,
`test.mosquitto.org`): the board looks it up with the DNS server its network
gave it. Once the board is on a network it also asks `pool.ntp.org` for the time
of day, so a project's times are right from then on. The W5500 below has a fixed
address: it resolves names and learns the time only when you give it a DNS
server (`dns`); otherwise give its connections an IP address.

**One network at a time.** When `main.js` opens the W5500 (`NET.eth`), the board
uses it and switches Wi-Fi off (a saved network stays saved and is joined again
at the next start that does not open the W5500). While the W5500 is open,
`wifi join`, `wifi scan` and `NET.wifi({..})` are refused.

## Wired Ethernet: W5500

A W5500 module (about the size of a stamp, an RJ45 jack on it) connects to the
board's SPI pins:

| W5500 module | Board |
|---|---|
| SCLK (SCK) | any free GPIO |
| MOSI (MI on some modules: the W5500's input) | any free GPIO |
| MISO (MO on some modules: the W5500's output) | any free GPIO |
| CS (SCS, SS) | any free GPIO |
| 3V3 | 3.3 V |
| GND | GND |
| RST, INT | not needed |

The project opens it in `init`, with a fixed address:

```js
function init(evt)
{
	NET.eth({sclk: 12, mosi: 11, miso: 13, cs: 10, ip: "192.168.1.50", mask: "255.255.255.0", gw: "192.168.1.1"});
}
```

or from the board map (`<eth id="ETH" sclk="12" mosi="11" miso="13" cs="10" ip="192.168.1.50" .. />`)
with `BOARD.load(); NET.eth("ETH");`. The pin numbers above are an example:
use free pins of your kit.

| Call | Does |
|---|---|
| `NET.eth({sclk, mosi, miso, cs, ip[, mask][, gw][, dns][, host][, hz]})` | opens the W5500 with that address; answers 1. `dns: "a.b.c.d[,e.f.g.h]"` (one or two servers, often the router) = host names in `con_host` and the time of day |
| `NET.eth(id)` | the same with a board map line's settings |
| `NET.eth()` | `<ip> mask <mask> gw <gw> mac <mac> link up` (or `down`); `""` when it is not open |

The log says when the cable's link comes and when it goes, and once when none
came five seconds after `NET.eth`: `NET no link on the W5500 5 s after NET.eth:
is the cable in, is its other end on?`

The W5500 has eight sockets. Each connection takes what it needs from them: a
Modbus slave with `con_ses="4"` takes five (four masters and its listener). The
[web page](10_web_page.md), while it is on, holds two, and its `mini-xxxx.local`
name one more, which it gives back when a connection needs it.

## The board as a Modbus TCP slave

A Modbus master (a SCADA, a PLC, AyMON) reads and writes the board's values.
This is AyMON's own slave, the same XML:

```xml
<data>
	<con id="CN_SLV" xdb_fnc="[CON.tcp,PRO.modbus]" con_host="" con_port="502" con_mod="SERVER"
	     pro_role="SLAVE" pro_mod="TCP" con_ses="2" con_rct="1" con_tmo="1" pro_tmo="1" pro_try="1"
	     sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
	<dev id="U1" pro_slave_con="CN_SLV" pro_slave_adr="1" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
		<!-- holding registers 0..3 -->
		<bi id="U1_HR" pro_adr="0" pro_len="4" pro_fni="3" pro="" pro_typ="0x0412" sta="0x0303" sta_typ="0x1142">
			<io id="TEMP_X10" pro_adr="0" pro="0" pro_typ="0x0202" sta="0x0303" sta_typ="0x1142"/>
			<io id="SETPOINT" pro_adr="1" pro="200" pro_typ="0x1102" pro_fnc="[main.on_setpoint]" sta="0x0303" sta_typ="0x1142"/>
			<io id="PRESSURE" pro_adr="2" pro="0" pro_typ="0x0304" pro_swp="2" sta="0x0303" sta_typ="0x1142"/>
		</bi>
		<!-- coils 0..15 -->
		<bi id="U1_CO" pro_adr="0" pro_len="1" pro_fni="1" pro="" pro_typ="0x0412" sta="0x0303" sta_typ="0x1142">
			<io id="PUMP" pro_adr="0.0" pro="0" pro_typ="0x0111" sta="0x0303" sta_typ="0x1142"/>
		</bi>
	</dev>
</data>
```

| | |
|---|---|
| `<con>` | the listener: `con_mod="SERVER"` (it accepts), `pro_role="SLAVE"` (it answers). `con_host=""` = the board's own address; `con_ses` = how many masters at once |
| `<dev>` | the unit id the board answers for (`pro_slave_adr`); several `<dev>` = several units |
| `<bi>` | a block of one table: `pro_fni` `1` coils, `2` discrete inputs, `3` holding registers, `4` input registers; `pro_adr` its first address, `pro_len` its length in registers |
| `<io>` | one value in the block: `pro_adr` counted from the block's start (`"0.3"` = register 0, bit 3, for coils and bits); `pro_typ` its type: `0x0102` / `0x0202` 16-bit unsigned / signed, `0x0104` 32-bit, `0x0304` a 32-bit float over two registers (`pro_swp="2"` swaps the words), `0x0111` a bit |

The value **is** the `pro` attribute: write it from script
(`evt.SetValue("id('TEMP_X10')/@pro", 215)`) and the next master that asks gets
it. When a master writes, the `<io>`'s `pro_fnc` chain runs (the `0x1000` in
`pro_typ` makes it run): there `evt.valn` is the value the master wrote.

The board answers functions 1 to 6, 15, 16 and 22 (mask write). A request
outside every block gets Modbus exception 2 (illegal data address).

## The board as a Modbus RTU slave

The same on a serial line: RS-485 through a 3.3 V transceiver module (MAX3485,
SP3485 ..), or two plain wires to another UART. The `<dev>`, `<bi>` and `<io>`
elements are the TCP slave's; only the `<con>` differs:

```xml
<con id="CN_RTU" xdb_fnc="[CON.ser,PRO.modbus]" con_port="tx=17,rx=18,de=8" con_spd="19200" con_par="E"
     con_mod="SERVER" pro_role="SLAVE" pro_mod="RTU" con_ses="0" con_rct="1" con_tmo="1" pro_tmo="1" pro_try="1"
     sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
```

| Field | |
|---|---|
| `con_port` | the line's pins: `tx`, `rx`, `de` = the transceiver's transmit-enable pin (DE and /RE together; leave it out when the module switches by itself or the line is no RS-485), `uart` = which UART of the chip (1; 0 is the console's). Or the id of a `<uart>` line of `board.xml` |
| `con_spd` | the line's speed, 300 to 5000000 baud; it must be given |
| `con_par`, `con_sbit` | parity `E` (the default), `N` or `O`; stop bits 1 (the default) or 2 |
| `con_ses` | `0`: a serial line is one connection |

The pins above are an example: use free pins of your kit. The board answers for the
units its `<dev>` elements name and stays silent for every other, so several slaves
share one line. A project may have a TCP and an RTU slave at once, each with its
own `<dev>` elements.

## The board as an RTU of an AyMON fleet

An AyMON centre (engine 4.4.5.889 or later) runs an MQTT broker that knows
**RTUs**: remote units that say who they are, describe their own points when
asked, and are adopted into the centre's documents by an engineer. AyMON's
guide [A fleet of RTUs](https://docs.aymon.ca/docs/18_A_Fleet_of_RTUs/) and its
example [PRJEDU_rtus](https://docs.aymon.ca/PRJEDU_rtus/) describe the centre;
this board is such an RTU with one `<con>`:

```xml
<con id="CN_FLEET" xdb_fnc="[CON.tcp,PRO.mqtt]" con_host="192.168.1.10" con_port="1883"
     pro_pfx="PUMPS" pro_mqtt_nid="ST1" pro_mqtt_rid="R04" pro_usr="rtu.PUMPS.ST1.R04" pro_pwd=".."
     con_keeptmo="30" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
```

| Field | Meaning |
|---|---|
| `con_host`, `con_port` | the centre's broker (1883) |
| `pro_pfx`, `pro_mqtt_nid` | the station document the RTU belongs to (`PUMPS/ST1`) |
| `pro_mqtt_rid` | this RTU's id in it (`R04`) |
| `pro_usr`, `pro_pwd` | the RTU's device login, which the centre makes (`FLEET.login`, or `fleet login CN_MQ ST1/$R04` on its shell: user `rtu.PUMPS.ST1.R04`, the password answered once); none = no login |
| `pro_cid` | the MQTT client id; `<nid>_<rid>` when absent |
| `con_keeptmo` | keep-alive, seconds (30) |
| `rtu_fw`, `rtu_prj`, `rtu_hw` | the identity it announces; by default the firmware, the project's id and the chip. `rtu_hw` and `rtu_prj` are in its description too, and the centre picks the RTU's profile by them |

What the board then does by itself:

- it connects, says it is there (`@rtu_lnk` 1; the broker says 0 for it when it
  goes away), announces its identity and a summary of its description;
- it publishes every point's value, then each change as it is stored. A point
  is every `<io>` and `<var>` below `<data>` with a plain id, unless it has
  `rtu_pub="0"`;
- when the centre asks, it sends its description: one `<dev>` with its points;
- a point the centre may write is an `<io>` with `pro_fno`, or any point with
  `rtu_wr="1"`. A write to any other point is refused with one log line.

A point may say how the centre should build it: `rtu_cls` names the centre's
class for it (a point the centre writes needs a class with `[PRO.out]`), and
`val_unit`, `val_min`, `val_max` go into the description:

```xml
<io id="AI1" pro="0" rtu_cls="cls_AI" val_unit="C" val_min="-40" val_max="125" sta="0x0303" sta_typ="0x1142"/>
<var id="DO0" val="0" val_typ="0x1104" rtu_wr="1" rtu_cls="cls_DO" val_fnc="[main.on_do]"/>
<var id="SP" val="7" rtu_pub="0"/>
```

A board updated from 4.4.6.911 shows up once at the centre as *description
changed*: 911 did not put `rtu_hw` and `rtu_prj` into the description. Nothing
else about its points is different.

A FREE AyMON centre serves eight devices, so eight RTUs. The example
[05_fleet_rtu](../examples/05_fleet_rtu/) is such an RTU, with both sides:
the board's files and what to do on the centre.

## MQTT from script

Besides the fleet, a project can publish and subscribe to any topic on any
broker: Mosquitto, a cloud broker, Home Assistant's, or AyMON's. The
connection is a client `<con>` without the fleet's fields:

```xml
<con id="CN_MQ" xdb_fnc="[CON.tcp,PRO.mqtt]" con_host="192.168.1.10" con_port="1883"
     pro_cid="mini-kitchen" con_keeptmo="30" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
```

The functions are AyMON's own, with the same arguments:

| Call | Does |
|---|---|
| `MQTT.publish('CN_MQ', 'topic', value, qos, retain)` | publishes `value` as its text (a number's; `JSON.stringify(o)` for JSON); `qos` 0 or 1 (2 goes as 1), `retain` 1 = retained. Answers `true` also while the connection is down: a QoS 1 message is kept and sent after the next connect, a QoS 0 one is lost. `false` = no room now (a 2 KB send buffer; QoS 1 messages waiting: 4 KB, 16 messages), a QoS 1 message before the connection was ever opened, or `qos` above 2. Topic and message together 2 KB at most |
| `MQTT.subscribe('CN_MQ', 'topic/#', 'main.on_msg', qos)` | subscribes; `main.on_msg(exc, cid, topic, msg)` runs for every message the filter matches, retained ones too (`+` one level, `#` the rest). `exc.evt` is the `<con>`'s event, `cid` its client id, `msg` the payload's text. `true` = sent; `false` = the connection is down: the filter is kept and sent at the next connect. The same filter again = its new function. 8 filters a `<con>` (7 on an RTU's), 127 characters each |
| `MQTT.unsubscribe('CN_MQ', 'topic/#')` | ends it |

```js
var fan = null;

function init(evt)
{
	BOARD.load();
	fan = GPIO.open("FAN");      // a <gpio id="FAN" .. dir="out"/> line of board.xml
}

function start(evt)
{
	MQTT.subscribe('CN_MQ', 'kitchen/fan/set', 'main.on_msg', 1);
}

function read(evt)               // a timer's evt_fnc
{
	MQTT.publish('CN_MQ', 'kitchen/chip_temp', CHIP.temp(), 0, 0);
}

function on_msg(exc, cid, topic, msg)
{
	fan.set(msg == "ON" ? 1 : 0);
}
```

A filter is kept while the connection is down and sent again at every
connect, so subscribing once in `start` is enough. The function runs on the
project's own task, like a timer's: keep it short, and keep its name short
(`main.on_msg`: the call is built as `main.on_msg(exc,cid,topic,msg);`, under
64 characters). Whether the connection is up: the low four bits of the
`<con>`'s `sta` are 3 (`parseInt("" + evt.GetValue("id('CN_MQ')/@sta")) & 15`).
The example [07_home_assistant](../examples/07_home_assistant/) shows Home
Assistant's MQTT discovery: a sensor appears there without any configuration on
Home Assistant's side.

The MQTT client on the board speaks MQTT 3.1.1.

## TLS to the broker

`CON.tls` in place of `CON.tcp` makes the connection an encrypted one. It works for
both kinds of `<con>` above, the fleet's and the script's; the fields are AyMON's:

```xml
<con id="CN_MQ" xdb_fnc="[CON.tls,PRO.mqtt]" con_host="broker.example.com" con_port="8883"
     con_ssl_cacert="%DB%/ca.pem" pro_usr="kitchen" pro_pwd=".." pro_cid="mini-kitchen"
     con_keeptmo="30" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
```

| Field | |
|---|---|
| `con_host` | the broker's name (63 characters at most). It must be in the broker's certificate; for an IPv4 address, the certificate must carry that address |
| `con_ssl_cacert` | the CA your broker's certificate leads to: a PEM file on the board, `%DB%/ca.pem` = `/fs/ca.pem`. Leave it out for a public broker: the board has the usual public authorities built in |
| `con_ssl_cert`, `con_ssl_key`, `con_ssl_pwd` | the board's own certificate and key, for a broker that asks for one, and the password of an encrypted key file |
| `con_ssl_verify` | `0` = the certificate is not checked: encrypted, but anybody may answer. Every connect then writes a warning |

- TLS 1.2, with ECDHE; RSA keys from 2048 bits, P-256 and up.
- The certificate's dates are checked once the board knows the time of day (it asks
  the internet for it, see above). Before that it connects and says so in one line.
- **It needs memory**: 65 KB of free heap for the handshake (75 KB with a
  certificate of the board's own), about 26 KB while connected. An ESP32-S3 has it;
  an ESP32-S2 without PSRAM has not, and says `not enough memory for TLS`.
- A handshake takes a quarter of a second to a second on an ESP32-S3. The project's
  timers and scripts go on meanwhile.
- A refusal is one line and names the reason (`the server's certificate is not
  trusted: its issuer ..`, `.. is for another name ..`, `.. has expired ..`); the
  board tries again by itself. [Troubleshooting](09_troubleshooting.md#network) lists
  them.
- Whoever holds the board can read its flash, key files included: give each board
  a certificate of its own.
