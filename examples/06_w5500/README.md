<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 06_w5500

A wired network through a W5500 Ethernet module, and a Modbus TCP slave on it: input register 0 holds the chip's
temperature x 10 (signed), unit 1, port 502 of the board's fixed address.

## Wiring and the map

Wire the module as [boards/w5500-module](../../boards/w5500-module/) shows for your kit. In your kit's
`board.xml` the line `ETH` is there, commented: take the comment marks away and write the address the board gets
on your network:

```xml
<eth id="ETH" sclk="12" mosi="11" miso="13" cs="10" ip="192.168.1.50" mask="255.255.255.0" gw="192.168.1.1"/>
```

(the DevKitC-1's pins; each kit's map has its own). The board's address is fixed: choose one outside your
router's DHCP range.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the timer `T_READ`, the slave `CN_SLV` |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` (with `ETH`) | `/fs/board.xml` |

## What happens

`init` loads the map and opens the W5500 with `NET.eth("ETH")`, before any connection, so the slave listens on
it (`con_host=""`). The log says:

```
LOG 5 w5500: 192.168.1.50 mask 255.255.255.0 gw 192.168.1.1 mac .. link up
```

and again whenever that changes (`link down` while the cable is out). The first line says `link down` even with the
cable in: the chip needs a second or two after it is opened. A Modbus master reads input register 0
at 192.168.1.50:502, as in [04_modbus_slave](../04_modbus_slave/).

`w5500: not opened` with a reason in the line above: the map has no `ETH` line (still commented), or the chip
does not answer on those pins (wiring, 3.3 V).

## Things to know

- The W5500 has eight sockets. The slave takes `con_ses` + 1 of them (three here); every other connection
  takes one, and the [web page](../../docs/10_web_page.md), when it is on, two or three.
- In 4.4.6 a board uses one network at a time: with the W5500 open, Wi-Fi is not used.
- A `<con>` that dials out over the W5500 (an MQTT broker, the fleet centre) names an IP address in `con_host`, or a host name when the `<eth>` line has `dns`
  ([Network and MQTT](../../docs/08_network_mqtt.md#wired-ethernet-w5500) says when a name works).
