# Files

The project lives in the board's own file system, not in the image. Changing
the project means changing files; the firmware is written once.

## The file system

The board keeps a LittleFS file system in the part of the flash after the
application, mounted at `/fs`. Its size depends on the image: 1.94 MB on 4 MB
boards, 2.69 MB on 8 MB boards, 7.69 MB on 16 MB boards
([which image](01_install.md#which-image)). LittleFS keeps its files whole
across a power cut: a file being written when the power goes is either the old
one or the new one.

At the first start the board formats an empty file system and writes
`/fs/README.txt` into it. What the board looks for:

| File | |
|---|---|
| `/fs/main.xml` | the project: its document, its scripts, its timers and points |
| `/fs/main.js` | the project's script. Without a `main.xml` it runs alone |
| `/fs/board.xml` | the board map, read by the project with `BOARD.load()` |
| `/fs/lib/*.js` | drivers and other modules, by convention, named in `main.xml` |

[A project](05_project.md) explains them. Any other file is the project's own
business; the firmware does not read it.

On the console: `ls`, `cat`, `rm`, `mv`, `mkdir`, `rmdir`, `df`
([The shell](03_shell.md#files)).

## Sending files from the browser: the studio

The installer page ([docs.aymon.ca/mini/install](https://docs.aymon.ca/mini/install/))
has a studio for a board that is already installed. Over the same USB cable it
lists the board's files, opens one in an editor, sends a file from the
computer, and has buttons for `start` and `reboot` beside the console. Nothing
is installed on the computer; it needs Chrome or Edge, as the installer does.

## Over the network: the board's web page

The [board's own web page](10_web_page.md) has the same without a cable: it opens
and edits a file, uploads, downloads, renames and deletes, from a computer or a phone.
It is off until you set a password on the console.

## Sending files from a computer: `mini_fs.py`

[`tools/mini_fs.py`](../tools/) does the same from a command line. It needs
Python 3 and pyserial (`pip install pyserial`).

```
python mini_fs.py --port COM5 ls [DIR]
python mini_fs.py --port COM5 put LOCAL [REMOTE]     REMOTE is /fs/<LOCAL's name> unless given
python mini_fs.py --port COM5 get REMOTE [LOCAL]
python mini_fs.py --port COM5 rm REMOTE
python mini_fs.py --port COM5 sync DIR               every file of DIR to /fs/ (directories made)
python mini_fs.py --port COM5 cmd "LINE"             one shell line, its answer printed
```

For example, a project kept in a folder on the computer:

```
python mini_fs.py --port COM5 sync my_project
python mini_fs.py --port COM5 cmd start
```

The tool does not restart the board: it opens the port with the reset lines
idle, waits for the shell's prompt and leaves out the log lines a running
project prints meanwhile. Close any other program that holds the port first
(a terminal, the installer page).

From Git Bash on Windows, set `MSYS_NO_PATHCONV=1` first: otherwise Git Bash
turns an argument like `/fs/main.js` into a Windows path.

## How a file is sent

This is what the studio and `mini_fs.py` do, for anyone who writes another
tool. It runs on the console, as two shell commands.

**`put PATH SIZE CRC`** — the board answers
`put: send SIZE bytes in blocks of 2048, each after a dot`. Before each block it
writes one `.`; the sender sends the next 2048 bytes (or fewer for the last)
only after that dot. `CRC` is the CRC-32 of the whole file (the zlib one, in
hex). The board writes `PATH.part` and puts it in place only when the size and
the CRC match; it answers `put: PATH SIZE bytes, crc32 XXXXXXXX`. A wrong CRC, a
full file system or 3 seconds without a byte ends it with
`put: PATH REFUSED -- <why>; the file is as it was`.

The dots are there because writing the flash holds the board's serial input
off for a moment: a file sent in one go would lose bytes.

**`get PATH`** — the board answers `get: PATH SIZE bytes, crc32 XXXXXXXX`, then
exactly SIZE bytes, then a line end.

## Safe mode

A project that crashes the board at every start, or one that keeps the board
too busy to answer, is stopped by safe mode: the board starts without opening
the project, with an empty document, and the files stay as they are.

The board starts in safe mode when, **in the first second after it starts**:

- the **BOOT** key is held (marked `0` or `B` on some kits). Press and release
  RESET first, then press BOOT at once and hold it until the line below
  appears. Holding BOOT *while* pressing RESET starts the chip's own download
  mode instead — that is for installing;
- **Ctrl-C** arrives on the console;

or when the board has **crashed three times in a row** (a panic or a watchdog
reset). A project that runs for 10 seconds counts as good and clears the count;
so does a reset from the RESET key or from `reboot`.

The console says:

```
SAFE mode (the BOOT key): the project is not opened; the files stay on /fs -- an empty document runs
```

and the prompt is `safe> `. Fix or remove the file that is wrong, then type
`start` to open the project, or `reboot`.

`safe` on the console does the same to a project that runs: it closes it, and an empty
document runs until `start` or a restart.

The saved Wi-Fi network is joined in safe mode only when the board's
[web page](10_web_page.md) is on, so that a board you cannot reach with a cable can be
repaired over it. (`wifi join` joins it by hand.) A W5500 is not open in safe mode: the
project opens it.

On a kit that uses the chip's own USB for its console the port goes away at a
restart and the computer opens it again only after the first second has passed:
there, use the BOOT key.

## Keeping a copy

The board is not a backup. Keep the project on your computer (a folder, or a
git repository) and send it with `sync`. To take a file off the board:
`python mini_fs.py --port COM5 get /fs/main.js`.
