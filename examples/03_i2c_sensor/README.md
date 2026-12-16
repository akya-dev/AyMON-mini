<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 03_i2c_sensor

An AHT20 temperature and humidity sensor on the kit's I2C bus, read every 2 seconds with the driver
[drivers/aht20.js](../../drivers/aht20.js).

## Wiring

| AHT20 module | Kit |
|---|---|
| VIN (VCC) | 3V3 |
| GND | GND |
| SDA | the `sda` pin of the line `BUS0` in the kit's `board.xml` |
| SCL | the `scl` pin of `BUS0` |

| Kit | SDA | SCL |
|---|---|---|
| ESP32-S3-DevKitC-1 | GPIO8 | GPIO9 |
| LOLIN S2 Mini | GPIO33 | GPIO35 |
| XIAO ESP32S3 | D4 = GPIO5 | D5 = GPIO6 |
| any ESP32-S3 (generic map) | GPIO8 | GPIO9 |

Most AHT20 modules carry their pull-up resistors; a bare chip needs 4.7 kΩ from SDA and SCL to 3.3 V.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the timer, the values `TEMP` and `HUM`, the modules `main` and `aht` |
| [main.js](main.js) | `/fs/main.js` |
| [drivers/aht20.js](../../drivers/aht20.js) | `/fs/lib/aht20.js` |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

```
python tools/mini_fs.py --port COM5 put examples/03_i2c_sensor/main.xml
python tools/mini_fs.py --port COM5 put examples/03_i2c_sensor/main.js
python tools/mini_fs.py --port COM5 cmd mkdir /fs/lib
python tools/mini_fs.py --port COM5 put drivers/aht20.js /fs/lib/aht20.js
python tools/mini_fs.py --port COM5 put boards/<your kit>/board.xml
python tools/mini_fs.py --port COM5 cmd start
```

(From Git Bash on Windows set `MSYS_NO_PATHCONV=1` first, or it turns `/fs/lib` into a Windows path.)

## What happens

```
LOG 5 AHT20: 21.5 C, 45 %RH
```

every 2 seconds; `TEMP` and `HUM` hold the last values, rounded to a tenth by their chain (`ATR.rou`), for
anything else in the project to read.

A sensor that does not answer gives one line, not one every turn, and the board keeps asking:

```
LOG 3 AHT20: no answer from 0x38
```

Check the wiring, then `I2C.open("BUS0").scan()` on the console (after `stop`, so the project does not hold the
bus) lists the addresses that answer: an AHT20 is 0x38.

## Another sensor

A BME280 is the same shape: [drivers/bme280.js](../../drivers/bme280.js) as `/fs/lib/bme280.js`, the module line
in `main.xml` with `id="bme"`, and in `main.js` `bme.begin` / `bme.read` at its address (0x76 or 0x77). The
driver's header lists its functions and values.
