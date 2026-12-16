#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Senol Ercetin
"""AyMONmini's files over the board's serial console: the project changed without installing again.

    python mini_fs.py --port COM5 ls [DIR]
    python mini_fs.py --port COM5 put LOCAL [REMOTE]     REMOTE is /fs/<LOCAL's name> unless given
    python mini_fs.py --port COM5 get REMOTE [LOCAL]
    python mini_fs.py --port COM5 rm REMOTE
    python mini_fs.py --port COM5 sync DIR               every file of DIR to /fs/ (directories made)
    python mini_fs.py --port COM5 cmd "LINE"             one shell line, its answer printed

The port is COM<n> on Windows, /dev/ttyACM0 or /dev/ttyUSB0 on Linux, /dev/cu.usbmodem... on macOS. It needs
pyserial (pip install pyserial). From Git Bash on Windows set MSYS_NO_PATHCONV=1 first: Git Bash turns an argument
'/fs/x' into 'C:/Program Files/Git/fs/x'. A path without a leading '/' is below /fs on the board too.

The board is not reset: the port opens with DTR and RTS low (an auto-reset circuit stays idle), the tool sends a
line end and waits for the shell's prompt. LOG lines a running project prints meanwhile are left out. After files
changed, 'cmd start' opens the project again; 'cmd stop' first when a file the project holds is replaced. In safe
mode (the BOOT key or a Ctrl-C within a second of the board's start) no project runs and every file is free.

The shell's put: 'put PATH SIZE CRC' answers 'put: send SIZE bytes in blocks of N, each after a dot', then asks for
each block with a '.', writes PATH.part and puts it in place only when the size and the CRC-32 match. The dots are
there because a flash write holds the UART's interrupt off: a file sent in one go loses bytes on a board.
"""
import argparse
import os
import re
import sys
import time
import zlib

ANSI = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
PROMPT_END = re.compile(rb"\r([^\r\n]*?)> \x1b\[K$")
PUT_ANSWER = re.compile(rb"put: [^\r\n]*?(?: (\d+) bytes, crc32 ([0-9A-F]{8})| REFUSED -- [^\r\n]*)\r\n")


class Board:
    def __init__(self, port):
        import serial
        self.s = serial.Serial()
        self.s.port, self.s.baudrate, self.s.timeout = port, 115200, 0.02
        self.s.dtr = False
        self.s.rts = False
        self.s.open()
        self.buf = b""

    def pump(self, t):
        self.s.timeout = max(t, 0.001)
        d = self.s.read(65536)
        if d:
            self.buf += d
        return d

    def write(self, b):
        self.s.write(b)
        self.s.flush()

    def prompt(self, timeout=20, quiet=0.1, fail=True):
        """read up to the prompt (no byte for `quiet` s after it); the bytes read, or None when fail is False"""
        end, last = time.time() + timeout, time.time()
        while time.time() < end:
            if self.pump(0.02):
                last = time.time()
                continue
            if PROMPT_END.search(self.buf) and time.time() - last >= quiet:
                b, self.buf = self.buf, b""
                return b
        if not fail:
            return None
        raise SystemExit("no shell prompt on %s (is AyMONmini running, is the port free?)" % self.s.port)

    def hello(self):
        self.buf = b""
        self.write(b"\x15\r")                           # Ctrl-U: whatever was typed goes
        self.prompt()

    def cmd(self, line, timeout=30):
        """the answer's lines (the echo, the prompt and LOG lines left out)"""
        self.buf = b""
        self.write(line.encode("utf-8") + b"\r")
        return screen(self.prompt(timeout))

    def put(self, data, remote):
        """the answer's lines; ok when the board wrote the file with this size and CRC"""
        n, crc = len(data), zlib.crc32(data)
        self.buf = b""
        self.write(("put %s %d %08X\r" % (quote(remote), n, crc)).encode("utf-8"))
        hdr = re.compile(rb"put: send %d bytes in blocks of (\d+), each after a dot\r\n" % n)
        end, m = time.time() + 10, None
        while time.time() < end:
            m = hdr.search(self.buf)
            if m or PROMPT_END.search(self.buf):
                break
            self.pump(0.02)
        if not m:                                       # refused before the first block: the reason, the prompt
            return screen(self.prompt()), False
        pos, blk, off = m.end(), int(m.group(1)), 0
        while True:                                     # a '.' asks for a block; a line end = the answer follows
            end = time.time() + 15
            while len(self.buf) <= pos and time.time() < end:
                self.pump(0.01)
            c = self.buf[pos:pos + 1]
            if c == b"." and off < n:
                pos += 1
                self.write(data[off:off + blk])
                off += blk
                continue
            if c == b"" or c in b"\r\n" or off >= n:
                break
            k = self.buf.find(b"\r\n", pos)             # a line printed between two blocks (a LOG line)
            while k < 0 and time.time() < end:
                self.pump(0.01)
                k = self.buf.find(b"\r\n", pos)
            if k < 0:
                break
            pos = k + 2
        # the answer, then the prompt; no prompt = file bytes the board did not take reached its line editor
        end, a = time.time() + 60, None
        while time.time() < end:
            a = PUT_ANSWER.search(self.buf, m.end())
            if a:
                break
            self.pump(0.02)
        raw = self.prompt(3, fail=False) if a else None
        if raw is None:
            self.write(b"\x15\r")                       # Ctrl-U + a line end: the editor's line goes
            raw = self.prompt(10)
        out = [l for l in screen(raw) if not l.startswith("put: send ") and l.strip(".") != ""]
        ok = bool(a and a.group(1) and int(a.group(1)) == n and int(a.group(2), 16) == crc)
        return out, ok

    def get(self, remote):
        """(the header or the refusal, the bytes or None)"""
        self.buf = b""
        self.write(b"get " + quote(remote).encode("utf-8") + b"\r")
        hdr = re.compile(rb"get: (.*) (\d+) bytes, crc32 ([0-9A-F]{8})\r\n")
        end, m = time.time() + 15, None
        while time.time() < end:
            m = hdr.search(self.buf)
            if m or PROMPT_END.search(self.buf):
                break
            self.pump(0.02)
        if not m:
            return screen(self.prompt()), None
        n, pos = int(m.group(2)), m.end()
        end = time.time() + 30 + n / 5000
        while time.time() < end and len(self.buf) < pos + n + 2:
            self.pump(0.02)
        data = self.buf[pos:pos + n]
        self.buf = self.buf[pos + n:]
        self.prompt()
        if len(data) != n or zlib.crc32(data) != int(m.group(3), 16):
            return ["get: %d of %d bytes came, or the CRC differs" % (len(data), n)], None
        return [m.group(0).decode("utf-8", "replace").strip()], data


