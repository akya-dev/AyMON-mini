# A project

A project is a few files in the board's file system (`/fs`). The board opens
it at every start, and again at `start` on the console.

| File | |
|---|---|
| `main.xml` | the project's document: its timers, its points and chains of functions, its connections, and the scripts it loads |
| `main.js` | the project's script, the module `main` |
| `board.xml` | the board map: the board's pins and buses by name |
| `lib/*.js` | drivers and other modules (any folder works; `lib/` is the habit) |

A project is a small AyMON project: the same XML, the same script language,
the same functions in chains. What the board does not have (web pages of the
project's own, SQL, history, clustering ..) is refused at load with a line that
names the element.

## The smallest project: `main.js` alone

Without a `main.xml` the board runs `main.js` as the only module of a document
of its own. It calls two functions if `main.js` has them:

```js
// main.js
function init(evt)
{
	BOARD.load();                       // the board map, if there is one
}

function start(evt)
{
	evt.Log(4, "hello from " + CHIP.temp() + " degrees");
}
```

`init(evt)` runs first, while nothing is open yet; `start(evt)` runs when
everything is up. Both are optional.

A `main.js` alone repeats something with `setInterval`:

```js
var on = 0;
function start(evt)
{
	setInterval(() => { on = on ? 0 : 1; evt.Log(4, "on = " + on); }, 1000);
}
```

Timers that follow the clock, points with their chains and connections need a
`main.xml`.

## `main.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<xdb id="DEMO" sta="0x0300" sta_typ="0x142" xdb_init="main.init(evt);" xdb_start="main.start(evt);">
	<config>
		<script id="main" xdb_fnc="[SCR.prs]" src="%DB%/main.js" language="JScript"></script>
		<script id="aht" xdb_fnc="[SCR.prs]" src="%DB%/lib/aht20.js" language="JScript"></script>
	</config>
	<data>
		<!-- every 2 seconds: main.read(evt) -->
		<var id="T_READ" xdb_fnc="[XDB.evt]" sta="0x0303" sta_typ="0x142" sta_fnc="[EVT.sta]"
		     evt="" evt_typ="0x1201" evt_cfg="0x0002" evt_per="2" evt_dly="0" evt_syn="0"
		     evt_fnc="[main.read]"/>
		<!-- the values: a script writes them, anything can read them -->
		<var id="TEMP" sta="0x0303" sta_typ="0x142" val="0" val_typ="0x0308"/>
		<var id="HUM" sta="0x0303" sta_typ="0x142" val="0" val_typ="0x0308"/>
	</data>
</xdb>
```

- **`<xdb>`** is the document. Its `id` is the prompt on the console.
  `xdb_init` and `xdb_start` say what to call at the two moments below.
- **`<config>`** names the modules. Each `<script>` is loaded once, in the
  order written; its `id` is the name the module goes by (`main`, `aht`). `%DB%`
  is the project's folder, `/fs`. A module may also be written inside its
  `<script>` element instead of in a file.
- **`<data>`** holds the elements that run: timers, values, connections.

### The order at a start

1. `main.xml` is read and the elements are built. An element the board does not
   support is left out with one log line naming it; the rest goes on.
2. The modules are loaded, in the order of `<config>`.
3. `xdb_init` runs: `main.init(evt)`. **Connections are not open yet.** This is
   where the board is set up: the board map, the W5500, the buses a script
   uses.
4. Timers start, connections open.
5. `xdb_start` runs: `main.start(evt)`.

`init` must not wait for anything. Joining a network takes seconds: a
connection that cannot reach its peer yet tries again by itself.

### Timers

A timer is an element below `<data>` with `evt_cfg`:

| Field | Meaning |
|---|---|
| `evt_cfg="0x0002"` | periodic. `0x4002` also fires once right at the start |
| `evt_per` | the period, in **seconds**; `0.05` is 50 ms |
| `evt_dly` | an offset added to each firing, in seconds |
| `evt_syn` | `0`: the periods are counted from the start. Above `0`: they follow the clock (below) |
| `evt_fnc` | what runs at each firing: a chain such as `[main.read]` |
| `xdb_fnc="[XDB.evt]"`, `sta_fnc="[EVT.sta]"` | make the element a timer and let `sta` switch it on and off |

Without `0x4000` the first firing comes one period after the start.

**A time of day.** With `evt_syn` above `0` the firings are tied to the clock's
boundaries of that many seconds, in local time, and `evt_dly` is the place after the
boundary. Every day at 12:00:

```xml
<var id="T_NOON" xdb_fnc="[XDB.evt]" sta="0x0303" sta_typ="0x142" sta_fnc="[EVT.sta]"
     evt="" evt_typ="0x1201" evt_cfg="0x0002" evt_per="86400" evt_syn="86400" evt_dly="43200"
     evt_fnc="[main.noon]"/>
```

`evt_per="3600" evt_syn="3600"` runs on every full hour. A board has no clock of its
own that survives a power cut: it asks the network for the time
([Network](08_network_mqtt.md)). Until it knows the time such a timer waits, and the
log says so.

Local time is the root's `xdb_tz`, for example
`<xdb id="DEMO" xdb_tz="CET-1CEST,M3.5.0,M10.5.0/3" ..>`. A board takes `UTC`, a fixed
offset (`+03:00`) or a POSIX rule like the one above, which carries the summer time;
it has no table of city names (`Europe/Paris`). Without `xdb_tz` the time is UTC.

A one-off or a short repetition inside a script needs no element: `setTimeout` and
`setInterval` ([The language](07_language.md#7-what-a-function-sees)).

**How exact a timer is.** The board does one thing after another. A timer that is due
while something else runs waits for it, and a firing that was missed is left out, not
made up. On an ESP32-S2, the slower of the two chips, a timer of 5 ms with a short
function keeps its period, a single firing up to 2 ms late; a timer of 1 ms comes every
2 ms. Printing a log line holds the board for about 1 ms per 10 characters (115200
baud): ten long lines in a row are a tenth of a second.

AyMON's guide [Timers and events](https://docs.aymon.ca/docs/02_Timers_and_Events/)
describes timers in full; what it says holds on the board, except that the
board has no `<thr>` threads (`evt_thr` is refused).

### The function a chain calls

A function named in a chain gets the event, `evt`:

```js
// main.js
var b = null;
var v = {};

function init(evt)
{
	BOARD.load();
	b = I2C.open("BUS0");               // the <i2c id="BUS0"> line of board.xml
}

function start(evt)
{
	if (aht.begin(b, 0x38, v) == 0) evt.Log(3, "AHT20: " + b.err);
}

function read(evt)
{
	if (aht.read(b, 0x38, v) == 0) { evt.Log(3, "AHT20: " + b.err); b.err = ""; return; }
	evt.SetValue("id('TEMP')/@val", v.t);
	evt.SetValue("id('HUM')/@val", v.h);
}
```

| | |
|---|---|
| `evt.GetValue("id('X')/@atr")` | reads an attribute of element `X`; `"@atr"` alone reads the event's own element |
| `evt.SetValue("id('X')/@atr", v)` | writes it; the attribute's own chain runs |
| `evt.obj` | the event's element: `evt.obj.val`, `evt.obj.val = 3` |
| `evt.valn`, `evt.valp` | the new and the previous value, in a value chain |
| `evt.Log(level, a, b, ..)` | a log record (3 error, 4 warning, 6 info, 7 debug) |

A variable declared at the top of a module (`var b` above) is kept for as long
as the project runs. The other modules reach it as `main.b`, and its functions
as `main.read(evt)`.

### Values and chains of functions

A value can carry its own chain, run at every write:

```xml
<var id="TEMP_F" sta="0x0303" sta_typ="0x142" val="0" val_typ="0x1308"
     val_fnc="[ATR.cnv,ATR.rou]" val_cnv_dlt="1.8" val_cnv_ofs="32" val_rou="0.1"/>
```

A value written to `TEMP_F` is multiplied by 1.8, gets 32 added and is rounded
to a tenth. The `0x1000` in `val_typ` makes the chain run; `0x0308` is a 64-bit
float. The board has AyMON's chain functions:

| | |
|---|---|
| `ATR.*`, `VAL.*` | scale, limit, round, a curve, count, copy to another attribute |
| `IF.*` | go on with the chain only when a condition holds |
| `TMR.*` | on delay, off delay, pulse, blink |
| `ALM.*`, `STA.*` | alarm levels and what they do to `sta`. With `val_alm_dbd="2"` beside its limits `ALM.onlvl` keeps a level until the value is 2 back inside the limit, so a value that wanders around it is one alarm |
| `CALC.*` | a value computed from other points: sum, average, minimum, maximum, product, logic |
| `FILTER.*` | low-pass, moving average, median |
| `CTRL.*` | a PID or an on / off controller |
| `XDB.*` | read or write an address elsewhere in the project |
| `EVT.*` | timers |

and any function of your script. `TMR.*`, `CALC.*`, `ATR.crv` / `ATR.bar`, `FILTER.*` and `CTRL.*` have
their own page with examples, [11 Function blocks](11_function_blocks.md). AyMON's documentation describes
the others: [Attribute and element functions](https://docs.aymon.ca/docs/reference/04_Attribute_and_Element_Functions/),
[The element tree](https://docs.aymon.ca/docs/01_The_Element_Tree/).

### Connections

A `<con>` element opens a line to something outside the project; `<dev>`, `<bi>` and
`<io>` are the points on it, as on AyMON. A board has these:

| `xdb_fnc` | |
|---|---|
| `[CON.tcp,PRO.modbus]`, `[CON.ser,PRO.modbus]` | the board is a Modbus slave, over the network or a serial line ([Network and MQTT](08_network_mqtt.md)) |
| `[CON.ser,PRO.modbus]` with `con_mod="CLIENT"` | the board is the master of a serial line: it reads and writes the devices on it ([the same page](08_network_mqtt.md#the-board-as-a-modbus-rtu-master)) |
| `[CON.tcp,PRO.mqtt]`, `[CON.tls,PRO.mqtt]` | the board is an RTU of an AyMON fleet, without or with TLS (the same page) |
| `[CON.gpio,PRO.gpio]` | the chip's pins as points |
| `[CON.i2c,PRO.reg]` | an I2C chip that is a list of registers, read without script |
| `[CON.i2c,PRO.raw]`, `[CON.spi,PRO.raw]` | any other I2C or SPI chip: a function of your script talks to it, the points take the answer |

A script can use the same pins and buses without any of this
([Hardware from script](#hardware-from-script)). What the elements add: a point has a
state (`sta` says that the chip does not answer), chains, and a place in a Modbus
block or in an AyMON centre.

**Pins as points.** A button to ground on GPIO7 switches a relay on GPIO15:

```xml
<con id="CN_PIN" xdb_fnc="[CON.gpio,PRO.gpio]" con_host="auto" con_mod="CLIENT" pro_role="MASTER" con_ses="0"
     con_rct="5" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
<dev id="PIN" pro_con="CN_PIN" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<bi id="B_KEY" xdb_fnc="[XDB.evt]" pro_fni="evt" pro="" pro_typ="0x0401"
	    evt="0" evt_typ="0x5204" evt_cfg="0x0002" evt_per="1" evt_fnc="[PRO.pol]"
	    sta="0x0302" sta_typ="0x1142" sta_fnc="[EVT.sta,PRO.sta]">
		<io id="DOOR" pro_adr="7" pro_gpio_bias="up" pro_gpio_inv="1" pro_gpio_deb="20" pro="0" pro_typ="0x1104"
		    pro_fnc="[VAL.put]" val="0" val_typ="0x1104" val_fnc="[main.on_door]" sta="0x0302" sta_typ="0x1142"/>
	</bi>
	<io id="RELAY" pro_fno="out" pro_adr="15" pro_safe="0" pro="0" pro_typ="0x1104"
	    pro_fnc="[PRO.out]" sta="0x0302" sta_typ="0x1142"/>
</dev>
```

```js
function on_door(evt)
{
	evt.flg = evt.flg & (0xFFFFFFFF ^ EVT.FLG_PRO_MSK);     // a command now, no longer the pin's own value
	evt.SetValue("id('RELAY')/@pro", evt.valn);
}
```

`pro_fni="evt"` takes every edge from an interrupt, `pro_fni="in"` reads the block's
pins at each `evt_per`. `pro_gpio_deb` is the debounce in ms, `pro_gpio_inv="1"` makes
a low pin read 1, `pro_safe` is the level at a controlled stop.

The first line of `on_door` matters. An event that began with a value **from** a pin (or
a chip, or a Modbus master) keeps that mark in everything its functions write, and
`PRO.out` sends nothing that came in: it would send a device its own answer back. A
function that turns an input into a command for an output says so by clearing the mark.
A timer's function has none, and needs no such line.

**A chip through a driver.** `pro_onpol` names the function the block calls every
`evt_per`; `exc` is the bus and `exc.unit` the chip's address, so the files in
[drivers/](../drivers/README.md) work as they are. Here a BME280:

```xml
<con id="CN_I2C" xdb_fnc="[CON.i2c,PRO.raw]" con_host="sda=8,scl=9" con_mod="CLIENT" pro_role="MASTER"
     con_ses="0" con_rct="5" pro_tmo="0.5" pro_try="1" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
<dev id="AIR" pro_con="CN_I2C" pro_adr="0x76" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<bi id="B_AIR" xdb_fnc="[XDB.evt]" pro_onpol="main.pol_air(evt, exc);" pro="" pro_typ="0xD418" pro_fnc="[PRO.inp]"
	    evt="0" evt_typ="0x5204" evt_cfg="0x0002" evt_per="1" evt_fnc="[PRO.pol]"
	    sta="0x0302" sta_typ="0x1142" sta_fnc="[EVT.sta,PRO.sta]">
		<io id="TEMP" pro_adr="0" pro="0" pro_typ="0x1308" sta="0x0302" sta_typ="0x1142"/>
		<io id="HUM" pro_adr="2" pro="0" pro_typ="0x1308" sta="0x0302" sta_typ="0x1142"/>
	</bi>
</dev>
```

```js
var v = {};
var ready = 0;
function pol_air(evt, exc)
{
	if (!ready) ready = bme.begin(exc, exc.unit, v);
	if (ready && bme.read(exc, exc.unit, v)) exc.result([v.t, v.p, v.h]);
}
```

`exc.result([..])` is the block's value and an `<io>`'s `pro_adr` its place in that
list. When the chip does not answer, the log says why and the states show it: the
block and its points read `0x0302` (waiting), the device `0x034A` (waiting, with an
alarm). When it answers again the block and the points go back to `0x0303` by
themselves, the device to `0x0343`: it runs, and `0x0040` remains as the mark that it
had an alarm. Writing `0x0303` into its `sta` clears that.

**A chip that is a list of registers** needs no script at all. `PRO.reg` reads a run of
registers into the block, and the points take their bytes, as in a Modbus block. An
MPU6050, its vertical acceleration (g) and its temperature (°C):

```xml
<con id="CN_CHIP" xdb_fnc="[CON.i2c,PRO.reg]" con_host="sda=8,scl=9" con_mod="CLIENT" pro_role="MASTER"
     con_ses="0" con_rct="5" pro_tmo="0.2" pro_try="1" sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]"/>
