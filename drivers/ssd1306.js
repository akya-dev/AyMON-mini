// SSD1306 (Solomon Systech): a 128x64 or 128x32 monochrome OLED, on I2C at 0x3C (D/C low) or 0x3D (D/C high).
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// Connection: VCC 3.3 V (modules with a regulator take 5 V), GND, SDA, SCL; pull-ups 4.7..10 kOhm on SDA and SCL (most
//   modules carry them). 400 kHz recommended: a full frame is 1 KB on the wire.
// Use: a generic driver -- the bus functions take the bus first and the chip's address second:
//   var b = I2C.open(..); var d = {}; oled.begin(b, 0x3C, d); oled.text(d, 0, 0, "Hello"); oled.flush(b, 0x3C, d)
//   The same file runs from main.js on an AyMONmini board and on AyMON (a Pi), and from a PRO.raw hook (exc, exc.unit).
// XML: main.xml loads it as a module, <script id="oled" xdb_fnc="[SCR.prs]" src="%DB%/lib/ssd1306.js" language="JScript"/>.
// Source: SSD1306 datasheet (Solomon Systech, Rev 1.1): I2C control byte (Co, D/C#), command table, horizontal
//   addressing (0x20 0x00, 0x21, 0x22), the charge pump (0x8D 0x14, application note); the 5x7 font is the common
//   public one (column bytes, bit 0 at the top).
// Status:  tested-on-model
// Tested:  2026-12-15, AyMONmini 4.4.6 (build 905), chip model in AyMONmini's PC simulator
//
//   oled.begin(b, a, d[, o])  the init sequence, a cleared screen -> 1, or 0 (b.err); o = {h: 64 | 32 (64)}
//   oled.clear(d)             every pixel off (in d; the screen changes at flush)
//   oled.pixel(d, x, y[, on]) one pixel, on = 1 (default) or 0; outside the screen = nothing
//   oled.text(d, x, y, s)     s in the 5x7 font, 6 pixels a character, any x and y; -> the x after the text
//                             (characters outside 32..126 show as '?')
//   oled.flush(b, a, d)       the frame to the display -> 1, or 0 (b.err)
// d is an object the caller keeps ({}). The frame lives in d.fb: 128 numbers, one per column, bit y = pixel (x, y)
// (a 64-bit number holds a whole column); d.buf is the one array a flush sends from. Nothing is allocated per call.
// A bus call that fails answers null and keeps its reason in b.err; every later call answers null until b.err = "".

var CHUNK = 32;         // data bytes per bus write in a flush

// ' ' .. '~': 5 column bytes a character, bit 0 = the top row
var FONT =
	"0000000000" + "00005F0000" + "0007000700" + "147F147F14" +    //   ! " #
	"242A7F2A12" + "2313086462" + "3649552250" + "0005030000" +    // $ % & '
	"001C224100" + "0041221C00" + "082A1C2A08" + "08083E0808" +    // ( ) * +
	"0050300000" + "0808080808" + "0060600000" + "2010080402" +    // , - . /
	"3E5149453E" + "00427F4000" + "4261514946" + "2141454B31" +    // 0 1 2 3
	"1814127F10" + "2745454539" + "3C4A494930" + "0171090503" +    // 4 5 6 7
	"3649494936" + "064949291E" + "0036360000" + "0056360000" +    // 8 9 : ;
	"0814224100" + "1414141414" + "0041221408" + "0201510906" +    // < = > ?
	"324979413E" + "7E1111117E" + "7F49494936" + "3E41414122" +    // @ A B C
	"7F4141221C" + "7F49494941" + "7F09090901" + "3E4149497A" +    // D E F G
	"7F0808087F" + "00417F4100" + "2040413F01" + "7F08142241" +    // H I J K
	"7F40404040" + "7F020C027F" + "7F0408107F" + "3E4141413E" +    // L M N O
	"7F09090906" + "3E4151215E" + "7F09192946" + "4649494931" +    // P Q R S
	"01017F0101" + "3F4040403F" + "1F2040201F" + "3F4038403F" +    // T U V W
	"6314081463" + "0708700807" + "6151494543" + "007F414100" +    // X Y Z [
	"0204081020" + "0041417F00" + "0402010204" + "4040404040" +    // \ ] ^ _
	"0001020400" + "2054545478" + "7F48444438" + "3844444420" +    // ` a b c
	"384444487F" + "3854545418" + "087E090102" + "0C5252523E" +    // d e f g
	"7F08040478" + "00447D4000" + "2040443D00" + "7F10284400" +    // h i j k
	"00417F4000" + "7C04180478" + "7C08040478" + "3844444438" +    // l m n o
	"7C14141408" + "081414187C" + "7C08040408" + "4854545420" +    // p q r s
	"043F444020" + "3C4040207C" + "1C2040201C" + "3C4030403C" +    // t u v w
	"4428102844" + "0C5050503C" + "4464544C44" + "0008364100" +    // x y z {
	"00007F0000" + "0041360800" + "0201020402";                    // | } ~

