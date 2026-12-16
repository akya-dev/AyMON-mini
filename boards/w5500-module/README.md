<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# W5500 Ethernet module

A WIZnet W5500 module (an RJ45 jack on a small board) gives any ESP32-S2 or ESP32-S3 kit a wired network. The kit
keeps its own image: the wiring is one line in the kit's board map.

**Status:** Not run on these kits yet; a W5500 was tested with AyMONmini on another board, AyMONmini 4.4.6.

## Wiring

| W5500 module | ESP32-S3-DevKitC-1 | LOLIN S2 Mini | XIAO ESP32S3 | any ESP32-S3 |
|---|---|---|---|---|
| SCLK (SCK) | GPIO12 | GPIO7 | D8 = GPIO7 | GPIO12 |
| MOSI (MI on some modules) | GPIO11 | GPIO11 | D10 = GPIO9 | GPIO11 |
| MISO (MO on some modules) | GPIO13 | GPIO9 | D9 = GPIO8 | GPIO13 |
| CS (SCS, SS) | GPIO10 | GPIO12 | D3 = GPIO4 | GPIO10 |
| 3V3 (VCC) | 3V3 | 3V3 | 3V3 | 3.3 V |
| GND | GND | GND | GND | GND |
| RST, INT | not needed | not needed | not needed | not needed |

These are the kits' default SPI pins (the XIAO's chip select moved to D3: its own SS, D7, is the console's UART0).
Any four free GPIOs work: write the ones you wired into the line.

Power the module from **3.3 V**. A module with a 5 V pin has its own regulator: feed 5 V to that pin and leave
its 3V3 pin unconnected. The W5500 draws up to about 150 mA; a kit's 3.3 V regulator gives it, a long thin wire
may not.

## The line

Each kit's `board.xml` holds the line already, commented. Take the comment marks away and give the board its
address:

```xml
<eth id="ETH" sclk="12" mosi="11" miso="13" cs="10" ip="192.168.1.50" mask="255.255.255.0" gw="192.168.1.1"/>
```

| Setting | Meaning |
|---|---|
| `sclk`, `mosi`, `miso`, `cs` | the GPIOs you wired |
| `ip` | the board's fixed address on your network (pick one outside your router's DHCP range) |
| `mask`, `gw` | the network's mask (255.255.255.0) and its router (0.0.0.0 = none) |
| `dns` | one or two DNS servers, `"192.168.1.1"` or `"192.168.1.1,1.1.1.1"` (often the router): host names in `con_host` and the time of day work only with it |
| `host` | the chip's SPI host, 2 or 3 (2) |
| `hz` | the SPI clock (18000000); lower it (8000000) on long wires |

[board.xml](board.xml) here is the same line alone: a complete map for a project that opens nothing but the
network.

The project opens it with `BOARD.load(); NET.eth("ETH");` in `init`, before any connection:
[06_w5500](../../examples/06_w5500/). A `<con>` that listens (`con_host=""`) then listens on the W5500; one that
dials out names an IP address, or a host name when the line has `dns`.

In 4.4.6 a board uses one network at a time: a W5500 or Wi-Fi, not both.

## Sources

- WIZnet W5500 datasheet: the SPI pins, 3.3 V supply, eight sockets.
- Arduino-ESP32 `pins_arduino.h` of each kit (variants `esp32s3`, `lolin_s2_mini`, `XIAO_ESP32S3`): the default
  SPI pins.