<dev id="IMU" pro_con="CN_CHIP" pro_adr="0x68" pro_reg_chk="75=68" pro_reg_init="6B==00;~10"
     sta="0x0303" sta_typ="0x1142" sta_fnc="[PRO.sta]">
	<bi id="B_IMU" xdb_fnc="[XDB.evt]" pro_fni="rd" pro_adr="0x3B" pro_len="8" pro="" pro_typ="0xD411" pro_fnc="[PRO.inp]"
	    evt="0" evt_typ="0x5204" evt_cfg="0x0002" evt_per="0.5" evt_fnc="[PRO.pol]"
	    sta="0x0302" sta_typ="0x1142" sta_fnc="[EVT.sta,PRO.sta]">
		<io id="AZ" pro_adr="4" pro="0" pro_typ="0x1202" pro_swp="1" pro_fnc="[VAL.put]"
		    val="0" val_typ="0x1308" val_fnc="[VAL.cnv]" val_cnv_dlt="0.000061035" sta="0x0302" sta_typ="0x1142"/>
		<io id="CHIP_T" pro_adr="6" pro="0" pro_typ="0x1202" pro_swp="1" pro_fnc="[VAL.put]"
		    val="0" val_typ="0x1308" val_fnc="[VAL.cnv]" val_cnv_dlt="0.0029412" val_cnv_ofs="36.53" sta="0x0302" sta_typ="0x1142"/>
	</bi>
