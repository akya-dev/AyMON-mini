// BH1750FVI (ROHM): ambient light in lux, on I2C at 0x23 (ADDR low) or 0x5C (ADDR high).
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// Connection: VCC 2.4..3.6 V (modules with a regulator take 5 V), GND, SDA, SCL, ADDR; pull-ups 4.7..10 kOhm on SDA
//   and SCL (most modules carry them). 100 kHz or 400 kHz.
// Use: a generic driver -- every function takes the bus first and the chip's address second, so the same file serves
//   - main.js on an AyMONmini board or on AyMON (a Pi):  var b = I2C.open(..); bh.read(b, 0x23, v)
//   - a PRO.raw hook, on a board or on AyMON:             bh.read(exc, exc.unit, v)
// XML: main.xml loads it as a module, <script id="bh" xdb_fnc="[SCR.prs]" src="%DB%/lib/bh1750.js" language="JScript"/>.
//   A PRO.raw hook feeds a point by itself: <con xdb_fnc="[CON.i2c,PRO.raw]" con_host="sda=8,scl=9"> on a board
//   (con_host="/dev/i2c-1" on a Pi) <dev pro_adr="0x23">
//   <bi pro_onpol="main.bh_pol(evt, exc);" pro_typ="0xD418"> + <io pro_adr="0"> (lux).
// Source: BH1750FVI datasheet (ROHM, 2011.11 Rev.D): instruction set, measurement times, MTreg, lux = count / 1.2.
// Status:  tested-on-model
// Tested:  2026-12-25, AyMONmini 4.4.6.953, chip model in AyMONmini's PC simulator
//
//   bh.begin(b, a, v[, o])  power down, power on, MTreg, the mode -> 1, or 0 (b.err)
//                           o = {mode: "h" (1 lx) | "h2" (0.5 lx) | "l" (4 lx), default h;
//                                mt: 31..254, the measurement time register (69 = the datasheet's 1.2 count per lux);
//                                once: 1 = a one-time measurement at every read, the chip powers down after it}
//   bh.read(b, a, v)        -> 1 with v.lux, or 0 (b.err); continuous mode: the last result, without waiting
// v is an object the caller keeps ({}); begin keeps the settings in it, read writes into it and allocates nothing.
// The chip has no identity register: a missing chip shows as a bus call without an answer.
// A bus call that fails answers null and keeps its reason in b.err; every later call answers null until b.err = "".

function hx(a) { return "0x" + (a < 16 ? "0" : "") + a.toString(16).toUpperCase(); }

function begin(b, a, v, o)
{
	var m = (o == null || o.mode == null) ? "h" : o.mode;
	var mt = (o == null || o.mt == null) ? 69 : o.mt;
	var c = 0;
	var ms = 0;
	if (m == "h") { c = 0x10; ms = 180; }                       // the datasheet's maximum times at MTreg 69
	else if (m == "h2") { c = 0x11; ms = 180; }
	else if (m == "l") { c = 0x13; ms = 24; }
	else { b.err = "BH1750 " + hx(a) + ": mode '" + m + "' -- h, h2 or l"; return 0; }
	if (mt < 31 || mt > 254) { b.err = "BH1750 " + hx(a) + ": mt " + mt + " -- 31 .. 254"; return 0; }
	v.once = (o != null && o.once) ? 1 : 0;
	v.mode = v.once ? c + 0x10 : c;                             // one time H / H2 / L = 0x20 / 0x21 / 0x23
	v.mt = mt;
	v.div = (m == "h2" ? 2.4 : 1.2) * mt / 69;                  // counts per lux
	v.ms = Math.floor((ms * mt + 68) / 69);
	v.lux = 0.0;
	if (b.wr(a, [0x00]) == null) return 0;                      // power down: ends a mode an earlier begin left running
	if (b.wr(a, [0x01]) == null) return 0;                      // power on
	if (b.wr(a, [0x40 | (mt >> 5)]) == null) return 0;          // MTreg, bits 7..5
	if (b.wr(a, [0x60 | (mt & 0x1F)]) == null) return 0;        // MTreg, bits 4..0
	if (v.once) return 1;
	if (b.wr(a, [v.mode]) == null) return 0;                    // continuous: the first result after one measurement time
	Time.SleepMs(v.ms);
	return 1;
}

function read(b, a, v)
{
	if (v.mode == null) { b.err = "BH1750 " + hx(a) + ": read before begin"; return 0; }
	if (v.once) {
		if (b.wr(a, [v.mode]) == null) return 0;
		Time.SleepMs(v.ms);
	}
	var d = b.rd(a, 2);
	if (d == null) return 0;
	v.lux = 1.0 * ((d[0] << 8) | d[1]) / v.div;
	return 1;
}
