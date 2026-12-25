# The shell

The board's console runs a shell. A line is either one of the commands below
or, if it is none of them, a piece of script run in the document. `help` (or
`?`) prints the list on the board.

The prompt names the document that runs: `MAIN> ` with no project, the
project's id when one runs, `safe> ` in [safe mode](04_files.md#safe-mode).

## Editing a line

| Key | Does |
|---|---|
| Up / Down | walk the last 16 lines |
| Left / Right, Home / End, Del, Backspace | edit the line |
| Ctrl-A / Ctrl-E | start / end of the line |
| Ctrl-U | clear the line |
| Ctrl-C | discard the line |

Words are separated by spaces; a word with spaces goes in double quotes
(`mv "old name.js" new.js`).

## Help and state

| Command | Does |
|---|---|
| `help`, `?` | the commands, then the script scopes |
| `help SCOPE` | one script scope's functions, for example `help I2C`, `help Math` |
| `ver` | the release and image, the firmware, the document that runs, the file system's use, free memory, the log's state |
| `history`, `hist` | the lines remembered (16) |
| `mem` | free memory, the least it has been since the start, the largest free block, how much the compiled scripts hold, and how much of the free memory the network can use |
| `board` | the board map `BOARD.load` read: one line per bus or pin (see [A project](05_project.md#the-board-map-boardxml)) |
| `prof` | a timing aid for the firmware's developers; it answers only with a project made for it |

## The log

The board keeps its most recent log records (about 8 KB of them) in memory,
and prints new records on the console as they come, up to a level.

| Command | Does |
|---|---|
| `log` | the last 50 records of level 4 or lower |
| `log LVL [LINES]` | the last LINES records (at most 256) of level LVL or lower |
| `log on [LVL]` | print records as they come, up to LVL (4 if not given) |
| `log off` | stop printing them; `log` still reads them back |

Levels: `0` panic, `1` alert, `3` error, `4` warning, `5` notice, `6` info, `7`
debug. The board starts printing up to level 5. A script writes a record with
`evt.Log(level, text, ..)`.

`log` prints each record as `LOG <level> <text>` and ends with
`-- N record(s), level <= L --`.

## Files

Paths are below `/fs`, the board's file system: `main.js` and `/fs/main.js`
are the same file. A path outside `/fs` and a path with `..` in it are
refused.

| Command | Does |
|---|---|
| `ls [DIR]` | the files and directories, sorted, with their sizes; then the count and the total |
| `cat FILE` | prints a text file |
| `rm FILE` | removes a file |
| `mv FROM TO` | renames or moves a file |
| `mkdir DIR`, `rmdir DIR` | makes / removes a directory (`rmdir` only an empty one) |
| `df` | the file system's size, use and free space |
| `put FILE SIZE [CRC]` | receives a file: for tools, see below |
| `get FILE` | sends a file's bytes: for tools, see below |

`put` and `get` are how the studio and `tools/mini_fs.py` move files. You do not
type them; [Files](04_files.md) describes how they work, in case you write a
tool of your own.

## The project

| Command | Does |
|---|---|
| `stop` | stops the project; an empty document runs, so script lines still work |
| `start` | opens the project again: `/fs/main.xml`, else `/fs/main.js`. A project that runs is closed and opened again |
| `reboot` | restarts the board. Ctrl-C on the console in the first second after it = safe mode (a UART console; on the chip's own USB the port comes back too late for it: hold BOOT instead) |
| `safe` | closes the project as safe mode does, until `start` or a restart |

A project's files are read when it opens. After changing them, `start` runs the
new version; there is no need to reboot.

## Wi-Fi

| Command | Does |
|---|---|
| `wifi` | the state: the network, the address, the signal strength |
| `wifi scan` | the networks in range |
| `wifi join SSID [PASSWORD] [save]` | joins a network; with `save` the board keeps it and joins it at every start |
| `wifi forget` | forgets the saved network |
| `wifi off` | leaves the network and switches the radio off |
| `wifi ap PASSWORD`, `wifi ap off` | the board's own access point (WPA2), to pick a network from a phone: see [The web page](10_web_page.md#from-a-phone-the-boards-own-access-point) |

A line with a password is not kept in the history and the password is never
printed. See [Network and MQTT](08_network_mqtt.md#wi-fi).

## The web page

| Command | Does |
|---|---|
| `web` | whether the board's web page is on, its address, who is signed in, its certificate's fingerprint |
| `web pass PASSWORD` | sets the page's password (8 characters or more; `"double quotes"` keep spaces) |
| `web on [PORT]`, `web off` | serves the page, or ends it; kept over a restart |
| `web tls on`, `web tls off`, `web tls new` | https, plain http, a new key and certificate |

[The web page](10_web_page.md) describes it.

## Script on the command line

Anything that is not a command is run as script in the document that runs, with
`evt` standing for the document's own event:

```
1 + 2
evt.GetValue("id('T1')/@val")          read one attribute
evt.SetValue("id('T1')/@val", 42)      write it (its chain of functions runs)
main.read(evt)                         call a function of the module 'main'
evt.Log(4, "hello")                    write a log record
```

Each line is a script of its own: a variable made with `var` is gone after the
line. A value is printed when the line gives one; an error prints
`error: <code>`. In safe mode, or after `stop`, the empty document runs the
line: the project's modules (`main.` ..) are not there.