</dev>
```

| Field | On | Meaning |
|---|---|---|
| `pro_reg_chk` | `<dev>` | `75=68`: this register must read this value, else the chip is refused: another one sits at that address |
| `pro_reg_init` | `<dev>` | `6B==00;~10`: writes, `~ms` a wait. It runs when the connection opens and after every outage of the chip. With `==` the register is also read back behind every poll: a chip that lost its supply for a moment is set up again. A plain `=` only writes |
| `pro_adr`, `pro_len` | `<bi>` | the first register, and how many. An `<io>`'s `pro_adr` is its byte in them, `pro_swp="1"` = high byte first |
| `pro_fno="wr"` | `<io>` | a register to write: `pro_adr` its number, `pro_len` its bytes, `pro_fnc="[PRO.outc]"` when nothing reads it back |

Three things about `pro_reg_init`:

- Watch one register with `==`: one that is written early in the list, and whose value
  differs from what the chip has when it gets its supply.
- When the chip's first value after the set-up is not right yet, end the list with a
  wait. An NAU7802 at 10 samples a second starts with a full-scale value; with `;~450`
  at the end its first value is right.
- The script and the other connections stand still during the waits.

`con_host` holds the bus' pins: `sda=8,scl=9[,hz=100000]` for I2C,
`sclk=36,mosi=35[,miso=37]` for SPI, where a `<dev>`'s `pro_adr` is the chip select's
pin. A project that loads the [board map](../boards/README.md) (`BOARD.load()` in its
`init`) may name the map's line instead, `con_host="BUS0"`: the same project then runs
on another kit with that kit's `board.xml`. AyMON's guide [Pins and buses](https://docs.aymon.ca/docs/09_Pins_and_Buses/) has
the rest of the fields; a board leaves out counters, encoders, PWM and servos there
(`PWM.open` does those from a script).

### What the board refuses

At load, with one line per element:

- an element other than `<xdb>`, `<config>`, `<data>`, `<script>`, `<var>`,
  `<tvar>`, `<tio>`, `<con>`, `<dev>`, `<bi>`, `<io>`, and a `<list>` with its
  `<item>` lines under `<config>` (the table `ATR.map` reads);
- a function in a chain that the board does not have;
- a connection that is not in the table above, or a setting of it the chip cannot do;
- `his_*` (history), `xdb_acl`, `xdb_wri`, `xdb_dur`, `alm_adr`, `evt_thr`.

`desc` is accepted and not kept (it saves memory).

## The board map: `board.xml`

The board map names the board's pins and buses, so that `main.js` does not
hold pin numbers. The same `main.js` then runs on another kit with that kit's
`board.xml`; the kits in [boards/](../boards/) each have one.

```xml
<board id="MYKIT">
	<gpio id="LED"   pin="15" dir="out" init="0"/>
	<gpio id="KEY"   pin="0"  dir="in"  pull="up"/>
	<i2c  id="BUS0"  sda="33" scl="35" hz="100000"/>
	<uart id="RS485" tx="17" rx="18" de="16" baud="19200"/>
