// Tests of js/mini_proto.js: run with  node --test installer/test/
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// The board is test/mock_board.mjs (the shell's put / get / ls written after the firmware's; an Improv service written
// after the spec). Improv frames are also checked against bytes worked out by hand from the spec's example.

import { test, after } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import {
    MiniShell, ShellError, crc32, hex8, utf8, screen, parseLs, parseDf, parseVer, quoteWord, fileText, promptName,
    IMPROV, improvPacket, improvRpc, improvWifiRpc, improvResultData, parseImprovResult, improvChecksum, ImprovParser,
    TermText, bytesToBin, binToBytes,
} from "../js/mini_proto.js";
import { wire } from "./mock_board.mjs";

const QUIET = { quietMs: 30 };

function rand(n, seed = 1) {
    const b = new Uint8Array(n);
    let x = seed >>> 0;
    for (let i = 0; i < n; i++) {
        x = (x * 1664525 + 1013904223) >>> 0;
        b[i] = x >>> 24;
    }
    return b;
}

const live = new Set();                          // a failed test leaves its board running: stopped at the end
after(() => { for (const w of live) w.board.stop(); });

async function board(opts = {}) {
    const w = wire(MiniShell, opts, QUIET);
    live.add(w);
    w.idle = [];
    w.shell.onIdle = (u8) => w.idle.push(...u8);
    assert.equal(await w.shell.hello(5000), "mini");
    return w;
}

function end(w) {
    w.board.stop();
    return w.done;
}

// ------------------------------------------------------------------------------------------------- CRC-32

test("crc32 is zlib's", () => {
    assert.equal(crc32(utf8("")), 0);
    assert.equal(crc32(utf8("123456789")), 0xCBF43926);
    const b = rand(70000, 7);
    if (zlib.crc32) assert.equal(crc32(b), zlib.crc32(b));
    assert.equal(crc32(b.subarray(5000), crc32(b.subarray(0, 5000))), crc32(b));
    assert.equal(hex8(0xCBF43926), "CBF43926");
    assert.equal(hex8(0x1A), "0000001A");
});

// ------------------------------------------------------------------------------------------------- Improv frames

test("Improv: checksum = low byte of the sum of every byte before it, header included", () => {
    // current state READY, worked out by hand: I M P R O V = 477, + version 1 + type 1 + length 1 + data 2 = 482 = 0x1E2
    const p = improvPacket(IMPROV.CURRENT_STATE, [IMPROV.READY]);
    assert.deepEqual([...p], [0x49, 0x4D, 0x50, 0x52, 0x4F, 0x56, 0x01, 0x01, 0x01, 0x02, 0xE2, 0x0A]);
    // request current state (RPC 2, no data): IMPROV 01 03 02 02 00 E5, then the line feed the SDK sends
    assert.deepEqual([...improvRpc(IMPROV.CMD_STATE)],
        [0x49, 0x4D, 0x50, 0x52, 0x4F, 0x56, 0x01, 0x03, 0x02, 0x02, 0x00, 0xE5, 0x0A]);
    assert.equal(improvChecksum(p, p.length - 2), p[p.length - 2]);
    assert.equal(improvPacket(1, [2], false).length, 11);
});

test("Improv: the spec's Wi-Fi example, 01 1E 0C {MyWirelessAP} 10 {mysecurepassword}", () => {
    const p = improvWifiRpc("MyWirelessAP", "mysecurepassword");
    const ssid = [...utf8("MyWirelessAP")], pwd = [...utf8("mysecurepassword")];
    const rpc = [0x01, 0x1E, 0x0C, ...ssid, 0x10, ...pwd];
    assert.deepEqual([...p.subarray(0, 9)], [0x49, 0x4D, 0x50, 0x52, 0x4F, 0x56, 0x01, 0x03, 0x20]);
    assert.deepEqual([...p.subarray(9, 9 + 32)], rpc);
    assert.equal(p[41], 0xC1);                  // worked out by hand (sum of the 41 bytes before it, low byte)
    assert.equal(p[42], 0x0A);
    assert.equal(p.length, 43);
});

