// BME280 (Bosch Sensortec): temperature, pressure and relative humidity, on I2C at 0x76 (SDO low) or 0x77 (SDO high).
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// Connection: VDD 1.71..3.6 V (modules with a regulator take 5 V), GND, SDA, SCL, SDO (address), CSB to VDD (I2C);
//   pull-ups 4.7..10 kOhm on SDA and SCL (most modules carry them). 100 kHz or 400 kHz.
// Use: a generic driver -- every function takes the bus first and the chip's address second, so the same file serves
//   - main.js on an AyMONmini board or on AyMON (a Pi):  var b = I2C.open(..); bme.read(b, 0x76, v)
//   - a PRO.raw hook, on a board or on AyMON:             bme.read(exc, exc.unit, v)
// XML: main.xml loads it as a module, <script id="bme" xdb_fnc="[SCR.prs]" src="%DB%/lib/bme280.js" language="JScript"/>.
//   A PRO.raw hook feeds points by itself: <con xdb_fnc="[CON.i2c,PRO.raw]" con_host="sda=8,scl=9"> on a board
//   (con_host="/dev/i2c-1" on a Pi) <dev pro_adr="0x76">
//   <bi pro_onpol="main.bme_pol(evt, exc);" pro_typ="0xD418"> + <io pro_adr="0"> (t) <io pro_adr="1"> (p) <io pro_adr="2"> (h).
// Source: BME280 datasheet (Bosch, BST-BME280-DS002): registers, forced mode, the trimming parameters and Bosch's
//   integer compensation (section 4.2.3 and 8.2: 32-bit temperature and humidity, 64-bit pressure).
// Status:  tested-on-model
// Tested:  2026-12-25, AyMONmini 4.4.6.953, chip model in AyMONmini's PC simulator
//
//   bme.begin(b, a, v[, o])  chip id 0x60, soft reset, the trimming parameters into v -> 1, or 0 (b.err)
//                            o = {os: 1 | 2 | 4 | 8 | 16 (1)}: the oversampling of all three values
//   bme.read(b, a, v[, ms])  one forced measurement, waits up to ms (100) -> 1 with v.t (degrees C), v.p (Pa) and
//                            v.h (%RH), or 0 (b.err)
// v is an object the caller keeps ({}); begin keeps the trimming parameters in it, read writes into it and allocates
// nothing of its own. A BMP280 (id 0x58, no humidity) is refused by name.
// A bus call that fails answers null and keeps its reason in b.err; every later call answers null until b.err = "".

var R_CAL1 = 0x88;      // dig_T1 .. dig_P9 (24 bytes), then 0xA1 = dig_H1
var R_ID = 0xD0;        // chip id: 0x60
var R_RESET = 0xE0;     // 0xB6 = soft reset
var R_CAL2 = 0xE1;      // dig_H2 .. dig_H6 (7 bytes)
var R_HUM = 0xF2;       // ctrl_hum: osrs_h; takes effect at the next write of ctrl_meas
var R_STAT = 0xF3;      // status: measuring 0x08, im_update 0x01
var R_MEAS = 0xF4;      // ctrl_meas: osrs_t 7..5, osrs_p 4..2, mode 1..0 (01 = forced)
var R_DATA = 0xF7;      // press 20 bits, temp 20 bits, hum 16 bits, most significant first

function hx(a) { return "0x" + (a < 16 ? "0" : "") + a.toString(16).toUpperCase(); }

function who(a) { return "BME280 " + hx(a); }

// 64-bit numbers from bytes: the compensation must not run in the bytes' 32 bits
function u16(lo, hi) { return 0 + ((hi << 8) | lo); }
function s16(lo, hi) { var x = 0 + ((hi << 8) | lo); return x > 32767 ? x - 65536 : x; }
function s8(x) { var y = 0 + x; return y > 127 ? y - 256 : y; }

function wait_stat(b, a, mask, ms)
{
	var n = 0;
	while (true) {
		var r = b.wrrd(a, [R_STAT], 1);
		if (r == null) return null;
		if ((r[0] & mask) == 0) return 1;
		if (n >= ms) return 0;
		Time.SleepMs(1);
		n = n + 1;
	}
}

