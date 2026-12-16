// 06_w5500: the board on a wired network through a W5500 module, with a Modbus TCP slave on it (main.xml).
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// NET.eth opens the W5500 in init, before any connection: a <con> that listens finds it then. Its settings (pins,
// address) are the line ETH of the kit's board.xml. The W5500 has a fixed address and no DNS server: a <con> that
// dials out names an IP address.

var g_eth = "";                         // NET.eth()'s last text: a change is logged

function init(evt)
{
	BOARD.load();
	if (NET.eth("ETH") != 1) {
		evt.Log(3, "w5500: not opened (the reason is in the line above)");
		return 0;
	}
	g_eth = "" + NET.eth();
	evt.Log(5, "w5500: " + g_eth);
	return 0;
}

// the timer T_READ of main.xml, every 2 s
function read(evt)
{
	var e = "" + NET.eth();
	if (e != g_eth) evt.Log(5, "w5500: " + (e != "" ? e : "not open"));
	g_eth = e;
	evt.SetValue("id('TEMP_X10')/@pro", 0 + Math.floor(CHIP.temp() * 10 + 0.5));
	return 0;
}