test("Improv: lengths are refused before anything is built", () => {
    assert.throws(() => improvWifiRpc("", "x"), ShellError);
    assert.throws(() => improvWifiRpc("x".repeat(33), "x"), ShellError);
    assert.throws(() => improvWifiRpc("net", "p".repeat(65)), ShellError);
    assert.equal(improvWifiRpc("x".repeat(32), "p".repeat(64)).length, 10 + 2 + 2 + 32 + 64 + 1);
    assert.equal(improvWifiRpc("open", "").length, 10 + 2 + 2 + 4 + 1);
});

test("Improv: RPC results, the spec's device-information example", () => {
    const strings = ["ESPHome", "2021.11.0", "esp32-s3-devkitc-1/esp32-s3", "Temperature Monitor"];
    const d = improvResultData(IMPROV.CMD_INFO, strings);
    assert.equal(d[0], 3);
    assert.equal(d[1], strings.reduce((n, s) => n + 1 + s.length, 0));
    assert.deepEqual(parseImprovResult(d), { command: 3, strings });
    assert.deepEqual(parseImprovResult(improvResultData(1, [])), { command: 1, strings: [] });
});

test("Improv parser: a packet counts only where a line starts (the SDK's rule)", () => {
    const got = [];
    const ps = new ImprovParser((p) => got.push(p));
    const pkt = improvPacket(IMPROV.CURRENT_STATE, [IMPROV.PROVISIONED], false);
    ps.push(utf8("boot text\r\n"));
    ps.push(pkt);                                                  // after a line feed: seen
    ps.push(utf8("\rmini> \x1b[K"));
    ps.push(pkt);                                                  // after the prompt, no line feed: not seen
    ps.push(utf8("\n"));
    const half = pkt.length >> 1;
    ps.push(pkt.subarray(0, half));                                // split over two reads: seen
    ps.push(pkt.subarray(half));
    const bad = Uint8Array.from(pkt);
    bad[bad.length - 1] ^= 0x55;
    ps.push(utf8("\n"));
    ps.push(bad);                                                  // a wrong checksum: dropped
    assert.equal(got.length, 2);
    assert.equal(got[0].type, IMPROV.CURRENT_STATE);
    assert.equal(got[0].data[0], IMPROV.PROVISIONED);
    assert.equal(ps.bad, 1);
});

// ------------------------------------------------------------------------------------------------- parsing

test("screen: echo, prompt and LOG lines left out, as mini_fs.py does", () => {
    const raw = bytesToBin(utf8("ls\r\n     12  a.js\r\n\r\x1b[KLOG 3 x\r\n       -  lib/\r\n-- /fs: 1 file(s), 12 byte(s) --\r\n\rmini> \x1b[K"));
    assert.deepEqual(screen(raw), ["     12  a.js", "       -  lib/", "-- /fs: 1 file(s), 12 byte(s) --"]);
    assert.equal(promptName(raw), "mini");
    const ls = parseLs(screen(raw));
    assert.equal(ls.path, "/fs");
    assert.deepEqual(ls.entries, [{ name: "a.js", dir: false, size: 12 }, { name: "lib", dir: true, size: null }]);
    assert.deepEqual(parseLs(["     345  /fs/main.js"]).file, { name: "/fs/main.js", dir: false, size: 345 });
    assert.match(parseLs(["ls: /fs/x -- No such file or directory"]).error, /No such file/);
    assert.deepEqual(parseDf(["df: /fs 8192 of 1048576 bytes used, 1040384 free"]),
        { fs: "/fs", used: 8192, total: 1048576, free: 1040384 });
    assert.deepEqual(parseVer(["AyMONmini 4.4.6.905 esp32s3-16mb-opi", "firmware : x"]), { ver: "4.4.6.905", image: "esp32s3-16mb-opi" });
    assert.equal(quoteWord("a b.txt"), '"a b.txt"');
    assert.equal(quoteWord("lib/x.js"), "lib/x.js");
    assert.throws(() => quoteWord('a"b'), ShellError);
    assert.equal(fileText(utf8("\u00e9t\u00e9 \u03a9 \u4e2d\n")), "\u00e9t\u00e9 \u03a9 \u4e2d\n");
    assert.equal(fileText(Uint8Array.of(0x41, 0, 0x42)), null);
    assert.equal(fileText(Uint8Array.of(0xC3, 0x28)), null);
    assert.deepEqual([...binToBytes(bytesToBin(Uint8Array.of(0, 255, 13, 10)))], [0, 255, 13, 10]);
});

