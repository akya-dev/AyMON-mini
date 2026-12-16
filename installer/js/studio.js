// AyMONmini studio: Web Serial, the file panel, the editor, the console and the Wi-Fi dialog.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin
//
// The protocol is js/mini_proto.js; this file is the page around it. Nothing here stores or logs the Wi-Fi password:
// it is read from its field once, handed to the module, and the field is cleared.

import { MiniShell, ShellError, TermText, fileText, parseVer, quoteWord, utf8, IMPROV_STATE_TEXT, BAUD } from "./mini_proto.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const S = {
    port: null,
    shell: null,
    reading: false,
    wq: Promise.resolve(),
    cwd: "",                    // relative to the board's file system ("" = its top)
    sel: null,                  // the entry chosen in the list { name, dir, size }
    openPath: null,             // the file in the editor
    openBin: null,              // a binary file's bytes (shown as a note, kept for Download)
    dirty: false,
    prompt: "mini",
    idleTail: "",               // the last idle bytes as text, for safe mode's "safe> "
};

const term = new TermText(3000);
let drawPending = false;

function draw() {
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(() => {
        drawPending = false;
        const c = $("console");
        const atEnd = c.scrollTop + c.clientHeight >= c.scrollHeight - 4;
        c.textContent = term.text();
        if (atEnd) c.scrollTop = c.scrollHeight;
    });
}

function show(bytes) {
    term.feed(bytes);
    draw();
}

// a line of the page's own in the console, above the prompt
function note(text) {
    show(utf8(`\r\x1b[K-- ${text}\r\n\r${S.prompt}> \x1b[K`));
}

function opText(text) {
    $("op").textContent = text;
}

function progress(done, total) {
    const p = $("progress");
    if (total === null) { p.classList.add("hidden"); return; }
    p.classList.remove("hidden");
    p.max = Math.max(1, total);
    p.value = done;
}

function connected(on) {
    for (const id of ["disconnect", "up", "refresh", "mkdir", "upload", "df", "path", "new", "editor", "ctrlc", "safe",
        "stop", "start", "reboot", "reset", "wifi", "line", "send"]) $(id).disabled = !on;
    $("connect").disabled = on;
    $("state").textContent = on ? "connected" : "not connected";
    $("state").classList.toggle("on", on);
    if (!on) {
        $("save").disabled = true;
        $("rm").disabled = true;
        $("download").disabled = true;
    }
    else selectionButtons();
}

function selectionButtons() {
    $("rm").disabled = !S.sel;
    $("download").disabled = !(S.sel && !S.sel.dir);
    $("save").disabled = !$("path").value.trim();
}

function join(dir, name) {
    return dir ? dir + "/" + name : name;
}

// ------------------------------------------------------------------------------------------------- the port

function write(u8) {
    const run = async () => {
        if (!S.port || !S.port.writable) throw new ShellError("the port is not open");
        const w = S.port.writable.getWriter();
        try {
            await w.write(u8);
        }
        finally {
            w.releaseLock();
        }
    };
    const r = S.wq.then(run, run);
    S.wq = r.catch(() => {});
    return r;
}

async function readLoop() {
    S.reading = true;
    while (S.port && S.port.readable) {
        const reader = S.port.readable.getReader();
        S.reader = reader;
        try {
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value) S.shell.feed(value);
            }
        }
        catch (e) {
            // a framing error or an overrun keeps the port (a new stream comes); a lost device ends the loop
            if (S.port && S.port.readable) note("read: " + e.message);
        }
        finally {
            reader.releaseLock();
            S.reader = null;
        }
        if (S.closing) break;
    }
    S.reading = false;
    if (S.shell) S.shell.close("the board's port closed");
    if (!S.closing) {
        note("the board's port went away (a restart of a board that uses its own USB makes a new port): press Connect again");
        closePort();                            // not awaited: closePort waits for this loop to end
    }
}

async function closePort() {
    if (S.closing) return;
    S.closing = true;
    try {
        if (S.reader) await S.reader.cancel();
    }
    catch { /* gone */ }
    if (S.readDone) await S.readDone.catch(() => {});
    try {
        if (S.port) await S.port.close();
    }
    catch { /* gone */ }
    S.port = null;
    S.shell = null;
    S.readDone = null;
    S.closing = false;
    connected(false);
}

