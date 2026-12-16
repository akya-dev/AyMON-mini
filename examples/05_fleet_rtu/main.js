// 05_fleet_rtu: the board as an RTU of an AyMON centre. main.xml has the connection and the points; the board
// publishes them, describes them and takes the centre's writes by itself. This script only fills the values and
// drives the LED.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin

var g_led = null;                       // a plain LED's GPIO object
var g_on = 1;                           // the level that lights a plain LED
var g_rgb = false;                      // an RGB LED on the line RGB
var g_key = null;                       // the BOOT button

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

// on = 1 lights the LED (an RGB LED in blue), on = 0 puts it out
function led(on)
{
	if (g_rgb) LED.rgb("RGB", 0, 0, on ? 32 : 0);
	else if (g_led) g_led.set(on ? g_on : 1 - g_on);
}

function init(evt)
{
	BOARD.load();
	evt.Log(5, "rtu: the LED is " + led_open());
	g_key = GPIO.open("KEY");
	led(0);
}

// the timer T_READ of main.xml, every 2 s: a value stored is a value published
function read(evt)
{
	evt.SetValue("id('AI1')/@pro", CHIP.temp());
	if (g_key) evt.SetValue("id('DI0')/@pro", g_key.get() ? 0 : 1);         // the button pulls its pin low
	return 0;
}

// DO0's chain: the centre wrote it (or the project's load gave it its first value)
function on_do(evt)
{
	led(evt.valn ? 1 : 0);
	evt.Log(5, "rtu: DO0 = " + evt.valn);
	return 0;
}