test("TermText: what a terminal shows of the shell's output", () => {
    const t = new TermText();
    const parts = utf8("\rmini> \x1b[Kls\r\n     12  \u00e9a.js\r\n\rmini> \x1b[Kab\b \bc\x1b[D\x1b[K");
    for (let i = 0; i < parts.length; i += 3) t.feed(parts.subarray(i, i + 3));   // a character split between reads
    assert.equal(t.text(), "mini> ls\n     12  \u00e9a.js\nmini> a");
});

// ------------------------------------------------------------------------------------------------- against the board

test("put, ls, get: a text file and 30 KB of every byte value", async () => {
    const w = await board();
    const txt = utf8("// main.js\nvar n = 0;\nfunction tick(evt) { n++; }\n");
    let r = await w.shell.put("main.js", txt);
    assert.equal(r.ok, true, r.lines.join("|"));
    assert.equal(r.path, "/fs/main.js");
    assert.deepEqual(r.lines, [`put: /fs/main.js ${txt.length} bytes, crc32 ${hex8(crc32(txt))}`]);

    const big = rand(30 * 1024, 3);
    big.set(utf8("\r\n.IMPROV\x01\r\nmini> \x1b[K\r\n"), 2047);      // a block edge, line ends, a dot, a prompt
    const seen = [];
    const t0 = Date.now();
    r = await w.shell.put("data.bin", big, { onProgress: (a, n) => seen.push([a, n]) });
    const tput = Date.now() - t0;
    assert.equal(r.ok, true, r.lines.join("|"));
    assert.deepEqual(seen.at(-1), [big.length, big.length]);
    assert.equal(seen.length, 1 + Math.ceil(big.length / 2048));
    assert.deepEqual(w.board.files.get("/fs/data.bin"), big);

    const ls = await w.shell.ls();
    assert.equal(ls.path, "/fs");
    assert.deepEqual(ls.entries.map((e) => [e.name, e.size]), [["data.bin", big.length], ["main.js", txt.length]]);
    assert.equal(ls.files, 2);
    assert.equal(ls.bytes, big.length + txt.length);

    const t1 = Date.now();
    const g = await w.shell.get("data.bin");
    const tget = Date.now() - t1;
    assert.equal(g.ok, true, g.lines.join("|"));
    assert.deepEqual(g.data, big);
    assert.equal(g.size, big.length);
    assert.equal((await w.shell.get("/fs/main.js")).data.length, txt.length);
    console.log(`    30 KB (mock, no baud limit): put ${tput} ms, get ${tget} ms`);
    await end(w);
});

test("put across odd output pieces (7 bytes) and byte by byte", async () => {
    for (const chunk of [7, 1]) {
        const w = await board({ chunk });
        const data = rand(chunk === 1 ? 2100 : 5000, chunk);
        const r = await w.shell.put("x.bin", data);
        assert.equal(r.ok, true, `chunk ${chunk}: ` + r.lines.join("|"));
        const g = await w.shell.get("x.bin");
        assert.deepEqual(g.data, data);
        await end(w);
    }
});

test("put: LOG lines of another task between blocks, and a slow flash", async () => {
    const w = await board({ logEvery: 1, flashMs: 20 });
    const data = rand(9000, 9);
    const r = await w.shell.put("logged.bin", data);
    assert.equal(r.ok, true, r.lines.join("|"));
    assert.deepEqual(w.board.files.get("/fs/logged.bin"), data);
    assert.ok(r.lines.every((l) => !l.startsWith("LOG ")));
    await end(w);
});

test("put: an empty file, a name with spaces, a sub-directory", async () => {
    const w = await board();
    let r = await w.shell.put("empty.txt", new Uint8Array(0));
    assert.equal(r.ok, true, r.lines.join("|"));
    assert.equal((await w.shell.get("empty.txt")).data.length, 0);
    r = await w.shell.put("my notes.txt", "two words");
    assert.equal(r.ok, true, r.lines.join("|"));
    assert.equal(r.path, "/fs/my notes.txt");
    assert.equal(new TextDecoder().decode((await w.shell.get("my notes.txt")).data), "two words");
    r = await w.shell.cmd("mkdir lib");
    assert.deepEqual(r.lines, ["mkdir: /fs/lib"]);
    r = await w.shell.put("lib/drv.js", "// driver");
    assert.equal(r.ok, true);
    const ls = await w.shell.ls("lib");
    assert.equal(ls.path, "/fs/lib");
    assert.deepEqual(ls.entries, [{ name: "drv.js", dir: false, size: 9 }]);
    const root = await w.shell.ls("");
    assert.deepEqual(root.entries.find((e) => e.name === "lib"), { name: "lib", dir: true, size: null });
    await end(w);
});