function begin(b, a, v, o)
{
	var os = (o == null || o.os == null) ? 1 : o.os;
	var oc = 0;
	if (os == 1) oc = 1; else if (os == 2) oc = 2; else if (os == 4) oc = 3; else if (os == 8) oc = 4; else if (os == 16) oc = 5;
	else { b.err = who(a) + ": os " + os + " -- 1, 2, 4, 8 or 16"; return 0; }
	var r = b.wrrd(a, [R_ID], 1);
	if (r == null) return 0;
	if (r[0] == 0x58) { b.err = who(a) + ": chip id 0x58 is a BMP280 (no humidity)"; return 0; }
	if (r[0] != 0x60) { b.err = who(a) + ": chip id " + hx(r[0]) + ", not 0x60"; return 0; }
	if (b.wr(a, [R_RESET, 0xB6]) == null) return 0;
	Time.SleepMs(2);
	var w = wait_stat(b, a, 0x01, 20);                         // im_update: the trimming parameters copied
	if (w == null) return 0;
	if (w == 0) { b.err = who(a) + ": still copying its trimming parameters after the reset"; return 0; }
	var c = b.wrrd(a, [R_CAL1], 26);
	if (c == null) return 0;
	var e = b.wrrd(a, [R_CAL2], 7);
	if (e == null) return 0;
	v.T1 = u16(c[0], c[1]); v.T2 = s16(c[2], c[3]); v.T3 = s16(c[4], c[5]);
	v.P1 = u16(c[6], c[7]); v.P2 = s16(c[8], c[9]); v.P3 = s16(c[10], c[11]);
	v.P4 = s16(c[12], c[13]); v.P5 = s16(c[14], c[15]); v.P6 = s16(c[16], c[17]);
	v.P7 = s16(c[18], c[19]); v.P8 = s16(c[20], c[21]); v.P9 = s16(c[22], c[23]);
	v.H1 = 0 + c[25];
	v.H2 = s16(e[0], e[1]); v.H3 = 0 + e[2];
	v.H4 = (s8(e[3]) * 16) | (e[4] & 0x0F);
	v.H5 = (s8(e[5]) * 16) | (e[4] >> 4);
	v.H6 = s8(e[6]);
	if (v.P1 == 0) { b.err = who(a) + ": dig_P1 is 0 (no trimming parameters)"; return 0; }
	v.meas = (oc << 5) | (oc << 2) | 0x01;                      // osrs_t, osrs_p, forced
	if (b.wr(a, [R_HUM, oc]) == null) return 0;                 // ctrl_hum before ctrl_meas (datasheet 5.4.3)
	v.t = 0.0;
	v.p = 0.0;
	v.h = 0.0;
	return 1;
}

function read(b, a, v, ms)
{
	if (v.meas == null) { b.err = who(a) + ": read before begin"; return 0; }
	if (ms == null) ms = 100;
	if (b.wr(a, [R_MEAS, v.meas]) == null) return 0;            // one forced measurement
	Time.SleepMs(2);
	var w = wait_stat(b, a, 0x08, ms);
	if (w == null) return 0;
	if (w == 0) { b.err = who(a) + ": still measuring after " + ms + " ms"; return 0; }
	var d = b.wrrd(a, [R_DATA], 8);
	if (d == null) return 0;
	var ap = 0 + ((d[0] << 12) | (d[1] << 4) | (d[2] >> 4));
	var at = 0 + ((d[3] << 12) | (d[4] << 4) | (d[5] >> 4));
	var ah = 0 + ((d[6] << 8) | d[7]);
	if (at == 0x80000 || ap == 0x80000 || ah == 0x8000) { b.err = who(a) + ": a value was skipped (oversampling 0)"; return 0; }

	// temperature: 0.01 degrees C, and t_fine for the other two
	var x1 = (((at >> 3) - (v.T1 << 1)) * v.T2) >> 11;
	var x2 = (((((at >> 4) - v.T1) * ((at >> 4) - v.T1)) >> 12) * v.T3) >> 14;
	var tf = x1 + x2;
	var t = (tf * 5 + 128) >> 8;

	// pressure: Pa * 256 (the 64-bit form)
	var p1 = tf - 128000;
	var p2 = p1 * p1 * v.P6;
	p2 = p2 + ((p1 * v.P5) << 17);
	p2 = p2 + (v.P4 << 35);
	p1 = ((p1 * p1 * v.P3) >> 8) + ((p1 * v.P2) << 12);
	p1 = (((1 << 47) + p1) * v.P1) >> 33;
	var p = 0;
	if (p1 != 0) {
		p = 1048576 - ap;
		p = Math.floor((((p << 31) - p2) * 3125) / p1);
		var p3 = (v.P9 * (p >> 13) * (p >> 13)) >> 25;
		var p4 = (v.P8 * p) >> 19;
		p = ((p + p3 + p4) >> 8) + (v.P7 << 4);
	}

	// humidity: %RH * 1024
	var h = tf - 76800;
	h = (((((ah << 14) - (v.H4 << 20) - (v.H5 * h)) + 16384) >> 15) *
	     (((((((h * v.H6) >> 10) * (((h * v.H3) >> 11) + 32768)) >> 10) + 2097152) * v.H2 + 8192) >> 14));
	h = h - (((((h >> 15) * (h >> 15)) >> 7) * v.H1) >> 4);
	if (h < 0) h = 0;
	if (h > 419430400) h = 419430400;
	h = h >> 12;

	v.t = 1.0 * t / 100;                                        // a float on the left: the division is not an integer one
	v.p = 1.0 * p / 256;
	v.h = 1.0 * h / 1024;
	return 1;
}
