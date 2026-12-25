// SHT30 / SHT31 / SHT35 (Sensirion): temperature and relative humidity, on I2C at 0x44 (ADDR low) or 0x45 (ADDR high).
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// Connection: VDD 2.15..5.5 V, GND, SDA, SCL, ADDR (to GND or VDD); pull-ups 4.7..10 kOhm to VDD on SDA and SCL
//   (most modules carry them). nRESET and ALERT may stay open. 100 kHz or 400 kHz (up to 1 MHz).
// Use: a generic driver -- every function takes the bus first and the chip's address second, so the same file serves
//   - main.js on an AyMONmini board or on AyMON (a Pi):  var b = I2C.open(..); sht.read(b, 0x44, v)
//   - a PRO.raw hook, on a board or on AyMON:             sht.read(exc, exc.unit, v)
// XML: main.xml loads it as a module, <script id="sht" xdb_fnc="[SCR.prs]" src="%DB%/lib/sht3x.js" language="JScript"/>.
//   A PRO.raw hook feeds points by itself: <con xdb_fnc="[CON.i2c,PRO.raw]" con_host="sda=8,scl=9"> on a board
//   (con_host="/dev/i2c-1" on a Pi) <dev pro_adr="0x44">
//   <bi pro_onpol="main.sht_pol(evt, exc);" pro_typ="0xD418"> + <io pro_adr="0"> (t) <io pro_adr="1"> (h).
// Source: SHT3x-DIS datasheet (Sensirion, version 7, 2022): single shot without clock stretching (0x2400 / 0x240B /
//   0x2416), soft reset 0x30A2, status 0xF32D, the conversion, CRC-8 0x31 start 0xFF.
// Status:  tested-on-model
// Tested:  2026-12-25, AyMONmini 4.4.6.953, chip model in AyMONmini's PC simulator
//
//   sht.begin(b, a, v[, o])  soft reset, reads the status word (CRC checked) -> 1, or 0 (b.err)
//                            o = {rep: "high" | "medium" | "low" (high)}: the repeatability (and the time) of a reading
//   sht.read(b, a, v)        one measurement -> 1 with v.t (degrees C) and v.h (%RH), or 0 (b.err)
// v is an object the caller keeps ({}); begin keeps the settings in it, read writes into it and allocates nothing.
// A bus call that fails answers null and keeps its reason in b.err; every later call answers null until b.err = "".
// This driver writes b.err itself when the chip answers but is wrong (a CRC that does not match).

function hx(a) { return "0x" + (a < 16 ? "0" : "") + a.toString(16).toUpperCase(); }

function who(a) { return "SHT3x " + hx(a); }

// CRC-8 of d[i] and d[i + 1]: polynomial 0x31, start 0xFF
function crc8(d, i)
{
	var c = 0xFF;
	for (var j = i; j < i + 2; j++) {
		c = c ^ d[j];
		for (var k = 0; k < 8; k++) c = (c & 0x80) ? ((c << 1) ^ 0x31) & 0xFF : (c << 1) & 0xFF;
	}
	return c;
}

// the word at d[i], d[i + 1] whose CRC is d[i + 2]; -1 = the CRC does not match (b.err says which)
function word(b, a, d, i, what)
{
	var c = crc8(d, i);
	if (c != d[i + 2]) { b.err = who(a) + ": " + what + " CRC " + hx(d[i + 2]) + ", computed " + hx(c); return -1; }
	return (d[i] << 8) | d[i + 1];
}

function begin(b, a, v, o)
{
	var rep = (o == null || o.rep == null) ? "high" : o.rep;
	if (rep == "high") { v.lsb = 0x00; v.ms = 16; }
	else if (rep == "medium") { v.lsb = 0x0B; v.ms = 7; }
	else if (rep == "low") { v.lsb = 0x16; v.ms = 5; }
	else { b.err = who(a) + ": rep '" + rep + "' -- high, medium or low"; return 0; }
	if (b.wr(a, [0x30, 0xA2]) == null) return 0;               // soft reset
	Time.SleepMs(2);
	if (b.wr(a, [0xF3, 0x2D]) == null) return 0;               // the status word
	var d = b.rd(a, 3);
	if (d == null) return 0;
	var s = word(b, a, d, 0, "status");
	if (s < 0) return 0;
	v.status = s;
	v.t = 0.0;
	v.h = 0.0;
	return 1;
}

function read(b, a, v)
{
	if (v.ms == null) { b.err = who(a) + ": read before begin"; return 0; }
	if (b.wr(a, [0x24, v.lsb]) == null) return 0;              // single shot, no clock stretching
	Time.SleepMs(v.ms);
	var d = b.rd(a, 6);                                         // the chip does not answer before it is done
	if (d == null) return 0;
	var t = word(b, a, d, 0, "temperature");
	if (t < 0) return 0;
	var h = word(b, a, d, 3, "humidity");
	if (h < 0) return 0;
	v.t = 175.0 * t / 65535 - 45;                               // a float on the left: the division is not an integer one
	v.h = 100.0 * h / 65535;
	return 1;
}