test("put refused: a lost byte (3 s rule), a path outside /fs, a missing directory; the file stays", async () => {
    const w = await board({ putMs: 300 });
    const first = utf8("the first version\n");
    assert.equal((await w.shell.put("keep.txt", first)).ok, true);
    w.board.o.dropAfter = 2100;                 // the board loses one byte of the second block
    let r = await w.shell.put("keep.txt", rand(5000, 5));
    assert.equal(r.ok, false);
    assert.match(r.lines.join("\n"), /put: \/fs\/keep\.txt REFUSED -- 4095 of 5000 bytes came, then nothing/);
    assert.deepEqual(w.board.files.get("/fs/keep.txt"), first);
    w.board.o.dropAfter = -1;
    r = await w.shell.put("/etc/passwd", "x");
    assert.equal(r.ok, false);
    assert.deepEqual(r.lines, ["put: /etc/passwd -- not below /fs"]);
    r = await w.shell.put("nodir/x.txt", "x");
    assert.equal(r.ok, false);
    assert.match(r.lines[0], /No such file/);
    r = await w.shell.put("../x", "x");
    assert.equal(r.ok, false);
    assert.match(r.lines[0], /'\.\.' is not taken/);
    await end(w);
});

test("put refused in the middle of a block: the rest reached the line editor, the studio clears the line", async () => {
    const w = await board({ putMs: 300, gapAt: 3000 });
    const data = utf8("x".repeat(2500) + "\n" + "y".repeat(2499));          // no line end after byte 3000
    const t0 = Date.now();
    const r = await w.shell.put("cut.txt", data);
    assert.equal(r.ok, false);
    assert.ok(r.lines.some((l) => /^put: \/fs\/cut\.txt REFUSED -- 3000 of 5000 bytes came/.test(l)), r.lines.join("|"));
    assert.ok(Date.now() - t0 < 8000);
    assert.equal(w.board.files.has("/fs/cut.txt"), false);
    assert.deepEqual((await w.shell.cmd("1 + 2")).lines, ["3"]);
    await end(w);
});

test("get, cat, rm, mv, rmdir, df, script and errors", async () => {
    const w = await board();
    let g = await w.shell.get("none.js");
    assert.equal(g.ok, false);
    assert.deepEqual(g.lines, ["get: /fs/none.js -- No such file or directory"]);
    await w.shell.put("a.txt", "line one\n\u00e9t\u00e9 \u03a9 two");
    let r = await w.shell.cmd("cat a.txt");
    assert.deepEqual(r.lines, ["line one", "\u00e9t\u00e9 \u03a9 two"]);
    assert.equal(r.prompt, "mini");
    r = await w.shell.cmd("mv a.txt b.txt");
    assert.deepEqual(r.lines, ["mv: /fs/a.txt -> /fs/b.txt"]);
    r = await w.shell.cmd("rm b.txt");
    assert.deepEqual(r.lines, ["rm: /fs/b.txt removed"]);
    r = await w.shell.cmd("rm b.txt");
    assert.deepEqual(r.lines, ["rm: /fs/b.txt -- No such file or directory"]);
    await w.shell.cmd("mkdir d");
    r = await w.shell.cmd("rm d");
    assert.deepEqual(r.lines, ["rm: /fs/d -- is a directory (rmdir)"]);
    r = await w.shell.cmd("rmdir d");
    assert.deepEqual(r.lines, ["rmdir: /fs/d"]);
    const df = await w.shell.df();
    assert.deepEqual(df.df, { fs: "/fs", used: 0, total: 1 << 20, free: 1 << 20 });
    assert.deepEqual((await w.shell.cmd("1 + 2")).lines, ["3"]);
    assert.deepEqual((await w.shell.cmd("nonsense(")).lines, ["error: RES_ERR_PARSE"]);
    assert.deepEqual((await w.shell.cmd("stop")).lines, ["stop: the project stopped -- an empty document runs ('start' opens the project again)"]);
    assert.equal(parseVer((await w.shell.cmd("ver")).lines).ver, "4.4.6.900");
    await assert.rejects(w.shell.cmd("two\rlines"), ShellError);
    await end(w);
});

