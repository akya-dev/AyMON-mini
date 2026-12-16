// 07_home_assistant: the board appears in Home Assistant by itself (MQTT discovery): a sensor with the chip's
// temperature and a switch for the kit's LED. Nothing is configured on Home Assistant's side.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// Home Assistant reads a device's description from retained messages on homeassistant/<kind>/<object>/config. The
// board publishes them once its connection is up (QoS 1, retained), and again whenever Home Assistant says it
// came back (homeassistant/status = online). Then: the temperature on aymonmini/<id>/temp every 10 s, the LED's
// state on aymonmini/<id>/led, its commands from aymonmini/<id>/led/set. <id> is pro_cid of the <con> CN_MQ.

var CN = "CN_MQ";
var g_id = "";                          // this board's name: pro_cid
var g_base = "";                        // aymonmini/<id>
var g_said = false;                     // the discovery messages went out since the connection came up
var g_lit = 0;                          // the LED's state, 1 = lit

var g_led = null;                       // a plain LED's GPIO object
var g_on = 1;                           // the level that lights a plain LED
var g_rgb = false;                      // an RGB LED on the line RGB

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

// on = 1 lights the LED (an RGB LED in white), on = 0 puts it out
function led(on)
{
	if (g_rgb) LED.rgb("RGB", on ? 24 : 0, on ? 24 : 0, on ? 24 : 0);
	else if (g_led) g_led.set(on ? g_on : 1 - g_on);
}

function init(evt)
{
	BOARD.load();
	evt.Log(5, "ha: the LED is " + led_open());
	led(0);
}

function start(evt)
{
	g_id = "" + evt.GetValue("id('CN_MQ')/@pro_cid");
	g_base = "aymonmini/" + g_id;
	// a subscription made while the connection is down is kept and sent at every connect
	MQTT.subscribe(CN, "homeassistant/status", "main.ha_status", 1);
	MQTT.subscribe(CN, g_base + "/led/set", "main.on_led", 1);
	return 0;
}

// the connection's state: the low four bits of its sta are 3 (RUNNING) while the broker has it
function up(evt)
{
	return (parseInt("" + evt.GetValue("id('CN_MQ')/@sta")) & 15) == 3;
}

// the discovery messages: one sensor, one switch, the same device
function announce(evt)
{
	var dev = {identifiers: [g_id], name: "AyMONmini " + g_id, model: "AyMONmini"};
	var s = {name: "Chip temperature", unique_id: g_id + "_temp", state_topic: g_base + "/temp",
	         unit_of_measurement: "°C", device_class: "temperature", state_class: "measurement",
	         expire_after: 60, device: dev};
	var w = {name: "LED", unique_id: g_id + "_led", state_topic: g_base + "/led",
	         command_topic: g_base + "/led/set", device: dev};
	var ok = MQTT.publish(CN, "homeassistant/sensor/" + g_id + "_temp/config", JSON.stringify(s), 1, 1);
	ok = MQTT.publish(CN, "homeassistant/switch/" + g_id + "_led/config", JSON.stringify(w), 1, 1) && ok;
	MQTT.publish(CN, g_base + "/led", g_lit ? "ON" : "OFF", 1, 1);
	evt.Log(5, "ha: discovery sent for " + g_id + (ok ? "" : " (no room: again at the next turn)"));
	return ok;
}

// the timer T_STEP of main.xml, every 10 s
function step(evt)
{
	if (!up(evt)) {
		g_said = false;
		return 0;
	}
	if (!g_said) g_said = announce(evt);
	MQTT.publish(CN, g_base + "/temp", CHIP.temp(), 0, 0);
	return 0;
}

// homeassistant/status: Home Assistant (re)started; it asks every device to describe itself again
function ha_status(exc, cid, topic, msg)
{
	if (msg == "online") g_said = announce(exc.evt);
	return 0;
}

// aymonmini/<id>/led/set: the switch, ON or OFF
function on_led(exc, cid, topic, msg)
{
	g_lit = (msg == "ON") ? 1 : 0;
	led(g_lit);
	MQTT.publish(CN, g_base + "/led", g_lit ? "ON" : "OFF", 1, 1);
	exc.evt.Log(5, "ha: LED " + msg);
	return 0;
}