function hx(a) { return "0x" + (a < 16 ? "0" : "") + a.toString(16).toUpperCase(); }

function hv(c) { return c <= 57 ? c - 48 : c - 55; }          // one hex digit (0-9, A-F) of FONT

function begin(b, a, d, o)
{
	var h = (o == null || o.h == null) ? 64 : o.h;
	if (h != 64 && h != 32) { b.err = "SSD1306 " + hx(a) + ": h " + h + " -- 64 or 32"; return 0; }
	d.h = h;
	d.fb = [];
	for (var x = 0; x < 128; x++) d.fb.push(0);
	d.buf = [0x40];
	for (var i = 0; i < CHUNK; i++) d.buf.push(0);
	if (b.wr(a, [0x00,                                          // a command stream follows
		0xAE,                                                   // display off
		0xD5, 0x80,                                             // clock divide / oscillator
		0xA8, h - 1,                                            // multiplex ratio: the panel's rows
		0xD3, 0x00,                                             // display offset
		0x40,                                                   // start line 0
		0x8D, 0x14,                                             // charge pump on
		0x20, 0x00,                                             // horizontal addressing
		0xA1,                                                   // column 127 on SEG0 (the modules' orientation)
		0xC8,                                                   // COM scan from COM[N-1]
		0xDA, h == 64 ? 0x12 : 0x02,                            // COM pins: alternative for 64 rows, sequential for 32
		0x81, h == 64 ? 0xCF : 0x8F,                            // contrast
		0xD9, 0xF1,                                             // pre-charge
		0xDB, 0x40,                                             // VCOMH
		0xA4,                                                   // show the RAM
		0xA6,                                                   // not inverted
		0x2E,                                                   // no scrolling
		0xAF]) == null) return 0;                               // display on
	return flush(b, a, d);
}

function clear(d)
{
	for (var x = 0; x < 128; x++) d.fb[x] = 0;
}

function pixel(d, x, y, on)
{
	if (x < 0 || x > 127 || y < 0 || y >= d.h) return;
	if (on == null || on) d.fb[x] = d.fb[x] | (1 << y);
	else d.fb[x] = d.fb[x] & ~(1 << y);
}

function text(d, x, y, s)
{
	if (y < 0 || y >= d.h) return x;
	var m = ~(255 << y);                                      // the 8 rows the text covers
	for (var i = 0; i < s.length; i++) {
		var c = s.charCodeAt(i);                                // not s[i]: a character, not its number (from 4.4.6.912)
		if (c < 32 || c > 126) c = 63;                          // '?'
		var f = (c - 32) * 10;
		for (var k = 0; k < 6; k++) {
			var col = x + k;
			if (col < 0 || col > 127) continue;
			var g = k < 5 ? 0 + hv(FONT.charCodeAt(f + 2 * k)) * 16 + hv(FONT.charCodeAt(f + 2 * k + 1)) : 0;   // 64 bits: g << y
			d.fb[col] = (d.fb[col] & m) | (g << y);
		}
		x = x + 6;
	}
	return x;
}

function flush(b, a, d)
{
	var pages = d.h / 8;
	if (b.wr(a, [0x00, 0x21, 0, 127, 0x22, 0, pages - 1]) == null) return 0;   // the whole frame, page by page
	for (var p = 0; p < pages; p++) {
		var sh = 8 * p;
		for (var x0 = 0; x0 < 128; x0 = x0 + CHUNK) {
			for (var i = 0; i < CHUNK; i++) d.buf[i + 1] = (d.fb[x0 + i] >> sh) & 0xFF;
			if (b.wr(a, d.buf) == null) return 0;
		}
	}
	return 1;
}
