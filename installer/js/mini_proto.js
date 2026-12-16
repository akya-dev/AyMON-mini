// AyMONmini studio: the board shell's file verbs (ls, put, get, ..) and Improv Wi-Fi serial frames.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// No browser API in this file. The page (studio.js) gives MiniShell a write function and hands every byte the port
// reads to feed(); the test (test/mini_proto.test.mjs) does the same with a simulated board. tools/mini_fs.py speaks
// the same protocol from a PC.
//
// The board's shell, as this module relies on it:
//   - It echoes what is typed; a line ends with CR (an LF right after a CR is absorbed). After the answer it draws its
//     prompt: "\r<name>> \x1b[K" (name = "safe" in safe mode, the document's id, else "mini"). Output lines end
//     with CR LF. Lines from other tasks ("LOG <level> <text>") can come at any time.
//   - put PATH SIZE CRC: "put: send SIZE bytes in blocks of N, each after a dot" CR LF; then one '.' per block: the
//     board reads exactly that block (N bytes, the last one what is left; 3 s without a byte ends it), writes it and
//     sends the next '.'. After the last block: CR LF and the answer "put: PATH SIZE bytes, crc32 XXXXXXXX" or
//     "put: PATH REFUSED -- <why>; the file is as it was". The file is written to PATH.part and renamed at the end.
//   - get PATH: "get: PATH SIZE bytes, crc32 XXXXXXXX" CR LF, the SIZE bytes as they are, CR LF, the prompt.
//   - ls [DIR]: "%8d  name" per file, "       -  name/" per directory (sorted, at most 128), "(N more not listed)",
//     "-- PATH: F file(s), B byte(s) --". A file: "%8d  PATH". An error: "ls: PATH -- why".
//   - CRC = CRC-32 as zlib computes it, 8 upper-case hex digits.
//
// Improv Wi-Fi serial (https://www.improv-wifi.com/serial/): "IMPROV", version 1, type, length, data, checksum. The
// checksum is the low 8 bits of the sum of every byte before it, "IMPROV" included (the spec's reference SDKs). The
// sender adds a line feed after the checksum as the JavaScript SDK does. A packet is recognised only where a line
// starts (the stream's start or after a line feed) -- the rule of the SDK that ESP Web Tools uses.

const ENC = new TextEncoder();

