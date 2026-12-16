// 03_i2c_sensor: an AHT20 temperature and humidity sensor on the kit's I2C bus, read every 2 seconds.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// The bus is the line BUS0 of the kit's board.xml; the driver is drivers/aht20.js, sent to the board as
// /fs/lib/aht20.js and loaded by main.xml as the module aht. The values go into TEMP and HUM; TEMP's chain
// (val_fnc in main.xml) rounds it to a tenth.

var A = 0x38;                           // the AHT20's address (fixed)
var b = null;                           // the I2C bus
var v = {};                             // the driver's values: v.t (degrees C), v.h (%RH)
var g_ok = 0;                           // 1 once the chip answered aht.begin
var g_err = "";                         // the last error said (a new one is logged, a repeated one is not)

function say(evt, e)
{
	if (e != g_err) evt.Log(3, "AHT20: " + e);
	g_err = e;
}

function init(evt)
{
	BOARD.load();
	b = I2C.open("BUS0");
	if (!b) evt.Log(3, "AHT20: board.xml has no I2C line BUS0");
}

// the timer T_READ of main.xml
function read(evt)
{
	if (!b) return 0;
	if (!g_ok) {
		g_ok = aht.begin(b, A, v);      // again at every turn until the chip answers (wired later, powered later)
		if (!g_ok) {
			say(evt, b.err);
			b.err = "";
			return 0;
		}
	}
	if (aht.read(b, A, v) == 0) {
		say(evt, b.err);
		b.err = "";
		g_ok = 0;
		return 0;
	}
	g_err = "";
	evt.SetValue("id('TEMP')/@val", v.t);
	evt.SetValue("id('HUM')/@val", v.h);
	evt.Log(5, "AHT20: " + evt.GetValue("id('TEMP')/@val") + " C, " + evt.GetValue("id('HUM')/@val") + " %RH");
	return 0;
}
