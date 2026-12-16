// 01_blink: the kit's LED blinks, every half second. An RGB LED (a WS2812) goes red, green, blue in turn.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// The same main.js runs on every kit: what the LED is comes from the kit's board.xml.
//   <gpio id="RGB" pin="48"/>                     an RGB LED (WS2812): LED.rgb("RGB", r, g, b)
//   <gpio id="LED" pin="15" dir="out" init="0"/>  a plain LED: GPIO.open("LED"); init is its off level

var g_led = null;                       // a plain LED's GPIO object
var g_on = 1;                           // the level that lights a plain LED
var g_rgb = false;                      // an RGB LED on the line RGB
var g_n = 0;                            // blinks so far
var COLOURS = [[32, 0, 0], [0, 32, 0], [0, 0, 32]];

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

// on = 1 lights the LED (an RGB LED in the colour c = [r, g, b]), on = 0 puts it out
function led(on, c)
{
	if (g_rgb) {
		if (on) LED.rgb("RGB", c[0], c[1], c[2]);
		else LED.rgb("RGB", 0, 0, 0);
	}
	else if (g_led) g_led.set(on ? g_on : 1 - g_on);
}

function init(evt)
{
	BOARD.load();
	evt.Log(5, "blink: the LED is " + led_open());
}

// the timer T_BLINK of main.xml, every 0.5 s
function blink(evt)
{
	g_n++;
	led(g_n & 1, COLOURS[(g_n >> 1) % 3]);
	return 0;
}
