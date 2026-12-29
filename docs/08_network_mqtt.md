# Network and MQTT

A board reaches a network over **Wi-Fi** or over a **W5500** Ethernet module.
On it, the board can be a **Modbus TCP slave**, an **RTU of an AyMON fleet**
(MQTT), and publish and subscribe from script (**MQTT.publish** /
**MQTT.subscribe**), with **TLS** to the broker if you want it. On a **serial
line** (RS-485) it is a **Modbus RTU slave** or a **master** that reads sensors,
meters and drives. The board also has a [web page](10_web_page.md) of its own, for
its files, values and log.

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
| `con_port` | the line's pins: `tx`, `rx`, `de` = the transceiver's transmit-enable pin (DE and /RE together; leave it out when the module switches by itself or the line is no RS-485), `uart` = which UART of the chip (1; 0 is the console's). Or the id of a `<uart>` line of `board.xml`: the kits' maps have one, `RS485` |
| `con_spd` | the line's speed, 300 to 5000000 baud; it must be given |
| `con_par`, `con_sbit` | parity `E` (the default), `N` or `O`; stop bits 1 (the default) or 2 |
| `con_ses` | `0`: a serial line is one connection |

The pins above are an example: use free pins of your kit. The board answers for the
units its `<dev>` elements name and stays silent for every other, so several slaves
share one line. A project may have a TCP and an RTU slave at once, each with its
own `<dev>` elements.

## The board as a Modbus RTU master

On a serial line the board can ask, too: it reads sensors, energy meters, frequency
drives and relay boards, and writes to them. The wiring and the line's fields are the
slave's. The `<con>` says `con_mod="CLIENT"`; a `<dev>` is one device on the line and
names the `<con>` in `pro_con`:

```xml
<con id="CN_BUS" xdb_fnc="[CON.ser,PRO.modbus]" con_port="tx=17,rx=18,de=16" con_spd="9600" con_par="N"
     con_mod="CLIENT" pro_role="MASTER" pro_mod="RTU" con_ses="0" con_rct="1" pro_tmo="0.5" pro_try="1"
     sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
<dev id="DRIVE" pro_con="CN_BUS" pro_adr="1" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<!-- holding registers 0..7 in one request, every second -->
	<bi id="DRV_HR" xdb_fnc="[XDB.evt]" pro_fni="3" pro_adr="0" pro_len="8" pro="" pro_typ="0xD412" pro_fnc="[PRO.inp]"
	    evt="0" evt_typ="0x5204" evt_cfg="0x0002" evt_per="1" evt_fnc="[PRO.pol]"
	    sta="0x0302" sta_typ="0x1142" sta_fnc="[EVT.sta,PRO.sta]">
		<!-- register 0 holds the voltage x 10: pro is the register, val the value -->
		<io id="VOLT" pro_adr="0" pro="0" pro_typ="0x1102" pro_fnc="[VAL.put]"
		    val="0" val_typ="0x1308" val_fnc="[VAL.cnv]" val_cnv_dlt="0.1" sta="0x0302" sta_typ="0x1142"/>
		<!-- register 6 is the speed's set point: a write to its pro goes to the device with function 6 -->
		<io id="SPEED" pro_adr="6" pro="0" pro_typ="0x1102" pro_fno="6" pro_fnc="[PRO.out]" sta="0x0302" sta_typ="0x1142"/>
	</bi>
</dev>
```

| | |
|---|---|
| `<con>` | `con_port`, `con_spd`, `con_par`, `con_sbit` as the slave's, set as your devices are. `pro_tmo`: how long an answer is waited for, in seconds; it must be given. `pro_try`: how often the board asks again when none came |
| `<dev>` | one device: `pro_adr` is its unit id. Several devices on the line are several `<dev>`. Give each one `<bi>` at least: by its reads the board knows whether the device is there. A `<dev>` that is only written stays at `0x034A`, though the writes arrive |
| `<bi>` | one request, sent every `evt_per` seconds: `pro_fni` `1` coils, `2` discrete inputs, `3` holding registers, `4` input registers; `pro_adr` the first address, `pro_len` how many. Both count in the unit of `pro_typ`: with `0xD412` that is a register, or sixteen coils or inputs (`pro_adr="0.5"` is coil 5, `"1"` coil 16); with `0xD411` it is eight of them (`"1"` is coil 8). One request reads 125 registers at most |
| `<io>` | one value of the block, with the slave's `pro_adr`, `pro_typ` and `pro_swp`. `pro_fnc="[VAL.put]"` hands it on to `val`, where its scale, limits and your function are |
| `pro_fno` | on an `<io>` with `pro_fnc="[PRO.out]"`: the function that writes it: `5` one coil, `6` one register, `15` several coils, `16` several registers (a 32-bit value), `22` some bits of a register |

A script writes a value with `evt.SetValue("id('SPEED')/@pro", 1500)`. The point keeps
its old value until the block is read again: what it shows is what the device says. With
`pro_refreshdly="0.05"` on the `<con>` the block is read again 50 ms after each write.

- **The board does not stand still while it waits for an answer.** Its timers, scripts
  and other connections go on, also when a device on the line has no power.
- The line carries one request at a time. A write goes before the reads that wait, with one
  read between two writes. A read that was asked for after a write reads what it wrote, as
  long as the device answers.
  Right after a lost answer a read may still show the value from before; `pro_refreshdly`
  has the block read again behind the write.
- **A write without an answer is sent again** as often as `pro_try` says, with the same
  value: the functions in front of `PRO.out` do not run again. What was written to the point
  meanwhile goes behind it, so the device ends with the newest value.
- **A silent device does not hold the others up.** A request nobody answers takes `pro_tmo`;
  for as long after it the devices that answer go first. When two different requests to a
  device were given up in a row, repeats included, all that is asked of it goes to the back
  of the queue until it answers something. A device may also answer and say nothing about a register it
  does not have: after two requests in vain that block or point goes to the back alone, and
  the device's others do not wait for it.
- **Writes go out in the order written** as long as the device answers. Of a point at the
  back only the last value written waits, and the log says so. A newer value takes the place
  of the older one, so after such a time the points may get their last values in another
  order. Two registers that must change together are better one `<io>`: a 32-bit `pro_typ`
  with `pro_fno="16"` writes both in one request.
- **A write that was given up is not sent again later**, not even when the device is back:
  see [below](#a-device-that-was-off).
- While something on the line stays silent, a block is read about once per `pro_tmo`, not
  more often. If your blocks are read faster than that, make `pro_tmo` shorter: it only has to
  be longer than your slowest device takes to answer.
- **A device that does not answer** is an error in the log at every request, and the
  states show it: its blocks and points read `0x0302` (waiting), the `<dev>` `0x034A` (waiting,
  with an alarm). When it answers again the blocks and points go back to `0x0303`, the
  `<dev>` to `0x0343`: it runs, and `0x0040` remains as the mark that it had an alarm.
  Writing `0x0303` into its `sta` clears that. To test whether something runs, compare the
  low bits alone: `(sta & 3) == 3`.
- An address can be off by one between a device's manual and the line: a manual that
  counts registers from 1, or writes them as 40001, means address 0 here.
- A device's unit id is 1 to 247. Unit `0` means every device on the line at once. Some
  answer it with their own number, so it serves to find out the number of a device that is
  alone on the line (`xdb_log="7"` shows it), and for nothing else.
- What no request can be made of is not sent and is said in one line: a unit id outside 0 to
  255, an address behind 65535, a function that does not read or write, a `pro_typ` with more
  bits than the function writes.
- A number that is too large for the point's `pro_typ` is **cut** to it, as in all of AyMON,
  and sent: 70000 written to a 16-bit point goes out as 4464.
- A function in the chain of a value that was **read** (behind `PRO.inp`, or in the
  `val_fnc` of a point) works on an input. What it writes to another point is stored and not
  sent, unless it clears that mark first, as `on_door` does in
  [A project](05_project.md#connections).
- `xdb_log="7"` on the `<con>` and `log on 7` on the console print every frame, sent and
  received, in hex.

Modbus ASCII, and a master over TCP, are not on the board: those are AyMON's. The example
[08_modbus_master](../examples/08_modbus_master/) reads a temperature and humidity sensor
that costs a few dollars.

### A device that was off

A drive that lost its power has forgotten what was written to it, or never got it. The block
above reads the set point back, so the board can compare: with
`pro_fnc="[PRO.inp,main.keep_speed]"` on the `<bi>` this function runs behind every read and
writes the value when the drive has another one.

```js
function keep_speed(evt)
{
	evt.flg = evt.flg & (0xFFFFFFFF ^ EVT.FLG_PRO_MSK);     // what it writes is a command, not an input
	var want = evt.GetValue("id('WANT')/@val");
	if (evt.GetValue("id('SPEED')/@pro") != want) evt.SetValue("id('SPEED')/@pro", want);
}
```

`WANT` is an element of yours that keeps the value, `<var id="WANT" val="0" val_typ="0x1204"/>`.
The rest of the project writes to `WANT` alone. At a start of the board it has the value of
the file again. What somebody sets at the drive's own panel is overwritten, and a value the
drive refuses or limits, or one that does not fit into the register, is written again at every read.

A device that is to get its settings only when it comes back has the function on the `<dev>`
instead, `sta_fnc="[PRO.sta,main.on_drive]"`:

```js
function on_drive(evt)
{
	if ((evt.val & 3) == 3 && (evt.valp & 3) != 3)          // it answers, or answers again
		evt.SetValue("id('SPEED')/@pro", evt.GetValue("id('WANT')/@val"));
}
```

`evt.val` is the device's new state, `evt.valp` the one before. It runs at the start as well,
when the device answers for the first time. It does not run after a short outage: the `<dev>`
leaves `0x0303` when two reads of its block in a row got no answer.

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
