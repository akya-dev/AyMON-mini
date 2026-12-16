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
the same functions in chains. What the board does not have (web pages, SQL,
history, clustering ..) is refused at load with a line that names the element.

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

A `main.js` alone has no timers: it runs once. For anything that repeats, the
project needs a `main.xml`.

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
| `evt_fnc` | what runs at each firing: a chain such as `[main.read]` |
| `xdb_fnc="[XDB.evt]"`, `sta_fnc="[EVT.sta]"` | make the element a timer and let `sta` switch it on and off |

Without `0x4000` the first firing comes one period after the start.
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
float. The board has AyMON's chain functions — `ATR.*` (scale, limit, round,
curve ..), `IF.*`, `TMR.*` (on and off delays, pulses), `ALM.*` (alarm levels),
`EVT.*` — and any script function. AyMON's reference describes them:
[Attribute and element functions](https://docs.aymon.ca/docs/reference/04_Attribute_and_Element_Functions/),
[The element tree](https://docs.aymon.ca/docs/01_The_Element_Tree/).

### Connections

`<con>`, `<dev>`, `<bi>` and `<io>` elements make the board a Modbus TCP slave
or an MQTT client, as on AyMON; [Network and MQTT](08_network_mqtt.md) shows
them. An I2C chip that is only a list of registers can also be read without
script, as `[CON.i2c,PRO.reg]`.

### What the board refuses

At load, with one line per element:

- an element other than `<xdb>`, `<config>`, `<data>`, `<script>`, `<var>`,
  `<tvar>`, `<tio>`, `<con>`, `<dev>`, `<bi>` and `<io>`;
- a function in a chain that the board does not have;
- `xdb_acl`, `xdb_wri`, `xdb_dur`, `alm_adr`, `evt_thr`.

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

A bus call that fails answers `null` and keeps its reason in the object's
`err`; later calls on that object answer `null` too, until the script clears it
with `b.err = ""`. One check after a series of calls is enough.

These are the same objects AyMON offers on a Raspberry Pi, so a driver written
for them runs on both ([Drivers](06_drivers.md)).