async function connect() {
    if (!("serial" in navigator)) return;
    let port;
    try {
        port = await navigator.serial.requestPort();
    }
    catch {
        return;                                 // no port chosen
    }
    try {
        await port.open({ baudRate: BAUD, bufferSize: 32768 });
    }
    catch (e) {
        note(`the port did not open: ${e.message} (another program or tab may hold it)`);
        return;
    }
    S.port = port;
    S.wq = Promise.resolve();
    S.shell = new MiniShell(write);
    S.shell.onIdle = (u8) => {
        show(u8);
        S.idleTail = (S.idleTail + String.fromCharCode.apply(null, u8)).slice(-200);
    };
    S.readDone = readLoop();
    connected(true);
    try {
        S.prompt = (await S.shell.hello(5000)) || "mini";
    }
    catch (e) {
        note("no shell prompt in 5 s: a script may hold the console (try Safe mode), or this is not an AyMONmini board");
        return;
    }
    await runCmd("ver", { quiet: true }).then((r) => {
        const v = r && parseVer(r.lines);
        $("ver").textContent = v ? `AyMONmini ${v.ver} ${v.image}` : (r && r.lines[0]) || "";
    });
    await refresh();
}

navigator.serial?.addEventListener?.("disconnect", (ev) => {
    if (S.port && ev.target === S.port) closePort();
});

// ------------------------------------------------------------------------------------------------- shell commands

// a command line; its bytes shown as a terminal shows them (unless quiet); the answer or null
async function runCmd(line, { quiet = false, ms = 30000 } = {}) {
    if (!S.shell) return null;
    try {
        const r = await S.shell.cmd(line, ms);
        if (r.prompt) S.prompt = r.prompt;
        if (!quiet) show(r.raw);
        return r;
    }
    catch (e) {
        note(`${line}: ${e.message}`);
        return null;
    }
}

async function refresh() {
    if (!S.shell) return;
    let r;
    try {
        r = await S.shell.ls(S.cwd);
    }
    catch (e) {
        note("ls: " + e.message);
        return;
    }
    const list = $("files");
    list.textContent = "";
    S.sel = null;
    selectionButtons();
    if (r.error) {
        $("cwd").textContent = S.cwd || "/";
        $("summary").textContent = r.error;
        return;
    }
    $("cwd").textContent = r.path;
    const entries = [...r.entries.filter((e) => e.dir), ...r.entries.filter((e) => !e.dir)];
    for (const e of entries) {
        const li = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = e.dir ? e.name + "/" : e.name;
        const size = document.createElement("span");
        size.className = "size";
        size.textContent = e.dir ? "" : String(e.size);
        li.append(name, size);
        if (!e.dir && join(S.cwd, e.name) === S.openPath) li.classList.add("open");
        li.addEventListener("click", () => {
            for (const x of list.children) x.classList.remove("open");
            li.classList.add("open");
            S.sel = e;
            selectionButtons();
        });
        li.addEventListener("dblclick", () => (e.dir ? cd(join(S.cwd, e.name)) : openFile(join(S.cwd, e.name))));
        list.append(li);
    }
    $("summary").textContent = `${r.files} file(s), ${r.bytes} byte(s)` + (r.more ? `, ${r.more} more not listed` : "") +
        " -- double-click to open";
}

function cd(dir) {
    S.cwd = dir;
    return refresh();
}

function okToDrop() {
    return !S.dirty || confirm(`${S.openPath || "The editor"} has changes that are not on the board. Drop them?`);
}

async function openFile(path) {
    if (!okToDrop()) return;
    opText("reading " + path);
    try {
        const r = await S.shell.get(path, { onProgress: progress });
        if (!r.ok) {
            note(r.lines.join(" / "));
            opText("");
            return;
        }
        const t = fileText(r.data);
        S.openPath = path;
        $("path").value = path;
        if (t === null) {
            S.openBin = r.data;
            $("editor").value = "";
            $("editor").placeholder = `${path}: ${r.size} bytes that are not UTF-8 text -- not shown here (Download keeps them)`;
            $("editor").disabled = true;
        }
        else {
            S.openBin = null;
            $("editor").disabled = false;
            $("editor").value = t;
        }
        S.dirty = false;
        opText(`${path}: ${r.size} bytes, crc32 ${r.crc.toString(16).toUpperCase().padStart(8, "0")}`);
    }
    catch (e) {
        note("get: " + e.message);
        opText("");
    }
    finally {
        progress(0, null);
        selectionButtons();
    }
}

