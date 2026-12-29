<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 04_modbus_slave

The board as a Modbus TCP slave: a SCADA, a PLC or AyMON reads its temperature and its button and switches its LED.

| Table | Address | Value | Functions |
|---|---|---|---|
| input register | 0 | the chip's temperature x 10, signed (315 = 31.5 °C, -52 = -5.2 °C) | 4 |
| holding register | 0 | a set point the master writes (200 at the start); the board logs it | 3, 6, 16 |
| coil | 0 | the kit's LED, 1 = lit | 1, 5, 15 |
| discrete input | 0 | the BOOT button, 1 = pressed | 2 |

Unit id 1, port 502 of the board's address, two masters at once. The board needs a network first: Wi-Fi saved on
it ([First steps](../../docs/02_first_steps.md#wi-fi)); `wifi` on the console shows its address. For a wired
network see [06_w5500](../06_w5500/).

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the timer `T_READ`, the slave `CN_SLV` and its unit `U1` |
| [main.js](main.js) | `/fs/main.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

Nothing to change. More values: another `<io>` in a block, or another block (`<bi>`) for another table
([Network and MQTT](../../docs/08_network_mqtt.md#the-board-as-a-modbus-tcp-slave)). A master on a serial line
(RS-485) reads the same points through another `<con>`:
[The board as a Modbus RTU slave](../../docs/08_network_mqtt.md#the-board-as-a-modbus-rtu-slave). The other way
round, the board reading the devices on such a line, is [08_modbus_master](../08_modbus_master/).

## What happens

`T_READ` writes the temperature and the button into their registers every second. A master's write to the coil
runs `main.on_led`, a write to the holding register `main.on_setpoint`:

```
LOG 5 slave: a master set the LED on
LOG 5 slave: a master wrote the set point 250
```

Try it from a computer with Python (`pip install pymodbus`):

```python
from pymodbus.client import ModbusTcpClient
c = ModbusTcpClient("192.168.1.50")          # the board's address
c.connect()
print(c.read_input_registers(0, count=1, slave=1).registers)   # [315]: 31.5 C
c.write_coil(0, True, slave=1)                                 # the LED lights
c.write_register(0, 250, slave=1)
print(c.read_discrete_inputs(0, count=1, slave=1).bits[0])     # True while BOOT is held
```

(pymodbus 3.x; newer releases call the `slave=` argument `device_id=`.)

The LED and the set point also run their functions once when the project starts, with the values of `main.xml`;
`main.js` logs only what comes after `start`.
