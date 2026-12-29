// 08_modbus_master: a temperature and humidity sensor on an RS-485 line. main.xml has the line, the device, its points.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// No line of this file talks to the sensor: main.xml's block AIR_IR reads it every 2 seconds and gives the values to
// TEMP and HUM. This function only shows them.

function init(evt)
{
	BOARD.load();                       // the line RS485 of the kit's board.xml
}

// the block's chain, after every answer of the sensor
function show(evt)
{
	evt.Log(5, "master: " + evt.GetValue("id('TEMP')/@val") + " C, " + evt.GetValue("id('HUM')/@val") + " %RH");
	return 0;
}