</board>
```

The board reads it only when the project asks, with `BOARD.load()` (in
`init`); it answers the number of lines. After that every `open` takes a line's
id instead of its settings:

```js
var led = GPIO.open("LED");
var bus = I2C.open("BUS0");
```

| Line | Settings (`*` = required) |
|---|---|
| `<gpio>` | `pin`*, `dir` (`in`, `out`, `od`), `init` (`0`, `1`), `pull` (`up`, `down`, `off`) |
| `<i2c>` | `sda`*, `scl`*, `hz`, `port`, `pullup` |
| `<spi>` | `sclk`*, `mosi`*, `miso`, `cs`, `host`, `hz`, `mode`, `lsb` |
| `<adc>` | `pin`*, `atten` (`0`, `2.5`, `6`, `12` dB) |
| `<uart>` | `tx`*, `rx`*, `de` (RS-485 driver enable), `port`, `baud`, `bits`, `parity`, `stop`, `buf`, `loop` |
| `<pwm>` | `pin`*, `hz`, `duty` |
| `<eth>` | `sclk`*, `mosi`*, `miso`*, `cs`*, `host`, `hz`, `ip`*, `mask`, `gw`, `dns` — a W5500 module, see [Network](08_network_mqtt.md#wired-ethernet-w5500) |

Rules the board checks, each refusal naming the file and the line:

- every line has an `id`: 1 to 31 letters, digits and `_`, not starting with
  a digit, not a pin name like `GPIO15`, and different from every other line's;
- a pin is a GPIO number the chip has, and appears **once** in the whole map;
- a setting a line of that kind does not have is refused;
- the file is at most 16 KB, a line at most 16 attributes, a value at most
  127 characters.

A line may carry `sim="..."`: what a PC simulator opens in place of the part.
The board never reads it.

`BOARD.info()` gives the map as JSON; `board` on the console prints it.

## Hardware from script

| Scope | Opens | The object's functions |
|---|---|---|
| `GPIO.open(pin[, "in" \| "out" \| "od"[, {pull, init}]])` | one line | `get()`, `set(v)`, `err`, `close()` |
| `I2C.open({sda, scl[, hz, port, pullup]})` | an I2C controller | `wr(a, bytes)`, `rd(a, n)`, `wrrd(a, bytes, n)`, `scan()`, `err`, `close()` |
| `SPI.open({sclk, mosi[, miso, host, hz, mode, lsb]})` | an SPI controller | `xfer(cs, bytes)`, `wr(cs, bytes)`, `rd(cs, n)`, `wrrd(cs, bytes, n)`, `err`, `close()`; `cs` is the chip select's GPIO |
| `PWM.open(pin[, {hz, duty}])` | a PWM output | `duty(pct)`, `us(width)`, `hz(f)`, `get()`, `close()` |
| `ADC.open(pin[, {atten}])` | an analog input | `read()`, `mv()`, `close()` |
| `UART.open({tx, rx[, port, baud, bits, parity, stop, de, buf, loop]})` | a serial port | `write(bytes)`, `print(text)`, `read(n[, ms])`, `text(n[, ms])`, `avail()`, `close()` |
| `CHIP.temp()` | — | the chip's own temperature sensor, degrees C, one decimal: the die, a few degrees above the room. Every S2 and S3 has one; a chip without one refuses with the reason |
| `LED.rgb(pin, r, g, b)` | one WS2812 RGB LED | `pin` = a GPIO number, `"GPIO48"`, or a `<gpio>` line's id (`LED.rgb("RGB", 0, 0, 40)`); each colour 0 to 255; answers 0; the pin stays the LED's until a restart |

On a release image GPIO19 and GPIO20 are the chip's USB, where the console runs:
`GPIO.open`, `LED.rgb` and the other `open`s refuse them (`.. is the USB
console's (D- / D+)`).

Each `open` also takes a board map line's id. A pin is held by the object that
opened it; a second `open` of the same pin is refused until the first object is
closed. A closed output keeps its level. `help GPIO` (and so on) on the console
prints the exact forms.

The chip has two I2C controllers, and each drives one bus. `port` says which one: `0`
(when nothing is said), `1`, or `-1` for whichever is free. A second bus, opened by the
script or by a `<con>`, needs `port="1"` in its line; without it the board refuses the
bus: `the port is open: close the other bus`.

A bus call that fails answers `null` and keeps its reason in the object's
`err`; later calls on that object answer `null` too, until the script clears it
with `b.err = ""`. One check after a series of calls is enough.

These are the same objects AyMON offers on a Raspberry Pi, so a driver written
for them runs on both ([Drivers](06_drivers.md)).