test("ls: 130 files = 128 listed and '(2 more not listed)'", async () => {
    const w = await board();
    for (let i = 0; i < 130; i++) w.board.files.set(`/fs/f${String(i).padStart(3, "0")}.txt`, new Uint8Array(i));
    const ls = await w.shell.ls();
    assert.equal(ls.entries.length, 128);
    assert.equal(ls.more, 2);
    assert.equal(ls.files, 128);
    await end(w);
});

test("operations run one at a time; idle bytes go to onIdle", async () => {
    const w = await board();
    const data = rand(6000, 11);
    const [p, l, c] = await Promise.all([w.shell.put("q.bin", data), w.shell.ls(), w.shell.cmd("1 + 2")]);
    assert.equal(p.ok, true);
    assert.equal(l.entries[0].name, "q.bin");
    assert.deepEqual(c.lines, ["3"]);
    w.idle.length = 0;
    w.board.print("LOG 3 while idle");
    await new Promise((r) => setTimeout(r, 50));
    assert.match(new TextDecoder().decode(Uint8Array.from(w.idle)), /LOG 3 while idle/);
    // an Improv packet that comes while nothing waits (a late state change) is no console text; a line that only
    // starts like one is
    w.idle.length = 0;
    w.board.improvSend(IMPROV.CURRENT_STATE, [IMPROV.READY]);
    w.board.print("IMPORTANT: a log line");
    w.board.write("\r\nI");
    await new Promise((r) => setTimeout(r, 250));
    const t = new TextDecoder().decode(Uint8Array.from(w.idle));
    assert.ok(!t.includes("IMPROV"), JSON.stringify(t));
    assert.match(t, /IMPORTANT: a log line/);
    assert.ok(t.endsWith("\r\nI"), JSON.stringify(t));
    await end(w);
});

test("Improv Wi-Fi: joined, refused, and a board without Improv gets no secret", async () => {
    let w = await board();
    const states = [];
    let r = await w.shell.improvWifi("TestNet", "test-password-1", { onState: (s) => states.push(s) });
    assert.equal(r.ok, true, r.error);
    assert.deepEqual(r.urls, []);
    assert.deepEqual(w.board.wifi, { ssid: "TestNet", pwdLen: 15, pwdOk: true });
    assert.deepEqual(states, [IMPROV.READY, IMPROV.PROVISIONING, IMPROV.PROVISIONED]);
    assert.deepEqual(w.board.improvGot, [IMPROV.CMD_STATE, IMPROV.CMD_WIFI]);
    assert.deepEqual(w.board.lines, []);                 // the shell ran no line of it
    assert.deepEqual((await w.shell.cmd("1 + 2")).lines, ["3"]);

    r = await w.shell.improvWifi("TestNet", "wrong-password");
    assert.equal(r.ok, false);
    assert.equal(r.error, "the board could not join the network");
    await end(w);

    w = await board({ improv: false });                  // an image without Improv: the shell sees the bytes
    r = await w.shell.improvWifi("TestNet", "test-password-1", { stateMs: 1500 });
    assert.equal(r.ok, false);
    assert.match(r.error, /no Improv answer: nothing was sent/);
    const typed = Buffer.from(w.board.typed).toString("latin1");
    assert.ok(!typed.includes("test-password-1") && !typed.includes("TestNet"), "the secret reached the shell");
    assert.ok(w.board.lines.every((l) => !l.includes("test-password")));
    assert.deepEqual((await w.shell.cmd("1 + 2")).lines, ["3"]);   // the shell still answers
    await end(w);
});

test("a closed port fails what waits", async () => {
    const w = await board();
    w.board.stop();
    const p = w.shell.cmd("1 + 2", 5000);
    setTimeout(() => w.shell.close("the port closed"), 50);
    await assert.rejects(p, /the port closed/);
    await w.done;
});
