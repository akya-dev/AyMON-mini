// 04_modbus_slave: the board's values for a Modbus TCP master (a SCADA, a PLC, AyMON). main.xml has the registers.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// The value of a point IS its pro attribute: writing it here means the next master that asks gets it. A master's
// write runs the point's pro_fnc, where evt.valn is the value it wrote.
// The LED and the button come from the kit's board.xml (lines RGB or LED, and KEY), so the same files run on
// every kit.

var g_led = null;                       // a plain LED's GPIO object
var g_on = 1;                           // the level that lights a plain LED
var g_rgb = false;                      // an RGB LED on the line RGB
var g_key = null;                       // the BOOT button
var g_ready = false;                    // start ran: a point's chain that runs before is the load's, not a master's

// the kit's LED, from the board map: what it is, as text for the log
function led_open()
{
	var m = BOARD.info();
	if (m == null) return "none: there is no board.xml";
	for (var i = 0; i < m.lines.length; i++) {
		var l = m.lines[i];
		if (l.id == "RGB") {
			g_rgb = true;
			return "an RGB LED on GPIO" + l.pin;
		}
		if (l.id == "LED") {
			g_on = (l.init == "1") ? 0 : 1;
			g_led = GPIO.open("LED");
			return "an LED on GPIO" + l.pin;
		}
	}
	return "none: board.xml has no line LED or RGB";
}

// on = 1 lights the LED (an RGB LED in green), on = 0 puts it out
function led(on)
{
	if (g_rgb) LED.rgb("RGB", 0, on ? 32 : 0, 0);
	else if (g_led) g_led.set(on ? g_on : 1 - g_on);
}

function init(evt)
{
	BOARD.load();
	evt.Log(5, "slave: the LED is " + led_open());
	g_key = GPIO.open("KEY");
	led(0);
}

function start(evt)
{
	g_ready = true;
}

// the timer T_READ of main.xml, every second
function read(evt)
{
	var t = CHIP.temp();
	evt.SetValue("id('TEMP_X10')/@pro", 0 + Math.floor(t * 10 + 0.5));
	if (g_key) evt.SetValue("id('KEY_IN')/@pro", g_key.get() ? 0 : 1);      // the button pulls its pin low
	return 0;
}

// coil 0, written by a master
function on_led(evt)
{
	led(evt.valn ? 1 : 0);
	if (g_ready) evt.Log(5, "slave: a master set the LED " + (evt.valn ? "on" : "off"));
	return 0;
}

// holding register 0, written by a master
function on_setpoint(evt)
{
	if (g_ready) evt.Log(5, "slave: a master wrote the set point " + evt.valn);
	return 0;
}
