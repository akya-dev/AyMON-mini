# The web page

The board can serve a page of its own: its files, its values, its log and its
shell in a browser, on a computer or a phone, over the network instead of the USB
cable. It is there whatever the project does, in safe mode too, and it is
**off until you set a password on the console**.

```
MAIN> web pass "a long password"
MAIN> web on
MAIN> web
web: on, https://192.168.1.57/ or https://mini-91a4.local/, 0 session(s), 0 connection(s)
web: its certificate's SHA-256 is 3F:9A:..
```

The password has 8 to 128 characters; quotes keep spaces. The board remembers the
password and that the page is on, also over a restart. Open one of the addresses
`web` prints. The second has the board's own name, `mini-` and the end of its MAC
address: it stays when the network gives the board another address. Most computers and
phones find such names; some networks do not pass them on.

The page is made for one board and one person who looks after it. It is not a
page for your project's users, and a project cannot add to it.

## What it has

| | |
|---|---|
| **Status** | the release, the project, whether it runs, free memory, how full the file system is, the uptime |
| **Values** | the elements that have a value (`val`, `pro`) with their `sta`, a hundred at a time; a filter by id |
| **Files** | the board's file system: open and edit a text file, upload, download, rename, delete, make a directory |
| **Log** | the kept records and the new ones as they come, up to the level you choose |
| **Shell** | a line of the [console's shell](03_shell.md) or of script, and its answer |
| **Wi-Fi** | only over the [board's own access point](#from-a-phone-the-boards-own-access-point): pick the network it shall join |
| **Start**, **Stop**, **Safe mode** | as `start`, `stop` and `safe` on the console |

A file you save is written beside the old one and takes its place only when it has
arrived whole, so a connection that breaks leaves the old file. Press **Start** after
a change: a project reads its files when it opens.

Lines that carry a password, `web ..`, `put` and `get` stay the console's: the
page's shell refuses them.

## https and the board's certificate

The page comes over **https**, port 443. The board makes its key and its certificate
itself, once, the first time you say `web on`. No authority vouches for such a
certificate, so **a browser warns the first time**. Compare the SHA-256 fingerprint the
browser shows with the one `web` prints on the console; when they are the same, you
are talking to your board, and you can accept it. A browser that warns again later met
another certificate: you made a new one (`web tls new`), the board was erased, or
somebody is in between.

| Command | Does |
|---|---|
| `web` | the page's address, who is signed in, the certificate's fingerprint |
| `web pass PASSWORD` | sets the password; everybody who was signed in is signed out |
| `web on [PORT]` | serves the page, on another port if you name one |
| `web off` | ends it |
| `web tls off` | plain http, port 80, instead of https: for a board with little memory, on a network of your own |
| `web tls on` | https again |
| `web tls new` | another key and certificate |

Without https, whoever can listen on the network reads everything after the sign-in and
can use the session while it lasts. The password itself is never sent, with or without
https.

## From a phone: the board's own access point

For the place where the board knows no network yet, or a computer is not at hand:

```
MAIN> web pass "a long password"
MAIN> web on
MAIN> wifi ap "another password"
wifi: access point mini-91a4 ip 192.168.4.1 WPA2 0 client(s), until 'wifi ap off' or a restart
```

1. Join the network `mini-xxxx` with the phone. Its password is the one you gave
   `wifi ap` (8 to 63 characters; the network is never open).
2. The phone says that the network wants you to sign in and opens a small page with a
   link to the board's. If it does not, switch mobile data off and type
   `https://192.168.4.1/` in the browser.
3. Sign in with the page's password, open the **Wi-Fi** tab, look for networks, pick
   yours and give its password.

The board saves the network and joins it. A minute later the access point goes off;
so it does with `wifi ap off` and with a restart. While it is on, the board is not on
its usual network.

The access point needs about 41 KB of free memory and says so when there is less. A
project that listens on port 80 itself keeps the port: the phone is then not led to the
page by itself.

## What it costs and where it ends

- **Memory**, only while somebody is connected: about 26 KB for each https connection
  (two at once), 17 KB for a plain http one (three at once, or one after the other when
  there is no room for more). When there is not enough for one, it is refused and the
  log says how much is missing. An ESP32-S2 without PSRAM has room for the page over
  plain http and a small project.
- **On a W5500** the page holds two of the chip's eight sockets, its name a third
  ([Network and MQTT](08_network_mqtt.md#wired-ethernet-w5500)). In safe mode the
  W5500 is not open, because the project opens it: use the console, or type the
  project's `NET.eth({..})` line there.
- **Port**: a connection of the project that wants the page's port is refused with one
  line. `web on 8443` moves the page.
- **Sessions**: four at once; one ends after 15 minutes without use. After a wrong
  password the next try has to wait 1, 2, 4 .. 60 seconds, for everybody.
- Whoever holds the board can read its flash. The page protects the network's side only.

## For your own tools

The page uses a small HTTP interface, and a program of yours can use it the same way:
an editor's upload, a script that reads values. A later release may add to it.

**Signing in.** The password is not sent; the check is the one of SCRAM-SHA-256
(RFC 5802). In Python:

```python
import hashlib, hmac, json, secrets, ssl, urllib.request

HOST = "https://192.168.1.57"
ctx = ssl.create_default_context(cafile="board.pem")   # the board's certificate, saved from the browser
ctx.check_hostname = False                             # it is made for mini-xxxx.local

def call(path, body=None, token=None, method=None):
    q = urllib.request.Request(HOST + path, body, method=method)
    q.add_header("X-Mini", "1")                        # every request that is not a GET must carry it
    if token: q.add_header("Authorization", "Bearer " + token)
    return urllib.request.urlopen(q, context=ctx, timeout=10).read()

def sign_in(password):
    c = json.loads(call("/api/challenge"))
    cn = secrets.token_hex(16)
    salted = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(c["salt"]), c["iter"])
    ck = hmac.digest(salted, b"Client Key", "sha256")
    sig = hmac.digest(hashlib.sha256(ck).digest(), (c["nonce"] + ":" + cn).encode(), "sha256")
    proof = bytes(a ^ b for a, b in zip(ck, sig)).hex()
    r = call("/api/login", f"nonce={c['nonce']}&cn={cn}&proof={proof}&mode=token".encode())
    return json.loads(r)["token"]

t = sign_in("a long password")
print(json.loads(call("/api/values?q=TEMP", token=t))["rows"])
```

| Request | Answer |
|---|---|
| `GET /api/challenge` | `salt` (hex), `iter`, `nonce` (good once, for a minute), `wait` (ms until a login is looked at) |
| `POST /api/login` | `{"ok":true,"token":"..","idle":900}`; 401 `password` or `nonce`, 429 `wait` |
| `POST /api/logout` | ends the session |
| `GET /api/status` | the release, the project and its state (`running`, `stopped`, `safe`), free memory, files, uptime |
| `GET /api/values?from=0&n=100&q=TEXT` | `rows` of elements (`id`, `val`, `pro`, `sta`), `next` = the next `from`, -1 at the end |
| `GET /api/log?lvl=5&since=0` | `rec`: `[number, level, text]`, `next` = the next `since` |
| `GET /api/list?path=/` | the directory's files and sizes |
| `GET /api/file?path=/main.js` | the file's bytes; with `&crc=1` its size and CRC-32 |
| `PUT /api/file?path=/main.js&crc=XXXXXXXX` | the body is the new file, `crc` its CRC-32 (zlib's, 8 hex digits); 422 when it does not match |
| `DELETE /api/file?path=P`, `POST /api/mkdir?path=P`, `POST /api/rename?from=A&to=B` | |
| `POST /api/cmd`, the body one line | the shell's answer, 8 KB at most |
| `POST /api/start`, `/api/stop`, `/api/safe` | 202: done after this answer; `status` tells |

Answers are JSON, errors `{"err":"<text>"}` with an HTTP status. Everything but the
challenge and the login needs the token. Paths are below the board's files
(`/main.js` = `/fs/main.js`); a name has 60 bytes at most. Over https keep one
connection and send one request after the other: each new one costs the board a third
of a second. `Host` must be the board's address or its `.local` name.