async function putFile(path, data) {
    opText(`writing ${path} (${data.length} bytes)`);
    try {
        const r = await S.shell.put(path, data, { onProgress: progress });
        note(r.lines.join(" / ") || "put: no answer");
        opText(r.ok ? `${r.path}: ${r.size} bytes written` : "not written -- see the console");
        return r.ok;
    }
    catch (e) {
        note("put: " + e.message);
        opText("not written");
        return false;
    }
    finally {
        progress(0, null);
    }
}

async function save() {
    const path = $("path").value.trim();
    if (!path) return;
    try {
        quoteWord(path);
    }
    catch (e) {
        opText(e.message);
        return;
    }
    if (S.openBin && path === S.openPath) {
        opText("a binary file is not saved from the editor");
        return;
    }
    if (await putFile(path, utf8($("editor").value))) {
        S.openPath = path;
        S.dirty = false;
        await refresh();
    }
}

async function upload(file) {
    const data = new Uint8Array(await file.arrayBuffer());
    const path = join(S.cwd, file.name);
    try {
        quoteWord(path);
    }
    catch (e) {
        opText(e.message);
        return;
    }
    if (await putFile(path, data)) await refresh();
}

async function download() {
    if (!S.sel || S.sel.dir) return;
    const path = join(S.cwd, S.sel.name);
    let data = (path === S.openPath && S.openBin) ? S.openBin : null;
    if (!data) {
        const r = await S.shell.get(path, { onProgress: progress }).catch((e) => ({ ok: false, lines: [e.message] }));
        progress(0, null);
        if (!r.ok) { note(r.lines.join(" / ")); return; }
        data = r.data;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
    a.download = S.sel.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function remove() {
    if (!S.sel) return;
    const path = join(S.cwd, S.sel.name);
    if (!confirm(`Delete ${path} on the board? It cannot be brought back.`)) return;
    await runCmd(`${S.sel.dir ? "rmdir" : "rm"} ${quoteWord(path)}`);
    await refresh();
}

async function mkdir() {
    const name = prompt("New folder in " + (S.cwd || "the top directory") + ":");
    if (!name) return;
    try {
        await runCmd("mkdir " + quoteWord(join(S.cwd, name.trim())));
    }
    catch (e) {
        note(e.message);
    }
    await refresh();
}

// ------------------------------------------------------------------------------------------------- restart, safe mode

async function rtsReset() {
    if (!S.port) return;
    try {
        await S.port.setSignals({ dataTerminalReady: false, requestToSend: true });
        await sleep(100);
        await S.port.setSignals({ requestToSend: false });
        note("reset by the RTS line");
    }
    catch (e) {
        note("the RTS line could not be set: " + e.message);
    }
}

// the board restarts ('reboot'); Ctrl-C every 50 ms while it starts: within a second of its start it means safe mode
async function safeMode() {
    if (!confirm("Restart the board into safe mode? The project stops; the files stay and can be changed.")) return;
    S.idleTail = "";
    const burst = async (ms) => {
        const end = Date.now() + ms;
        while (Date.now() < end) {
            if (/safe> |SAFE mode/.test(S.idleTail)) return true;
            await write(Uint8Array.of(3));
            await sleep(50);
        }
        return /safe> |SAFE mode/.test(S.idleTail);
    };
    try {
        await write(utf8("\x15reboot\r"));
        if (!(await burst(6000))) {
            note("no safe mode yet: press the board's RESET button now (Ctrl-C goes on for 15 s)");
            if (!(await burst(15000))) {
                note("the board did not start in safe mode. Press RESET, then hold BOOT for a moment within a second");
                return;
            }
        }
        await sleep(300);
        S.prompt = (await S.shell.hello(5000)) || S.prompt;
        note("safe mode: the project does not run; 'start' opens it again, 'reboot' starts normally");
        await refresh();
    }
    catch (e) {
        note("safe mode: " + e.message + " -- a board on its own USB makes a new port when it restarts: press RESET, " +
            "hold BOOT for a moment within a second, then Connect again");
    }
}

// ------------------------------------------------------------------------------------------------- Wi-Fi

async function wifiJoin() {
    const ssid = $("ssid").value;
    const pwdField = $("pwd");
    let pwd = pwdField.value;
    pwdField.value = "";                        // read once; never kept
    const msg = $("wifi-msg");
    msg.textContent = "asking the board ...";
    $("wifi-join").disabled = true;
    try {
        const r = await S.shell.improvWifi(ssid, pwd, {
            onState: (s) => { msg.textContent = "the board: " + (IMPROV_STATE_TEXT[s] || "state " + s); },
        });
        pwd = null;
        if (r.ok) {
            msg.textContent = "joined." + (r.urls && r.urls.length ? " " + r.urls.join(" ") : "");
            await runCmd("wifi");
        }
        else msg.textContent = "not joined: " + r.error;
    }
    catch (e) {
        msg.textContent = "not joined: " + e.message;
    }
    finally {
        pwd = null;
        $("wifi-join").disabled = false;
    }
}

// ------------------------------------------------------------------------------------------------- wiring

function main() {
    if (!("serial" in navigator)) {
        $("browser-bad").classList.remove("hidden");
        $("connect").disabled = true;
    }
    if (!window.isSecureContext) $("insecure").classList.remove("hidden");
    connected(false);
    $("connect").addEventListener("click", connect);
    $("disconnect").addEventListener("click", closePort);
    $("refresh").addEventListener("click", refresh);
    $("up").addEventListener("click", () => cd(S.cwd.includes("/") ? S.cwd.slice(0, S.cwd.lastIndexOf("/")) : ""));
    $("mkdir").addEventListener("click", mkdir);
    $("upload").addEventListener("click", () => $("upload-file").click());
    $("upload-file").addEventListener("change", (ev) => {
        const f = ev.target.files[0];
        ev.target.value = "";
        if (f) upload(f);
    });
    $("rm").addEventListener("click", remove);
    $("download").addEventListener("click", download);
    $("df").addEventListener("click", () => runCmd("df"));
    $("save").addEventListener("click", save);
    $("new").addEventListener("click", () => {
        if (!okToDrop()) return;
        S.openPath = null;
        S.openBin = null;
        S.dirty = false;
        $("editor").disabled = false;
        $("editor").value = "";
        $("path").value = join(S.cwd, "new.js");
        selectionButtons();
        $("path").focus();
    });
    $("path").addEventListener("input", selectionButtons);
    $("editor").addEventListener("input", () => { S.dirty = true; });
    $("ctrlc").addEventListener("click", () => S.shell && S.shell.ctrlC());
    $("safe").addEventListener("click", safeMode);
    $("stop").addEventListener("click", () => runCmd("stop"));
    $("start").addEventListener("click", () => runCmd("start", { ms: 60000 }));
    $("reboot").addEventListener("click", async () => {
        if (confirm("Restart the board?")) await runCmd("reboot", { ms: 15000 });
    });
    $("reset").addEventListener("click", rtsReset);
    const send = async () => {
        const line = $("line").value;
        $("line").value = "";
        await runCmd(line);
        $("line").focus();
    };
    $("send").addEventListener("click", send);
    $("line").addEventListener("keydown", (ev) => { if (ev.key === "Enter") send(); });
    $("wifi").addEventListener("click", () => {
        $("wifi-msg").textContent = "";
        $("wifi-dlg").showModal();
        $("ssid").focus();
    });
    $("wifi-join").addEventListener("click", wifiJoin);
    $("wifi-close").addEventListener("click", () => {
        $("pwd").value = "";
        $("wifi-dlg").close();
    });
    $("wifi-dlg").addEventListener("close", () => { $("pwd").value = ""; });
    window.addEventListener("beforeunload", (ev) => {
        if (S.dirty) ev.preventDefault();
    });
}

main();
