<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Senol Ercetin -->

# 01_blink

The kit's LED blinks every half second. An RGB LED (the DevKitC-1's WS2812) is lit red, green and blue in turn.

## Files

| File | To the board as |
|---|---|
| [main.xml](main.xml) | `/fs/main.xml`: the timer `T_BLINK`, every 0.5 s |
| [main.js](main.js) | `/fs/main.js`: what the timer runs |
| `boards/<your kit>/board.xml` | `/fs/board.xml` |

```
python tools/mini_fs.py --port COM5 put examples/01_blink/main.xml
python tools/mini_fs.py --port COM5 put examples/01_blink/main.js
python tools/mini_fs.py --port COM5 put boards/<your kit>/board.xml
python tools/mini_fs.py --port COM5 cmd start
```

Nothing to change.

## What happens

`init` loads the board map and looks at its lines: a line `RGB` is an RGB LED, driven with
`LED.rgb("RGB", r, g, b)`; a line `LED` is a plain LED, opened with `GPIO.open("LED")`. Its `init` setting is the
level that keeps it dark, so a LED lit by a low pin (the XIAO's) works the same way. The log says which:

```
LOG 5 blink: the LED is an RGB LED on GPIO48
```

or `an LED on GPIO15` (LOLIN S2 Mini), `an LED on GPIO21` (XIAO ESP32S3).

## If it does not blink

- The log says `none: board.xml has no line LED or RGB`: the map was not sent, or it has another LED id.
- A DevKitC-1 says `an RGB LED on GPIO48` and stays dark: it is a v1.1 board. Change `pin="48"` to `pin="38"` in
  its `board.xml`.
- `GPIO.open` refused the pin: the log line before says why.