export const BAUD = 115200;
export const PROMPT_END = /\r([^\r\n]*?)> \x1b\[K$/;
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
const PROMPT_TAIL = 160;                        // the prompt is "\r" + at most 96 bytes + "> \x1b[K"
const LINE_MAX = 1000;                          // the shell keeps 1023 bytes of a line and drops the rest

// ------------------------------------------------------------------------------------------------------- bytes

// zlib's CRC-32 (polynomial 0xEDB88320), the one the shell computes
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

export function crc32(bytes, crc = 0) {
    let c = (crc ^ 0xFFFFFFFF) >>> 0;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

export function hex8(n) {
    return (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

export function utf8(s) {
    return ENC.encode(String(s));
}

// bytes <-> a "binary" string (one character per byte, 0..255): the receive buffer is kept as one, so the
// regular expressions below work on it and the bytes of a file come out unchanged
export function bytesToBin(u8) {
    let s = "";
    for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return s;
}

export function binToBytes(s) {
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xFF;
    return u;
}

// a binary string's UTF-8 text (bad sequences become U+FFFD)
export function binText(s) {
    return new TextDecoder("utf-8").decode(binToBytes(s));
}

// a file's text when it is text: UTF-8 without a NUL byte; null otherwise
export function fileText(bytes) {
    if (bytes.indexOf(0) >= 0) return null;
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    catch {
        return null;
    }
}

// a path as one word of a command line: the shell's words() keeps "a b" together; a '"' cannot be said at all
export function quoteWord(p) {
    p = String(p);
    if (/["\x00-\x1f\x7f]/.test(p)) throw new ShellError(`the name '${p}' holds a character the shell cannot take`);
    return /[ \t]/.test(p) ? `"${p}"` : p;
}

// ------------------------------------------------------------------------------------------------------- answers

// the lines a terminal shows after the typed line's Enter: the echo, the prompt line and LOG lines left out
// (the same rule as tools/mini_fs.py's screen())
export function screen(bin) {
    const k = bin.indexOf("\r\n");
    const t = (k >= 0 ? bin.slice(k + 2) : "").replace(ANSI, "");
    const parts = t.split("\r\n");
    const out = [];
    for (let i = 0; i < parts.length - 1; i++) {
        let l = parts[i];
        const r = l.lastIndexOf("\r");
        if (r >= 0) l = l.slice(r + 1);
        l = binText(l.split("\b \b").join(""));
        if (l.startsWith("LOG ")) continue;
        out.push(l);
    }
    return out;
}

// the prompt's name at the end of a buffer ("mini", "safe", a document's id), or null
export function promptName(bin) {
    const m = PROMPT_END.exec(bin.slice(-PROMPT_TAIL));
    return m ? binText(m[1]) : null;
}

export function parseLs(lines) {
    const r = { path: null, entries: [], files: 0, bytes: 0, more: 0, error: null, file: null };
    for (const l of lines) {
        let m;
        if ((m = /^-- (.*): (\d+) file\(s\), (-?\d+) byte\(s\) --$/.exec(l))) {
            r.path = m[1];
            r.files = +m[2];
            r.bytes = +m[3];
        }
        else if ((m = /^\((\d+) more not listed\)$/.exec(l))) r.more = +m[1];
        else if ((m = /^ +- {2}(.*)\/$/.exec(l))) r.entries.push({ name: m[1], dir: true, size: null });
        else if ((m = /^ *(-?\d+) {2}(.*)$/.exec(l))) r.entries.push({ name: m[2], dir: false, size: +m[1] });
        else if (l.startsWith("ls: ") || l.startsWith("usage: ")) r.error = l;
    }
    // 'ls FILE' answers one line with the file's whole path and no summary
    if (r.path === null && r.error === null && r.entries.length === 1 && !r.entries[0].dir) {
        r.file = r.entries[0];
        r.entries = [];
    }
    if (r.path === null && r.error === null && r.file === null) r.error = lines.join("\n") || "ls: no answer";
    return r;
}

export function parseDf(lines) {
    for (const l of lines) {
        const m = /^df: (.*) (\d+) of (\d+) bytes used, (\d+) free$/.exec(l);
        if (m) return { fs: m[1], used: +m[2], total: +m[3], free: +m[4] };
    }
    return null;
}

// 'ver''s first line: "AyMONmini <ver> <image>"
export function parseVer(lines) {
    for (const l of lines) {
        const m = /^AyMONmini (\S+)(?: (\S+))?/.exec(l);
        if (m) return { ver: m[1], image: m[2] || "" };
    }
    return null;
}

// ------------------------------------------------------------------------------------------------------- Improv

export const IMPROV = Object.freeze({
    VERSION: 1,
    CURRENT_STATE: 1, ERROR_STATE: 2, RPC: 3, RPC_RESULT: 4,                  // packet types
    CMD_WIFI: 1, CMD_STATE: 2, CMD_INFO: 3, CMD_SCAN: 4,                      // RPC commands
    CMD_HOSTNAME: 5, CMD_NAME: 6, CMD_NETWORK: 7,
    STOPPED: 0, READY: 2, PROVISIONING: 3, PROVISIONED: 4,                    // current states
});

export const IMPROV_STATE_TEXT = { 0: "stopped", 2: "ready", 3: "joining the network", 4: "on the network" };
export const IMPROV_ERROR_TEXT = {
    0: "no error", 1: "the board could not read the request", 2: "the board does not know the request",
    3: "the board could not join the network", 5: "bad host name", 0xFF: "unknown error",
};

const IMPROV_HEAD = [0x49, 0x4D, 0x50, 0x52, 0x4F, 0x56];     // "IMPROV"

export function improvChecksum(bytes, n = bytes.length) {
    let s = 0;
    for (let i = 0; i < n; i++) s += bytes[i];
    return s & 0xFF;
}

// a whole packet: header, version, type, length, data, checksum (+ a line feed, as the SDK sends one)
export function improvPacket(type, data = [], newline = true) {
    if (data.length > 255) throw new ShellError("an Improv packet carries 255 bytes at most");
    const p = new Uint8Array(10 + data.length + (newline ? 1 : 0));
    p.set(IMPROV_HEAD, 0);
    p[6] = IMPROV.VERSION;
    p[7] = type;
    p[8] = data.length;
    p.set(data, 9);
    p[9 + data.length] = improvChecksum(p, 9 + data.length);
    if (newline) p[10 + data.length] = 10;
    return p;
}

export function improvRpc(command, data = []) {
    if (data.length > 253) throw new ShellError("an Improv request carries 253 bytes at most");
    return improvPacket(IMPROV.RPC, [command, data.length, ...data]);
}

// RPC 1: the network's name (1..32 bytes) and its password (0..64 bytes; 0 = an open network)
export function improvWifiRpc(ssid, password) {
    const s = utf8(ssid), p = utf8(password);
    if (s.length < 1 || s.length > 32) throw new ShellError("a network name is 1 to 32 bytes long");
    if (p.length > 64) throw new ShellError("a Wi-Fi password is at most 64 bytes long");
    const d = new Uint8Array(2 + s.length + p.length);
    d[0] = s.length;
    d.set(s, 1);
    d[1 + s.length] = p.length;
    d.set(p, 2 + s.length);
    const pkt = improvRpc(IMPROV.CMD_WIFI, d);
    d.fill(0);
    p.fill(0);
    return pkt;
}

// an RPC result's data: command, total length, then strings each with its length before it
export function improvResultData(command, strings) {
    const parts = strings.map(utf8);
    const total = parts.reduce((n, s) => n + 1 + s.length, 0);
    if (total > 253) throw new ShellError("an Improv result carries 253 bytes at most");
    const d = new Uint8Array(2 + total);
    d[0] = command;
    d[1] = total;
    let i = 2;
    for (const s of parts) {
        d[i++] = s.length;
        d.set(s, i);
        i += s.length;
    }
    return d;
}

export function parseImprovResult(data) {
    const dec = new TextDecoder("utf-8");
    const out = { command: data[0], strings: [] };
    const end = Math.min(data.length, 2 + data[1]);
    let i = 2;
    while (i < end) {
        const n = data[i];
        out.strings.push(dec.decode(data.subarray(i + 1, i + 1 + n)));
        i += 1 + n;
    }
    return out;
}

// the bytes a port reads -> whole packets; the state machine of the JavaScript SDK: a packet must start where a
// line starts, the first 9 bytes of a line decide, a line that is no packet is skipped to its line feed
export class ImprovParser {
    constructor(onPacket) {
        this.onPacket = onPacket;
        this.bad = 0;                           // packets dropped: checksum or version
        this._line = [];
        this._is = undefined;
        this._need = 0;
    }

    push(bytes) {
        for (const b of bytes) {
            if (this._is === false) {
                if (b === 10) this._is = undefined;
                continue;
            }
            if (this._is === true) {
                this._line.push(b);
                if (this._line.length === this._need) {
                    this._packet(this._line);
                    this._is = undefined;
                    this._line = [];
                }
                continue;
            }
            if (b === 10) {
                this._line = [];
                continue;
            }
            this._line.push(b);
            if (this._line.length !== 9) continue;
            this._is = IMPROV_HEAD.every((h, i) => this._line[i] === h);
            if (!this._is) {
                this._line = [];
                continue;
            }
            this._need = 9 + this._line[8] + 1;
        }
    }

    _packet(l) {
        const n = l[8];
        if (l[6] !== IMPROV.VERSION || improvChecksum(l, 9 + n) !== l[9 + n]) {
            this.bad++;
            return;
        }
        this.onPacket({ type: l[7], data: Uint8Array.from(l.slice(9, 9 + n)) });
    }
}

// ------------------------------------------------------------------------------------------------------- the shell

export class ShellError extends Error {}
export class ShellTimeout extends ShellError {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MiniShell {
    // write: async (Uint8Array) => void -- the bytes to the board
    constructor(write, { quietMs = 100 } = {}) {
        this._write = write;
        this.quietMs = quietMs;                 // the prompt counts once nothing came for this long (a LOG line may
                                                // come right after it and draw it again)
        this.busy = false;
        this.onIdle = null;                     // (Uint8Array) => void: bytes that come while nothing waits for them
        this._bin = "";
        this._rx = 0;
        this._waiters = new Set();
        this._chain = Promise.resolve();
        this._improv = null;
        this._closed = null;
    }

    // every byte the port reads
    feed(u8) {
        if (!u8 || u8.length === 0) return;
        if (!this.busy) {
            this._idle(u8);
            return;
        }
        this._bin += bytesToBin(u8);
        this._rx += u8.length;
        if (this._improv) this._improv.push(u8);
        for (const w of [...this._waiters]) w.check();
    }

    // bytes nothing waits for go to onIdle, without the Improv packets among them (a state change the board sends
    // after a Wi-Fi request has ended is no console text); a packet is looked for where a line starts, as the client
    // SDK does, and bytes held while that is decided go out at the first byte that is not a packet's, or after 100 ms
    _idle(u8) {
        const out = [];
        const ip = this._ip || (this._ip = { held: [], need: 0, lineStart: true, eatLf: false, timer: null });
        for (const b of u8) {
            if (ip.eatLf) {                     // the "\n" a sender puts after a packet is the packet's
                ip.eatLf = false;
                if (b === 10) {
                    ip.lineStart = true;
                    continue;
                }
            }
            if (ip.held.length) {
                ip.held.push(b);
                const n = ip.held.length;
                if (ip.need) {
                    if (n === ip.need) {
                        ip.held = [];
                        ip.need = 0;
                        ip.lineStart = false;
                        ip.eatLf = true;
                    }
                    continue;
                }
                const fits = n <= 6 ? b === IMPROV_HEAD[n - 1] : n === 7 ? b === IMPROV.VERSION : true;
                if (!fits) {
                    out.push(...ip.held);
                    ip.held = [];
                    ip.lineStart = (b === 10);
                }
                else if (n === 9) ip.need = 10 + b;
                continue;
            }
            if (ip.lineStart && b === IMPROV_HEAD[0]) {
                ip.held.push(b);
                continue;
            }
            out.push(b);
            ip.lineStart = (b === 10);
        }
        clearTimeout(ip.timer);
        if (ip.held.length) {
            ip.timer = setTimeout(() => {
                const h = ip.held;
                ip.held = [];
                ip.need = 0;
                ip.lineStart = false;
                if (h.length && this.onIdle) this.onIdle(Uint8Array.from(h));
            }, 100);
        }
        if (out.length && this.onIdle) this.onIdle(Uint8Array.from(out));
    }

    // the port is gone: whatever waits fails with this reason
    close(reason = "the port closed") {
        this._closed = reason;
        for (const w of [...this._waiters]) w.fail(new ShellError(reason));
    }

    reopen() {
        this._closed = null;
    }

    // Ctrl-C now, whatever runs: the shell discards its line (a board starting up takes it as "safe mode")
    async ctrlC() {
        await this._write(Uint8Array.of(3));
    }

    // one operation at a time; its bytes are its own while it runs
    _op(fn) {
        const run = async () => {
            if (this._closed) throw new ShellError(this._closed);
            this.busy = true;
            this._bin = "";
            try {
                return await fn();
            }
            finally {
                this.busy = false;
                this._improv = null;
                const rest = this._bin;
                this._bin = "";
                if (rest) this._idle(binToBytes(rest));
            }
        };
        const r = this._chain.then(run, run);
        this._chain = r.catch(() => {});
        return r;
    }

    async _send(u8) {
        if (this._closed) throw new ShellError(this._closed);
        await this._write(u8);
    }

    // resolves with test()'s first answer that is not null / undefined / false
    _until(test, ms, what) {
        return new Promise((resolve, reject) => {
            const w = {};
            let timer = null;
            const done = () => {
                clearTimeout(timer);
                this._waiters.delete(w);
            };
            w.check = () => {
                let r;
                try {
                    r = test();
                }
                catch (e) {
                    done();
                    reject(e);
                    return;
                }
                if (r !== null && r !== undefined && r !== false) {
                    done();
                    resolve(r);
                }
            };
            w.fail = (e) => {
                done();
                reject(e);
            };
            if (this._closed) {
                reject(new ShellError(this._closed));
                return;
            }
            timer = setTimeout(() => {
                done();
                reject(new ShellTimeout(`the board did not answer in ${Math.round(ms / 100) / 10} s (${what})`));
            }, ms);
            this._waiters.add(w);
            w.check();
        });
    }

    // the prompt at the buffer's end, after the line end that closes the echo
    _promptHere() {
        const b = this._bin;
        const tail = b.slice(-PROMPT_TAIL);
        const m = PROMPT_END.exec(tail);
        if (!m) return null;
        const at = b.length - tail.length + m.index;
        const k = b.indexOf("\r\n");
        return (k >= 0 && k + 2 <= at) ? m : null;
    }

    // read up to the prompt (and quietMs of silence after it); the bytes read, taken out of the buffer
    async _prompt(ms, what = "the prompt") {
        const end = Date.now() + ms;
        for (;;) {
            await this._until(() => this._promptHere(), Math.max(1, end - Date.now()), what);
            const n = this._rx;
            await sleep(this.quietMs);
            if (this._closed) throw new ShellError(this._closed);
            if (this._rx === n && this._promptHere()) {
                const b = this._bin;
                this._bin = "";
                return b;
            }
            if (Date.now() > end) throw new ShellTimeout(`the board did not answer in ${ms / 1000} s (${what})`);
        }
    }

    // a line end (Ctrl-U first: what was typed goes) and the prompt; its name
    hello(ms = 20000) {
        return this._op(async () => {
            await this._send(Uint8Array.of(0x15, 0x0D));
            return promptName(await this._prompt(ms));
        });
    }

    // one command line; { lines, prompt, raw }: raw = every byte the board sent (the echo, the answer, the prompt)
    cmd(line, ms = 30000) {
        line = String(line);
        if (/[\x00-\x08\x0a-\x1f\x7f]/.test(line)) return Promise.reject(new ShellError("a command is one line"));
        if (utf8(line).length > LINE_MAX) return Promise.reject(new ShellError(`a command is ${LINE_MAX} bytes at most`));
        return this._op(async () => {
            await this._send(utf8(line + "\r"));
            const raw = await this._prompt(ms);
            return { lines: screen(raw), prompt: promptName(raw), raw: binToBytes(raw) };
        });
    }

    async ls(dir = "") {
        const r = await this.cmd(dir ? "ls " + quoteWord(dir) : "ls");
        return Object.assign(parseLs(r.lines), { lines: r.lines, prompt: r.prompt });
    }

    async df() {
        const r = await this.cmd("df");
        return Object.assign({ df: parseDf(r.lines) }, r);
    }

    // write a file: { ok, path, size, crc, lines, prompt }; onProgress(sent, size)
    put(path, data, { onProgress = null } = {}) {
        if (!(data instanceof Uint8Array)) data = utf8(data);
        const word = quoteWord(path);
        return this._op(async () => {
            const n = data.length, crc = crc32(data);
            await this._send(utf8(`put ${word} ${n} ${hex8(crc)}\r`));
            const hdr = new RegExp(`put: send ${n} bytes in blocks of (\\d+), each after a dot\\r\\n`);
            const m = await this._until(() => hdr.exec(this._bin) || (this._promptHere() ? "prompt" : null), 10000,
                "put's first line");
            if (m === "prompt") {                               // refused at once ("not below /fs", "is a directory", ..)
                const raw = await this._prompt(10000);
                return { ok: false, lines: screen(raw), prompt: promptName(raw) };
            }
            const blk = parseInt(m[1], 10);
            let pos = m.index + m[0].length, off = 0;
            if (onProgress) onProgress(0, n);
            for (;;) {
                await this._until(() => this._bin.length > pos, 15000, "the next dot");
                const c = this._bin[pos];
                if (c === "." && off < n) {                     // the board asks for the next block
                    pos++;
                    const end = Math.min(n, off + blk);
                    await this._send(data.subarray(off, end));
                    off = end;
                    if (onProgress) onProgress(off, n);
                    continue;
                }
                if (c === "\r" || c === "\n" || c === "." || off >= n) break;  // a line end: the answer follows
                // another task's line between two blocks (a LOG line): skipped, the board's next dot comes after it
                pos = await this._until(() => {
                    const k = this._bin.indexOf("\r\n", pos);
                    return k >= 0 ? k + 2 : null;
                }, 15000, "the end of a line between two blocks");
            }
            const ans = /put: [^\r\n]*?(?: \d+ bytes, crc32 [0-9A-F]{8}| REFUSED -- [^\r\n]*)\r\n/;
            await this._until(() => ans.test(this._bin.slice(pos)), 60000, "put's answer");
            let raw;
            try {
                raw = await this._prompt(3000, "the prompt after put");
            }
            catch (e) {
                // the board stopped reading the file early (a refused put): what it did not read reached its line
                // editor as typed text, and the line it is on has no line end. Ctrl-U drops that line, CR draws the
                // prompt again.
                if (!(e instanceof ShellTimeout)) throw e;
                await this._send(Uint8Array.of(0x15, 0x0D));
                raw = this._bin;
                this._bin = "";
                raw += await this._prompt(10000, "the prompt after put");
            }
            const lines = screen(raw).map((l) => l.replace(/^\.+/, ""))
                .filter((l) => l !== "" && !l.startsWith("LOG ") && !l.startsWith("put: send "));
            for (const l of lines) {
                const a = /^put: (.+) (\d+) bytes, crc32 ([0-9A-F]{8})$/.exec(l);
                if (a && !l.includes(" REFUSED -- ") && +a[2] === n && a[3] === hex8(crc))
                    return { ok: true, path: a[1], size: n, crc, lines, prompt: promptName(raw) };
            }
            return { ok: false, lines, prompt: promptName(raw) };
        });
    }

    // read a file: { ok, path, size, crc, data, lines, prompt }; onProgress(got, size)
    get(path, { onProgress = null } = {}) {
        const word = quoteWord(path);
        return this._op(async () => {
            await this._send(utf8(`get ${word}\r`));
            const hdr = /get: (.*) (\d+) bytes, crc32 ([0-9A-F]{8})\r\n/;
            const m = await this._until(() => hdr.exec(this._bin) || (this._promptHere() ? "prompt" : null), 15000,
                "get's first line");
            if (m === "prompt") {
                const raw = await this._prompt(10000);
                return { ok: false, data: null, lines: screen(raw), prompt: promptName(raw) };
            }
            const n = +m[2], want = parseInt(m[3], 16), pos = m.index + m[0].length;
            const head = binText(m[0].slice(0, -2));
            await this._until(() => {
                const got = Math.min(n, this._bin.length - pos);
                if (onProgress) onProgress(got, n);
                return this._bin.length >= pos + n;
            }, 30000 + n / 5, "the file's bytes");
            const data = binToBytes(this._bin.slice(pos, pos + n));
            this._bin = this._bin.slice(pos + n);
            const raw = await this._prompt(15000, "the prompt after the file");
            const crc = crc32(data);
            if (crc !== want)
                return { ok: false, data: null, lines: [head, `get: crc32 ${hex8(crc)} of the bytes that came, the board said ${hex8(want)}`], prompt: promptName(raw) };
            return { ok: true, path: binText(m[1]), size: n, crc, data, lines: [head], prompt: promptName(raw) };
        });
    }

    // Wi-Fi by Improv: the board's state first (that request carries no secret: a board without Improv would take
    // the bytes as typed text), the network's name and password only when it answered. { ok, state, urls, error }
    improvWifi(ssid, password, { stateMs = 4000, joinMs = 60000, onState = null } = {}) {
        let pkt;
        try {
            pkt = improvWifiRpc(ssid, password);        // a bad length is refused before anything is sent
        }
        catch (e) {
            return Promise.reject(e);
        }
        return this._op(async () => {
            const got = [];
            this._improv = new ImprovParser((p) => got.push(p));
            try {
                let st = null;
                const t0 = Date.now();
                while (st === null && Date.now() - t0 < stateMs) {
                    await this._send(improvRpc(IMPROV.CMD_STATE));
                    st = await this._until(() => {
                        const p = got.find((q) => q.type === IMPROV.CURRENT_STATE);
                        return p ? { v: p.data[0] } : null;
                    }, 1000, "Improv").catch((e) => {
                        if (e instanceof ShellTimeout) return null;
                        throw e;
                    });
                }
                if (st === null)
                    return { ok: false, state: null, error: "no Improv answer: nothing was sent. Wi-Fi setup needs an image with Wi-Fi (4.4.6 or later), and a script that runs must not hold the console." };
                if (st.v === IMPROV.STOPPED)
                    return { ok: false, state: st.v, error: "the board's Improv service is stopped: nothing was sent" };
                if (onState) onState(st.v);
                got.length = 0;
                await this._send(pkt);
                pkt.fill(0);
                const r = await this._until(() => {
                    for (const p of got.splice(0)) {
                        if (p.type === IMPROV.CURRENT_STATE) {
                            if (onState) onState(p.data[0]);
                        }
                        else if (p.type === IMPROV.ERROR_STATE && p.data[0] !== 0) {
                            return { ok: false, state: null, error: IMPROV_ERROR_TEXT[p.data[0]] || `error ${p.data[0]}` };
                        }
                        else if (p.type === IMPROV.RPC_RESULT) {
                            const res = parseImprovResult(p.data);
                            if (res.command === IMPROV.CMD_WIFI)
                                return { ok: true, state: IMPROV.PROVISIONED, urls: res.strings };
                        }
                    }
                    return null;
                }, joinMs, "joining the network");
                return r;
            }
            finally {
                pkt.fill(0);
                this._bin = "";                         // Improv packets are not shown in the console
            }
        });
    }
}

// ------------------------------------------------------------------------------------------------------- the console

// What a terminal shows of the shell's output, kept small: CR, LF, BS, ESC [K, ESC [nC / nD; other escape sequences
// and control bytes dropped. Text is UTF-8, decoded as it comes (a character may be split between two reads).
export class TermText {
    constructor(maxLines = 2000) {
        this.maxLines = maxLines;
        this.lines = [];                        // finished lines
        this.cur = [];                          // the line the cursor is on, one entry per character
        this.col = 0;
        this._dec = new TextDecoder("utf-8");
        this._esc = "";
    }

    feed(u8) {
        const s = this._dec.decode(u8, { stream: true });
        for (const ch of s) this._char(ch);
        if (this.lines.length > this.maxLines) this.lines.splice(0, this.lines.length - this.maxLines);
    }

    text() {
        return this.lines.join("\n") + (this.lines.length ? "\n" : "") + this.cur.join("");
    }

    _char(ch) {
        if (this._esc) {
            this._esc += ch;
            if (this._esc === "\x1b[" || (this._esc.length > 2 && /[0-9;]/.test(ch))) {
                if (this._esc.length > 16) this._esc = "";
                return;
            }
            if (this._esc.length === 2 && ch !== "[") {
                this._esc = "";
                return;
            }
            const m = /^\x1b\[([0-9;]*)([A-Za-z~])$/.exec(this._esc);
            this._esc = "";
            if (!m) return;
            const n = Math.max(1, parseInt(m[1] || "1", 10) || 1);
            if (m[2] === "K") this.cur.length = Math.min(this.cur.length, this.col);
            else if (m[2] === "D") this.col = Math.max(0, this.col - n);
            else if (m[2] === "C") this.col = Math.min(this.cur.length, this.col + n);
            return;
        }
        if (ch === "\x1b") {
            this._esc = ch;
            return;
        }
        if (ch === "\r") {
            this.col = 0;
            return;
        }
        if (ch === "\n") {
            this.lines.push(this.cur.join(""));
            this.cur = [];
            this.col = 0;
            return;
        }
        if (ch === "\b") {
            this.col = Math.max(0, this.col - 1);
            return;
        }
        if (ch < " " || ch === "\x7f") return;
        if (this.col < this.cur.length) this.cur[this.col] = ch;
        else this.cur.push(ch);
        this.col++;
    }
}
