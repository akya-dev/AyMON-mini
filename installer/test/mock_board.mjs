// A simulated AyMONmini board for the studio's tests: the shell's line editor and its file verbs (ls, cat, put, get,
// rm, mv, mkdir, rmdir, df) written after the firmware's shell, byte for byte where the studio depends on it, over an
// in-memory file system below "/fs"; and an Improv Wi-Fi serial service as the spec asks for one.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// It runs as its own async loop, as the board's shell task does: it reads what the host wrote with a time-out and
// writes its output back through host(Uint8Array), cut into pieces of `chunk` bytes (a USB packet, a UART read).
// Plain JavaScript (no Node API): a page can run it behind a fake serial port too.

const SH_PUT_BLK = 2048;
const SH_LS_MAX = 128;
const SH_LINE = 1024;
const SH_PATH = 160;

const enc = new TextEncoder();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tick = typeof setImmediate === "function" ? (r) => setImmediate(r) : (r) => setTimeout(r, 0);

function crc32(b) {
    let c = 0xFFFFFFFF;
    for (const x of b) {
        c ^= x;
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & (0 - (c & 1)));
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
}
const X8 = (n) => (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
const pad8 = (n) => String(n).padStart(8, " ");
const dec = new TextDecoder("utf-8");
function cmpBytes(a, b) {                       // strcmp's order (the names' UTF-8 bytes)
    const x = enc.encode(a), y = enc.encode(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
    return x.length - y.length;
}

export class MockBoard {
    // opts: putMs (3000 as the board), chunk (output piece size), improv (true = answers Improv), logEvery (a LOG line
    // after every N blocks of a put), flashMs (time a block's write takes), dropAfter (that byte of a put's data is lost),
    // gapAt (a put stops reading at that byte), fsTotal (df's size)
    constructor(host, opts = {}) {
        this.host = host;
        this.o = Object.assign({ putMs: 3000, chunk: 64, improv: true, logEvery: 0, flashMs: 0, dropAfter: -1,
            gapAt: -1, fsTotal: 1 << 20, prompt: "mini" }, opts);
        this.fs = "/fs";
        this.files = new Map();                 // path -> Uint8Array
        this.dirs = new Set(["/fs"]);
        this.inq = [];                          // bytes the host wrote, not read yet
        this.rbuf = [];
        this.rpos = 0;
        this.wake = null;
        this.line = [];
        this.lastCr = false;
        this.esc = 0;
        this.shown = false;
        this.typed = [];                        // every byte that reached the line editor (Improv packets taken out)
        this.lines = [];                        // every line run
        this.improvGot = [];                    // RPC commands received
        this.wifi = null;                       // { ssid, pwdLen } of the last Wi-Fi request (the password not kept)
        this.state = 2;                         // Improv: READY
        this.out = Promise.resolve();
        this.stopped = false;
        this._imp = [];                         // Improv: bytes of a packet being read
        this._impLineStart = true;
    }

    // ------------------------------------------------------------------ the wire

    input(u8) {
        for (const b of u8) this.inq.push(b);
        if (this.wake) {
            const w = this.wake;
            this.wake = null;
            w();
        }
    }

    write(bytes) {
        if (typeof bytes === "string") bytes = enc.encode(bytes);
        const copy = Uint8Array.from(bytes);
        this.out = this.out.then(async () => {
            for (let i = 0; i < copy.length; i += this.o.chunk) {
                this.host(copy.subarray(i, i + this.o.chunk));
                await new Promise(tick);
            }
        });
    }

    // io.read: up to 4096 bytes waiting at most ms; the Improv service takes its packets out first (the firmware
    // does it before the line editor sees them)
    async read(ms) {
        const end = Date.now() + ms;
        for (;;) {
            const got = this._takeInput();
            if (got.length) return got;
            if (this.stopped) return null;
            const left = end - Date.now();
            if (left <= 0) return [];
            await new Promise((r) => {
                const t = setTimeout(() => { this.wake = null; r(); }, left);
                this.wake = () => { clearTimeout(t); r(); };
            });
        }
    }

    _takeInput() {
        const raw = this.inq.splice(0, 4096);
        if (!this.o.improv || this.inPut) return raw;
        const keep = [];
        for (const b of raw) {
            if (this._impEatLf) {                       // the line feed a client sends after a packet is the packet's
                this._impEatLf = false;
                if (b === 10) continue;
            }
            if (this._imp.length || (this._impLineStart && b === 0x49)) {
                this._imp.push(b);
                if (this._imp.length <= 6 && this._imp[this._imp.length - 1] !== "IMPROV".charCodeAt(this._imp.length - 1)) {
                    keep.push(...this._imp);            // not a packet: the bytes are the shell's
                    this._imp = [];
                    this._impLineStart = (b === 10 || b === 13);
                    continue;
                }
                if (this._imp.length >= 9 && this._imp.length === 10 + this._imp[8]) {
                    this._improv(this._imp);
                    this._imp = [];
                    this._impLineStart = true;
                    this._impEatLf = true;
                }
                continue;
            }
            keep.push(b);
            this._impLineStart = (b === 10 || b === 13);
        }
        return keep;
    }

    async getc(ms) {
        if (this.rpos < this.rbuf.length) return this.rbuf[this.rpos++];
        const n = await this.read(ms);
        if (n === null) return -2;
        if (n.length === 0) return -1;
        this.rbuf = n;
        this.rpos = 1;
        return n[0];
    }

    // ------------------------------------------------------------------ output as the shell writes it

    out_(s) {
        this.write(s);
    }

    // the shell's txt(): every "\n" not after a "\r" goes as "\r\n" (on bytes, as the firmware does it)
    txtBytes(b) {
        const o = [];
        for (let i = 0; i < b.length; i++) {
            if (b[i] === 10 && (i === 0 || b[i - 1] !== 13)) o.push(13);
            o.push(b[i]);
        }
        this.write(Uint8Array.from(o));
    }

    txt(s) {
        this.txtBytes(enc.encode(s));
    }

    promptText() {
        return `${this.o.prompt}> `;
    }

    draw() {
        this.write(Uint8Array.from([...enc.encode("\r" + this.promptText()), ...this.line, 0x1B, 0x5B, 0x4B]));
        this.shown = true;
    }

    // another task's line (a LOG record)
    print(text) {
        this.txt((this.shown ? "\r\x1b[K" : "") + text + "\n");
        if (this.shown) this.draw();
    }

    // ------------------------------------------------------------------ the loop

    async run() {
        this.txt("AyMONmini 4.4.6.900 mock\n");
        this.draw();
        for (;;) {
            const c = await this.getc(50);
            if (c === -2) return;
            if (c < 0) continue;
            await this.key(c);
        }
    }

    stop() {
        this.stopped = true;
        if (this.wake) this.wake();
    }

    async key(c) {
        this.typed.push(c);
        if (this.esc === 1) { this.esc = (c === 0x5B) ? 2 : 0; return; }
        if (this.esc === 2) { if (!((c >= 0x30 && c <= 0x39) || c === 0x3B)) this.esc = 0; return; }
        const cr = this.lastCr;
        this.lastCr = false;
        switch (c) {
        case 0x0D: this.lastCr = true; await this.lineDone(); return;
        case 0x0A: if (!cr) await this.lineDone(); return;
        case 0x1B: this.esc = 1; return;
        case 0x03: this.out_("^C\r\n"); this.line = []; this.draw(); return;
        case 0x15: this.line = []; this.draw(); return;
        case 0x08: case 0x7F:
            if (this.line.length) { this.line.pop(); this.out_("\b \b"); }
            return;
        default: break;
        }
        if (c < 0x20) return;
        if (this.line.length >= SH_LINE - 1) return;
        this.line.push(c);
        this.write(Uint8Array.of(c));
    }

    async lineDone() {
        this.out_("\r\n");
        this.shown = false;
        const l = dec.decode(Uint8Array.from(this.line));
        this.line = [];
        await this.runLine(l);
        this.draw();
    }

    // ------------------------------------------------------------------ verbs

    pathOf(a, verb) {
        const fs = this.fs;
        let p;
        if (!a) p = fs;
        else if (a[0] === "/") {
            if (!a.startsWith(fs) || (a.length > fs.length && a[fs.length] !== "/")) {
                this.txt(`${verb}: ${a} -- not below ${fs}\n`);
                return null;
            }
            p = a;
        }
        else p = fs + "/" + a;
        if (enc.encode(p).length >= SH_PATH) { this.txt(`${verb}: the path is too long\n`); return null; }
        while (p.length > fs.length + 1 && p.endsWith("/")) p = p.slice(0, -1);
        if (p.split("/").includes("..")) { this.txt(`${verb}: ${a} -- '..' is not taken\n`); return null; }
        return p;
    }

    words(s, max) {
        const w = [];
        let i = 0;
        while (i < s.length && w.length < max) {
            while (s[i] === " " || s[i] === "\t") i++;
            if (i >= s.length) break;
            let j;
            if (s[i] === '"') { j = s.indexOf('"', i + 1); if (j < 0) j = s.length; w.push(s.slice(i + 1, j)); i = j + 1; }
            else { j = i; while (j < s.length && s[j] !== " " && s[j] !== "\t") j++; w.push(s.slice(i, j)); i = j + 1; }
        }
        return w;
    }

    parentOk(p) {
        return this.dirs.has(p.slice(0, p.lastIndexOf("/")));
    }

    async runLine(l) {
        l = l.replace(/^[ \t]+|[ \t]+$/g, "");
        if (!l) return;
        this.lines.push(l);
        const verb = (v) => (l === v || l.startsWith(v + " ") || l.startsWith(v + "\t")) ? l.slice(v.length) : null;
        let a;
        if ((a = verb("ls")) !== null) return this.vLs(a);
        if ((a = verb("cat")) !== null) return this.vCat(a);
        if ((a = verb("put")) !== null) return this.vPut(a);
        if ((a = verb("get")) !== null) return this.vGet(a);
        if ((a = verb("rm")) !== null) return this.vRm(a);
        if ((a = verb("mv")) !== null) return this.vMv(a);
        if ((a = verb("mkdir")) !== null) return this.vDir(a, true);
        if ((a = verb("rmdir")) !== null) return this.vDir(a, false);
        if (l === "df") return this.vDf();
        if (l === "ver") { this.txt("AyMONmini 4.4.6.900 mock\nfirmware : AyMONmini\n"); return; }
        if (l === "stop") { this.print("stop: the project stopped -- an empty document runs ('start' opens the project again)"); return; }
        if (l === "start") { this.print("OPEN main.js"); return; }
        if (l === "1 + 2") { this.txt("3\n"); return; }
        this.txt("error: RES_ERR_PARSE\n");
    }

    vLs(arg) {
        const w = this.words(arg, 1);
        const p = this.pathOf(w[0], "ls");
        if (p === null) return;
        if (this.files.has(p)) { this.txt(`${pad8(this.files.get(p).length)}  ${p}\n`); return; }
        if (!this.dirs.has(p)) { this.txt(`ls: ${p} -- No such file or directory\n`); return; }
        const names = [];
        let more = 0;
        const kids = [...this.files.keys(), ...this.dirs].filter((q) => q.startsWith(p + "/") && !q.slice(p.length + 1).includes("/"));
        for (const q of kids) {
            if (names.length === SH_LS_MAX) { more++; continue; }
            names.push(q.slice(p.length + 1));
        }
        names.sort(cmpBytes);
        let bytes = 0, files = 0;
        for (const n of names) {
            const f = p + "/" + n;
            if (this.dirs.has(f)) this.txt(`       -  ${n}/\n`);
            else {
                const sz = this.files.get(f).length;
                this.txt(`${pad8(sz)}  ${n}\n`);
                bytes += sz;
                files++;
            }
        }
        if (more) this.txt(`(${more} more not listed)\n`);
        this.txt(`-- ${p}: ${files} file(s), ${bytes} byte(s) --\n`);
    }

    vCat(arg) {
        const w = this.words(arg, 1);
        if (w.length !== 1) { this.txt("usage: cat FILE\n"); return; }
        const p = this.pathOf(w[0], "cat");
        if (p === null) return;
        const f = this.files.get(p);
        if (!f) { this.txt(`cat: ${p} -- No such file or directory\n`); return; }
        let last = 10;
        for (let i = 0; i < f.length; i += 256) {
            const piece = f.subarray(i, i + 256);
            const z = piece.indexOf(0);
            this.txtBytes(z >= 0 ? piece.subarray(0, z) : piece);
            last = piece[piece.length - 1];
        }
        if (last !== 10) this.out_("\r\n");
    }

    async vPut(arg) {
        const w = this.words(arg, 3);
        if (w.length < 2) { this.txt("usage: put FILE SIZE [CRC]  -- then the SIZE bytes, nothing else\n"); return; }
        const p = this.pathOf(w[0], "put");
        if (p === null) return;
        if (!/^\d+$/.test(w[1])) { this.txt(`put: ${p} -- the size '${w[1]}' is no number\n`); return; }
        const size = parseInt(w[1], 10);
        const hasCrc = w.length >= 3;
        const want = hasCrc ? (parseInt(w[2], 16) >>> 0) : 0;
        if (this.dirs.has(p)) { this.txt(`put: ${p} -- is a directory\n`); return; }
        if (!this.parentOk(p)) { this.txt(`put: ${p}.part -- No such file or directory\n`); return; }
        this.inPut = true;
        if (this.lastCr) {                      // a line ended by CR may be followed by its LF
            const c = await this.getc(20);
            if (c >= 0 && c !== 10) this.rpos--;
            this.lastCr = false;
        }
        this.txt(`put: send ${size} bytes in blocks of ${SH_PUT_BLK}, each after a dot\n`);
        const body = [];
        let got = 0, gone = false, blocks = 0, dropped = 0;
        while (got < size && !gone) {
            const need = Math.min(SH_PUT_BLK, size - got);
            let k = 0;
            this.out_(".");
            const take = (x) => {                     // dropAfter: that byte of the file is lost on the wire, once
                if (this.o.dropAfter >= 0 && got + k === this.o.dropAfter && dropped === 0) { dropped++; return; }
                body.push(x);
                k++;
            };
            // gapAt: the read ends there as if the line were gone (mini_sim ends it at two Ctrl-C in a row); the rest of
            // the block stays in the input and reaches the line editor
            const gap = () => this.o.gapAt >= 0 && got + k === this.o.gapAt;
            while (k < need && !gone) {
                if (gap()) { gone = true; break; }
                const c = await this.getc(this.o.putMs);
                if (c < 0) { gone = true; break; }
                take(c);
                while (k < need && this.rpos < this.rbuf.length) {
                    if (gap()) { gone = true; break; }
                    take(this.rbuf[this.rpos++]);
                }
            }
            got += k;
            blocks++;
            if (this.o.flashMs) await sleep(this.o.flashMs);
            if (this.o.logEvery && blocks % this.o.logEvery === 0 && got < size) this.print(`LOG 3 a line from another task after block ${blocks}`);
        }
        this.inPut = false;
        this.out_("\r\n");
        const data = Uint8Array.from(body);
        const crc = crc32(data);
        if (got < size) {
            this.txt(`put: ${p} REFUSED -- ${got} of ${size} bytes came, then nothing for ${this.o.putMs / 1000 | 0} s; the file is as it was\n`);
            return;
        }
        if (hasCrc && crc !== want) {
            this.txt(`put: ${p} REFUSED -- crc32 ${X8(crc)}, the sender said ${X8(want)}; the file is as it was\n`);
            return;
        }
        this.files.set(p, data);
        this.txt(`put: ${p} ${size} bytes, crc32 ${X8(crc)}\n`);
    }

    vGet(arg) {
        const w = this.words(arg, 1);
        if (w.length !== 1) { this.txt("usage: get FILE\n"); return; }
        const p = this.pathOf(w[0], "get");
        if (p === null) return;
        const f = this.files.get(p);
        if (!f) { this.txt(`get: ${p} -- No such file or directory\n`); return; }
        this.txt(`get: ${p} ${f.length} bytes, crc32 ${X8(crc32(f))}\n`);
        this.write(f);
        this.out_("\r\n");
    }

    vRm(arg) {
        const w = this.words(arg, 1);
        if (w.length !== 1) { this.txt("usage: rm FILE\n"); return; }
        const p = this.pathOf(w[0], "rm");
        if (p === null) return;
        if (this.dirs.has(p)) { this.txt(`rm: ${p} -- is a directory (rmdir)\n`); return; }
        if (!this.files.delete(p)) this.txt(`rm: ${p} -- No such file or directory\n`);
        else this.txt(`rm: ${p} removed\n`);
    }

    vMv(arg) {
        const w = this.words(arg, 2);
        if (w.length !== 2) { this.txt("usage: mv FROM TO\n"); return; }
        const a = this.pathOf(w[0], "mv");
        if (a === null) return;
        const b = this.pathOf(w[1], "mv");
        if (b === null) return;
        if (!this.files.has(a)) { this.txt(`mv: ${a} -> ${b} -- No such file or directory\n`); return; }
        this.files.set(b, this.files.get(a));
        this.files.delete(a);
        this.txt(`mv: ${a} -> ${b}\n`);
    }

    vDir(arg, make) {
        const verb = make ? "mkdir" : "rmdir";
        const w = this.words(arg, 1);
        if (w.length !== 1) { this.txt(`usage: ${verb} DIR\n`); return; }
        const p = this.pathOf(w[0], verb);
        if (p === null) return;
        if (make) {
            if (this.dirs.has(p) || this.files.has(p)) { this.txt(`mkdir: ${p} -- File exists\n`); return; }
            if (!this.parentOk(p)) { this.txt(`mkdir: ${p} -- No such file or directory\n`); return; }
            this.dirs.add(p);
        }
        else {
            if (!this.dirs.has(p)) { this.txt(`rmdir: ${p} -- No such file or directory\n`); return; }
            if ([...this.files.keys(), ...this.dirs].some((q) => q.startsWith(p + "/"))) { this.txt(`rmdir: ${p} -- Directory not empty\n`); return; }
            this.dirs.delete(p);
        }
        this.txt(`${verb}: ${p}\n`);
    }

    vDf() {
        let used = 0;
        for (const f of this.files.values()) used += f.length;
        this.txt(`df: ${this.fs} ${used} of ${this.o.fsTotal} bytes used, ${Math.max(0, this.o.fsTotal - used)} free\n`);
    }

    // ------------------------------------------------------------------ Improv (the spec's device side)

    improvSend(type, data) {
        const p = [0x49, 0x4D, 0x50, 0x52, 0x4F, 0x56, 1, type, data.length, ...data];
        let s = 0;
        for (const b of p) s += b;
        p.push(s & 0xFF, 10);
        this.write(Uint8Array.from([10, ...p]));             // a line feed first: the client reads packets at a line start
    }

    improvResult(cmd, strings) {
        const parts = strings.map((s) => enc.encode(s));
        const total = parts.reduce((n, s) => n + 1 + s.length, 0);
        const d = [cmd, total];
        for (const s of parts) d.push(s.length, ...s);
        this.improvSend(4, d);
    }

    _improv(pkt) {
        const n = pkt[8];
        let s = 0;
        for (let i = 0; i < 9 + n; i++) s += pkt[i];
        if (pkt[6] !== 1 || (s & 0xFF) !== pkt[9 + n] || pkt[7] !== 3) { this.improvSend(2, [1]); return; }
        const d = pkt.slice(9, 9 + n);
        const cmd = d[0];
        this.improvGot.push(cmd);
        if (cmd === 2) {
            this.improvSend(1, [this.state]);
            if (this.state === 4) this.improvResult(2, []);
            return;
        }
        if (cmd === 1) {
            const sl = d[2], ssid = dec.decode(Uint8Array.from(d.slice(3, 3 + sl)));
            const pl = d[3 + sl], pwd = dec.decode(Uint8Array.from(d.slice(4 + sl, 4 + sl + pl)));
            this.wifi = { ssid, pwdLen: pl, pwdOk: pwd === "test-password-1" };
            this.improvSend(2, [0]);
            this.state = 3;
            this.improvSend(1, [3]);
            setTimeout(() => {
                if (ssid === "TestNet" && this.wifi.pwdOk) {
                    this.state = 4;
                    this.improvSend(1, [4]);
                    this.improvResult(1, []);
                }
                else {
                    this.state = 2;
                    this.improvSend(2, [3]);
                    this.improvSend(1, [2]);
                }
            }, 150);
            return;
        }
        if (cmd === 3) { this.improvResult(3, ["AyMONmini mock", "4.4.6.900", "ESP32-S3", "mini"]); return; }
        this.improvSend(2, [2]);
    }
}

// a host and a board wired together: the shell's write goes to the board, the board's output to shell.feed()
export function wire(MiniShell, opts = {}, shellOpts = {}) {
    let shell = null;
    const board = new MockBoard((u8) => shell.feed(u8), opts);
    shell = new MiniShell(async (u8) => { board.input(u8); }, shellOpts);
    const done = board.run();
    return { shell, board, done };
}