def quote(path):
    """a path as one word of a shell line: quoted when it holds a space"""
    if '"' in path or any(ord(c) < 32 for c in path):
        raise SystemExit("a path with a '\"' or a control character cannot be sent: %r" % path)
    return '"%s"' % path if " " in path else path


def screen(raw):
    """the lines after the typed line's Enter: the answer (prompt lines and LOG lines left out)"""
    t = raw.decode("utf-8", "replace")
    k = t.find("\r\n")
    t = ANSI.sub("", t[k + 2:] if k >= 0 else "")
    parts = t.split("\r\n")
    out = []
    for i, l in enumerate(parts):
        l = l.split("\r")[-1].replace("\b \b", "")
        if i == len(parts) - 1 or l.startswith("LOG "):
            continue
        out.append(l)
    return out


def remote_of(path, local):
    return path if path else "/fs/" + os.path.basename(local)


def main():
    ap = argparse.ArgumentParser(description="AyMONmini's files over the board's serial console")
    ap.add_argument("--port", required=True, help="COM5, /dev/ttyACM0, ...")
    ap.add_argument("op", choices=["ls", "put", "get", "rm", "sync", "cmd"])
    ap.add_argument("args", nargs="*")
    a = ap.parse_args()
    if a.op in ("put", "get", "rm", "sync") and not a.args:
        ap.error("%s needs a path" % a.op)
    b = Board(a.port)
    b.hello()
    bad = False
    if a.op == "ls":
        print("\n".join(b.cmd("ls " + (quote(a.args[0]) if a.args else "/fs"))))
    elif a.op == "cmd":
        print("\n".join(b.cmd(" ".join(a.args), timeout=120)))
    elif a.op == "rm":
        out = b.cmd("rm " + quote(a.args[0]))
        print("\n".join(out))
        bad = not any(l.startswith("rm: ") and l.endswith(" removed") for l in out)   # a failure: 'rm: P -- why'
    elif a.op == "put":
        with open(a.args[0], "rb") as f:
            data = f.read()
        t0 = time.time()
        out, ok = b.put(data, remote_of(a.args[1] if len(a.args) > 1 else "", a.args[0]))
        print("\n".join(out) + "  (%.2f s)" % (time.time() - t0))
        bad = not ok
    elif a.op == "get":
        hdr, data = b.get(a.args[0])
        print("\n".join(hdr))
        if data is None:
            bad = True
        else:
            with open(a.args[1] if len(a.args) > 1 else os.path.basename(a.args[0]), "wb") as f:
                f.write(data)
    elif a.op == "sync":
        top = a.args[0]
        made = set()
        for root, dirs, files in os.walk(top):
            dirs.sort()
            rel = os.path.relpath(root, top).replace("\\", "/")
            rdir = "/fs" if rel == "." else "/fs/" + rel
            if rdir != "/fs" and rdir not in made:
                b.cmd("mkdir " + quote(rdir))           # an existing directory is no failure here
                made.add(rdir)
            for name in sorted(files):
                with open(os.path.join(root, name), "rb") as f:
                    out, ok = b.put(f.read(), rdir + "/" + name)
                print("\n".join(out))
                if not ok:
                    bad = True
    b.s.close()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
