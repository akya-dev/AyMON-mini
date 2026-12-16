// 02_chip_temp: the chip's own temperature, every 5 seconds, into the log and to an MQTT broker.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// CHIP.temp() reads the ESP32-S2's or -S3's own temperature sensor, in degrees C with one decimal. It is the chip's
// temperature, not the room's: the chip warms itself a few degrees.
// The value goes to the topic aymonmini/<pro_cid>/chip_temp, retained, through the <con> CN_MQ of main.xml. Without
// a broker, take that <con> out of main.xml: the log lines still come.

var CN = "CN_MQ";
var g_topic = "";                       // "" = main.xml has no CN_MQ: the log only

function start(evt)
{
	var cid = evt.GetValue("id('CN_MQ')/@pro_cid");
	if (cid != undefined) g_topic = "aymonmini/" + cid + "/chip_temp";
	evt.Log(5, "chip_temp: every 5 s" + (g_topic != "" ? ", to " + g_topic : ", log only (no CN_MQ)"));
}

// the timer T_READ of main.xml
function read(evt)
{
	var t = CHIP.temp();
	evt.SetValue("id('TEMP')/@val", t);
	evt.Log(5, "chip_temp: " + t + " C");
	// QoS 0, retained: a subscriber that comes later gets the last value at once. While the broker is away the
	// message is dropped (QoS 0) and the next one goes when the link is back.
	if (g_topic != "") MQTT.publish(CN, g_topic, t, 0, 1);
	return 0;
}
