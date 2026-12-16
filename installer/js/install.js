// AyMONmini start page: the kit table, the install button bound to the kit's manifest, the esptool lines.
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Senol Ercetin

const $ = (id) => document.getElementById(id);

function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined && text !== null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
}

async function getJson(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    return r.json();
}

function browserCheck() {
    if (!("serial" in navigator)) $("browser-bad").classList.remove("hidden");
    if (!window.isSecureContext) $("insecure").classList.remove("hidden");
}

function choose(kit, cfg, release) {
    for (const tr of document.querySelectorAll("tr.kit")) tr.classList.toggle("chosen", tr.dataset.id === kit.id);
    history.replaceState(null, "", "#kit=" + encodeURIComponent(kit.id));
    const img = cfg.images[kit.image] || {};
    const rel = release && release.images[kit.image];
    const ver = release ? release.version : "<ver>";
    $("chosen").classList.remove("hidden");
    $("kit-name").textContent = kit.name;
    $("kit-connect").textContent = kit.connect || "";
    $("kit-image").textContent = kit.image;
    $("kit-ver").textContent = release ? "version " + release.version : "";
    const btn = $("install");
    if (rel) {
        btn.setAttribute("manifest", "manifests/" + rel.manifest);
        btn.classList.remove("hidden");
    }
    else {
        btn.removeAttribute("manifest");
        btn.classList.add("hidden");
    }
    const file = rel ? rel.file : `aymonmini-${ver}-${kit.image}.bin`;
    const app = rel && rel.app ? rel.app : `aymonmini-${ver}-${kit.image}-app.bin`;
    $("esptool-cmd").textContent = `esptool --chip ${img.chip || "esp32s3"} write-flash 0x0 ${file}`;
    $("esptool-app").textContent = `esptool --chip ${img.chip || "esp32s3"} write-flash ${cfg.app_offset || "0x10000"} ${app}`;
    const files = $("kit-files");
    files.textContent = "";
    if (rel) {
        files.append("Image: ");
        const a = el("a", rel.file);
        a.href = "firmware/" + rel.file;
        a.download = rel.file;
        files.append(a, ` (${rel.size} bytes, SHA-256 ${rel.sha256})`);
    }
    else if (release) files.textContent = `This release has no ${kit.image} image.`;
}

async function main() {
    browserCheck();
    let cfg;
    try {
        cfg = await getJson("kits.json");
    }
    catch (e) {
        const tr = el("tr");
        tr.append(el("td", "kits.json could not be read: " + e.message));
        $("kits").replaceChildren(tr);
        return;
    }
    let release = null;
    try {
        release = await getJson("manifests/release.json");
    }
    catch {
        $("no-release").classList.remove("hidden");
    }
    const body = $("kits");
    body.textContent = "";
    for (const kit of cfg.kits) {
        const tr = el("tr", null, "kit");
        tr.dataset.id = kit.id;
        tr.tabIndex = 0;
        for (const v of [kit.name, kit.chip, kit.flash, kit.psram, kit.led, kit.console]) tr.append(el("td", v));
        const td = el("td");
        td.append(el("code", kit.image));
        tr.append(td);
        tr.append(el("td", kit.status || cfg.status_untested, "status"));
        tr.addEventListener("click", () => choose(kit, cfg, release));
        tr.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(kit, cfg, release); } });
        body.append(tr);
    }
    const notes = $("kit-notes");
    for (const n of cfg.notes || []) notes.append(el("li", n));
    const m = /#kit=([^&]+)/.exec(location.hash);
    const pre = m && cfg.kits.find((k) => k.id === decodeURIComponent(m[1]));
    if (pre) choose(pre, cfg, release);
}

main();
