# The installer page and the studio

Two static pages that reach a board over its USB cable from Chrome or Edge (Web Serial). There is no build step and no
framework: the files are served as they are.

| File | What it is |
|---|---|
| `index.html`, `js/install.js` | The start page: the kit table, the install button, the steps, the esptool command lines. |
| `studio.html`, `js/studio.js` | The studio: the board's files, an editor, the console, the Wi-Fi dialog. |
| `js/mini_proto.js` | The protocol, with no browser API in it: the shell's `put` / `get` / `ls`, CRC-32, the Improv Wi-Fi packets, a small terminal renderer. The studio uses it; the tests run it under Node. |
| `css/site.css` | The styles of both pages (light and dark). |
| `kits.json` | The kits, the images, the status text of each kit. |
| `make_manifests.py` | Writes `manifests/<image>.json` (one per image) and `manifests/release.json` from the images in `firmware/`. |
| `test/` | Node tests of `js/mini_proto.js` against a mock board that answers as the firmware's shell does. |

## How the start page works

`install.js` reads `kits.json` and `manifests/release.json`. Clicking a kit shows the steps and binds the
`<esp-web-install-button>` to `manifests/<image>.json`. [ESP Web Tools](https://github.com/esphome/esp-web-tools)
(10.5.2, Apache-2.0, loaded from unpkg.com) does the rest: it asks for the port, writes the merged image at 0x0, and
after the install offers **Connect to Wi-Fi**, which sends the network's name and password to the board with
[Improv Wi-Fi serial](https://www.improv-wifi.com/serial/).

Each manifest names the image (`"name": "AyMONmini <image>"`). ESP Web Tools compares that name with the first string
of the board's Improv device information: the same image is offered as an update, which keeps the board's files;
another image, or a board that does not answer, is a new install, and the dialog asks whether to erase.

Without `manifests/release.json` the page says that no images are on this copy and hides the install button; the kit
table, the steps and the esptool lines still work.

## How the studio works

The studio opens the port at 115200 baud with DTR and RTS low, so a board with an auto-reset circuit is not
restarted. It sends Ctrl-U and a line end, waits for the shell's prompt, and from then on uses the shell's own verbs:

- `ls DIR` for the file list, `get PATH` to open a file (shown in the editor when it is UTF-8 text, otherwise kept for
  Download only);
- `put PATH SIZE CRC` to save or upload: the board answers `put: send SIZE bytes in blocks of N, each after a dot`
  and asks for each block of up to 2048 bytes with a `.`; it keeps the file only when the size and the CRC-32 match,
  and the page checks the board's answer for both;
- `rm`, `rmdir`, `mkdir`, `df`, `stop`, `start`, `reboot`, and any line typed into the console.

One operation runs at a time. Bytes that come while nothing waits (LOG lines, a project's output) go to the console.

**Ctrl-C** sends one Ctrl-C. **Safe mode** restarts the board with `reboot` and sends a Ctrl-C every 50 ms until the
board answers in safe mode (a Ctrl-C within a second of the start). A board whose console is its chip's own USB gets a
new port when it restarts: the page then asks to press RESET and hold BOOT, then to connect again.

**Wi-Fi** sends the name and the password with Improv's "send Wi-Fi settings" request. The page first asks the board
for its Improv state, and sends nothing secret unless the board answers. The password is read from its field once,
handed to the board, and the field is cleared. It is not stored, logged, or shown in the console.

## Trying the pages on your computer

Web Serial works only on a page served over https:// or from localhost, not on a `file://` page. From this directory:

```sh
python -m http.server 8000
```

then open `http://localhost:8000/` in Chrome or Edge. For the install button the directory needs images and
manifests (next section); the studio needs nothing but a board.

## What the site build copies

From a release (`aymonmini-<ver>-<image>.bin` for each image, `aymonmini-<ver>-<image>-app.bin`, `SHA256SUMS`,
`NOTICE`, `LICENSE`):

1. Copy the merged images, the `-app.bin` files, `SHA256SUMS`, `NOTICE` and `LICENSE` into `installer/firmware/`. The
   images contain third-party code: their `NOTICE` and `LICENSE` go with them.
2. From `installer/`, run

   ```sh
   python make_manifests.py --ver <ver> --dir firmware
   ```

   It writes `manifests/<image>.json` and `manifests/release.json`. It refuses, writing nothing, when the version is not
   four numbers, an image does not start with an ESP image header, an image's SHA-256 is not the one in `SHA256SUMS`,
   or no image is found. It skips an image that `kits.json` does not know, and removes the manifest of a known image
   that this release does not have.
3. Publish `installer/` over https. The `test/` directory may be left out.

To pin another ESP Web Tools version, change the version in the `<script>` line of `index.html`. To serve it from the
site instead of unpkg.com, copy the package's `dist/web/` files beside the pages, point the `<script>` line at them,
and publish the package's Apache-2.0 licence with them.

## Tests

```sh
node --test installer/test/mini_proto.test.mjs
```

Node 18 or newer (tested with 22). `test/mock_board.mjs` answers as the firmware's shell does: the line editor, the
echo and the prompt, `put` with its dots and its time-out, `get`, `ls`, the other file verbs, and the board's side of
Improv. The tests cover a 30 KB file with every byte value, output split into 1-byte pieces, LOG lines between blocks,
a byte lost on the way, a transfer cut in the middle, the refusals, and Improv frames checked against the
specification's example.

`tools/mini_fs.py` in this repository does the same as the studio from a command line.
