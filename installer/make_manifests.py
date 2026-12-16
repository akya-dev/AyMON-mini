#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Senol Ercetin
"""ESP Web Tools manifests for the release images found in a directory.

    python make_manifests.py --ver 4.4.6.905 --dir firmware [--out manifests] [--improv-wait 20]

For every aymonmini-<ver>-<image>.bin in --dir (the merged image, written at 0x0; the -app.bin files are not
installed by the page) whose <image> kits.json knows, writes --out/<image>.json:

    {"name": "AyMONmini <image>", "version": "<ver>", "new_install_prompt_erase": true,
     "new_install_improv_wait_time": 20,
     "builds": [{"chipFamily": "ESP32-S3", "parts": [{"path": "../firmware/aymonmini-<ver>-<image>.bin", "offset": 0}]}]}

and --out/release.json (the version and, per image, the file, its size, its SHA-256 and its manifest) for the page.

Field names are ESP Web Tools 10's (dist/const.d.ts): a part's path is read relative to the manifest's own URL.
There is no "improv" field in version 10: Improv is tried unless new_install_improv_wait_time is 0, and that time is
how long the page waits for the board's Improv answer after an install (a first start formats the file system).
"name" holds the image: ESP Web Tools compares it with the first string of the board's Improv device information, so
the same image is offered as an update (files kept) and another image as a new install (erase asked).

Checks, each refusing the whole run with one line saying why (exit 1, nothing written):
  - --ver is four numbers (a.b.c.d);
  - an image's file starts with an ESP image header (0xE9) where its chip's bootloader sits (0x1000 for the ESP32 and
    the ESP32-S2: the merged image's first 4 KB are padding; 0x0 for the S3 / C3 / C6);
  - when --dir holds SHA256SUMS, every image's SHA-256 is the one listed there;
  - at least one image was found.
"""
import argparse
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BOOT_AT = {"esp32": 0x1000, "esp32s2": 0x1000}  # where the bootloader sits; 0x0 for every other chip


def refuse(why):
    print("make_manifests: REFUSED -- " + why, file=sys.stderr)
    sys.exit(1)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 16), b""):
            h.update(b)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser(description="ESP Web Tools manifests for AyMONmini's release images")
    ap.add_argument("--ver", required=True, help="the release's version, e.g. 4.4.6.905")
    ap.add_argument("--dir", default="firmware", help="the directory that holds the images (default: firmware)")
    ap.add_argument("--out", default=os.path.join(HERE, "manifests"), help="where the manifests go (default: manifests/ beside this script)")
    ap.add_argument("--kits", default=os.path.join(HERE, "kits.json"), help="the kit list (default: kits.json beside this script)")
    ap.add_argument("--improv-wait", type=int, default=20, help="seconds the page waits for Improv after an install (0 = no Wi-Fi step)")
    a = ap.parse_args()

    if not re.fullmatch(r"\d+\.\d+\.\d+\.\d+", a.ver):
        refuse("--ver '%s' is not four numbers (a.b.c.d)" % a.ver)
    if a.improv_wait < 0:
        refuse("--improv-wait is a number of seconds, 0 or more")
    with open(a.kits, encoding="utf-8") as f:
        images = json.load(f)["images"]
    if not os.path.isdir(a.dir):
        refuse("no directory '%s'" % a.dir)

    sums = {}
    sums_file = os.path.join(a.dir, "SHA256SUMS")
    if os.path.isfile(sums_file):
        with open(sums_file, encoding="utf-8") as f:
            for line in f:
                m = re.match(r"^([0-9A-Fa-f]{64}) [ *]?(.+?)\s*$", line)
                if m:
                    sums[m.group(2)] = m.group(1).lower()

    name_re = re.compile(r"^aymonmini-%s-(.+)\.bin$" % re.escape(a.ver))
    found, skipped = [], []
    for fn in sorted(os.listdir(a.dir)):
        m = name_re.match(fn)
        if not m or m.group(1).endswith("-app"):
            continue
        img = m.group(1)
        if img not in images:
            skipped.append(img)
            continue
        path = os.path.join(a.dir, fn)
        chip = images[img]["chip"]
        at = BOOT_AT.get(chip, 0)
        with open(path, "rb") as f:
            f.seek(at)
            magic = f.read(1)
        if magic != b"\xE9":
            refuse("%s: no ESP image header at 0x%X -- not a merged image written at 0x0" % (fn, at))
        digest = sha256(path)
        if sums:
            if fn not in sums:
                refuse("%s is not listed in %s" % (fn, sums_file))
            if sums[fn] != digest:
                refuse("%s: SHA-256 %s, SHA256SUMS says %s" % (fn, digest, sums[fn]))
        found.append((img, fn, path, os.path.getsize(path), digest))

    if not found:
        refuse("no aymonmini-%s-<image>.bin in '%s' for an image kits.json knows (%s)" % (a.ver, a.dir, ", ".join(images)))

    os.makedirs(a.out, exist_ok=True)
    have = {img for img, *_ in found}
    for img in images:                          # an image this release lacks: its old manifest would install the old one
        old = os.path.join(a.out, img + ".json")
        if img not in have and os.path.isfile(old):
            os.remove(old)
            print("removed %s (no %s image in this release)" % (old, img))
    release = {"version": a.ver, "images": {}}
    for img, fn, path, size, digest in found:
        rel = os.path.relpath(os.path.abspath(path), os.path.abspath(a.out)).replace(os.sep, "/")
        man = {
            "name": "AyMONmini " + img,
            "version": a.ver,
            "new_install_prompt_erase": True,
            "new_install_improv_wait_time": a.improv_wait,
            "builds": [{"chipFamily": images[img]["chipFamily"], "parts": [{"path": rel, "offset": 0}]}],
        }
        with open(os.path.join(a.out, img + ".json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(man, f, indent=2)
            f.write("\n")
        release["images"][img] = {"file": fn, "size": size, "sha256": digest, "manifest": img + ".json",
                                  "app": "aymonmini-%s-%s-app.bin" % (a.ver, img)
                                  if os.path.isfile(os.path.join(a.dir, "aymonmini-%s-%s-app.bin" % (a.ver, img))) else None}
        print("%-17s %9d bytes  %s/%s.json -> %s" % (img, size, os.path.basename(a.out), img, rel))
    with open(os.path.join(a.out, "release.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(release, f, indent=2)
        f.write("\n")
    for img in skipped:
        print("not in kits.json, no manifest: " + img, file=sys.stderr)
    print("%d manifest(s) for %s" % (len(found), a.ver))


if __name__ == "__main__":
    main()
