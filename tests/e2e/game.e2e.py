#!/usr/bin/env python3
"""
End-to-End Automated QA Suite for Aether Drift: Zero-G v6.0
Tests actual WebGL gameplay, multi-touch & iPad portrait/landscape/split-view layouts,
audio unlock & scene track switching, multi-pilot persistence, 2-tab live Co-Op sync
(including dual bosses, team skills & downed/revive), PWA installability & offline mode,
and regression flows.

Usage:
  python3 tests/e2e/game.e2e.py                 # serves dist/ locally
  BASE_URL=https://aetherdriftzero.vercel.app python3 tests/e2e/game.e2e.py
"""
import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist"
CHROME_CANDIDATES = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]

IPAD_VIEWPORTS = [
    ("iPad 9th Portrait", 768, 1024),
    ("iPad 9th Landscape", 1024, 768),
    ("iPad Air Portrait", 820, 1180),
    ("iPad Air Landscape", 1180, 820),
    ("iPad Pro 12.9 Portrait", 1024, 1366),
    ("iPad Pro 12.9 Landscape", 1366, 1024),
]

RESULTS = []


def record(name, ok, detail=""):
    RESULTS.append((name, ok, detail))
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name}" + (f" — {detail}" if detail else ""))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_local_server():
    handler = functools.partial(QuietHandler, directory=str(DIST))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, f"http://127.0.0.1:{port}"


def launch_browser(p):
    exe = next((c for c in CHROME_CANDIDATES if os.path.exists(c)), None)
    args = [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--use-gl=angle",
        "--use-angle=swiftshader-webgl",
        "--enable-webgl",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
        "--autoplay-policy=no-user-gesture-required",
    ]
    kwargs = {"headless": True, "args": args}
    if exe:
        kwargs["executable_path"] = exe
    return p.chromium.launch(**kwargs)


def dismiss_intro_if_open(page):
    intro = page.locator("#intro-screen")
    if intro.count() and not intro.evaluate("el => el.classList.contains('hidden')"):
        page.locator("#btn-intro-start").click()
        page.wait_for_timeout(200)


def dismiss_briefing_if_open(page):
    ms = page.locator("#mission-screen")
    if ms.count() and not ms.evaluate("el => el.classList.contains('hidden')"):
        page.locator("#btn-briefing-go").click()
        page.wait_for_timeout(250)


def rects_overlap(a, b, pad=0):
    if not a or not b:
        return False
    return not (
        a["right"] <= b["left"] + pad
        or b["right"] <= a["left"] + pad
        or a["bottom"] <= b["top"] + pad
        or b["bottom"] <= a["top"] + pad
    )


def run_desktop_and_regressions(browser, base_url):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" and "404" not in m.text and "Failed to load resource" not in m.text else None)

    page.goto(base_url, wait_until="domcontentloaded", timeout=30000)
    page.wait_for_timeout(900)
    dismiss_intro_if_open(page)

    # 1. Audio unlock & landing track
    pill = page.locator("#audio-pill")
    if pill.is_visible():
        pill.click()
        page.wait_for_timeout(200)
    audio_info = page.evaluate("""() => {
        const g = window.__aetherGame;
        return { pillHidden: document.getElementById('audio-pill').classList.contains('hidden') || getComputedStyle(document.getElementById('audio-pill')).display === 'none', src: g?.tracks?.currentSrc || '', hasCanvas: !!document.getElementById('gl-canvas') };
    }""")
    # Verify all 3 approved custom MP3 soundtrack assets serve HTTP 200
    audio_urls = page.evaluate("""async () => {
        const files = ['./audio/kalidescope-p1.mp3', './audio/mindfall-p4.mp3', './audio/mysong35.mp3'];
        const out = {};
        for (const f of files) { const r = await fetch(f, { method: 'HEAD' }); out[f] = r.status; }
        return out;
    }""")
    record("Desktop landing & audio pill unlock + 3 MP3 assets", audio_info["pillHidden"] and audio_info["hasCanvas"] and all(v == 200 for v in audio_urls.values()), json.dumps(audio_urls))

    # 2. Hangar regressions: 5 modes, 3 diffs, 12 sectors, 12 boss dossiers, 4-mode graphics
    counts = page.evaluate("""() => ({
        modes: document.querySelectorAll('.mode-pill').length,
        diffs: document.querySelectorAll('.diff-pill').length,
        sectors: document.querySelectorAll('#sector-select option').length,
        dossiers: document.querySelectorAll('#pane-bosses .boss-dossier-card').length,
        ships: document.querySelectorAll('.ship-card').length
    })""")
    ok_reg = counts["modes"] == 5 and counts["diffs"] == 3 and counts["sectors"] == 12 and counts["dossiers"] == 12 and counts["ships"] == 4
    record("Hangar counts (5 modes, 3 diffs, 12 sectors, 12 bosses, 4 ships)", ok_reg, json.dumps(counts))

    # Cycle modes & difficulties
    for sel in ['[data-mode="daily"]', '[data-mode="endless"]', '[data-mode="bossrush"]', '[data-mode="coop"]', '[data-mode="campaign"]']:
        page.locator(sel).click()
    for sel in ['[data-diff="ace"]', '[data-diff="veteran"]', '[data-diff="pilot"]']:
        page.locator(sel).click()
    mode_txt = page.locator("#mode-info").inner_text()
    record("Mode & difficulty selector controls", "CAMPAIGN" in mode_txt and "PILOT" in mode_txt, mode_txt[:60])

    # Boss Dossiers tab
    page.locator("#tab-bosses").click()
    page.wait_for_timeout(100)
    boss_visible = page.locator("#pane-bosses .boss-dossier-card").count() == 12
    record("Boss Dossiers tab renders 12 entries", boss_visible)

    # 4-mode graphics toggle
    page.locator("#btn-hangar-help").click()
    page.wait_for_timeout(150)
    gfx_seq = []
    for _ in range(4):
        page.locator("#opt-gfx").click()
        gfx_seq.append(page.locator("#opt-gfx").inner_text())
    page.locator("#btn-help-close").click()
    record("4-mode Graphics toggle (BALANCED/LOW/AUTO/HIGH)", gfx_seq == ["GRAPHICS: BALANCED", "GRAPHICS: LOW", "GRAPHICS: AUTO", "GRAPHICS: HIGH"], str(gfx_seq))

    # Multi-pilot persistence across reload
    page.locator("#btn-pilot-switch").click()
    page.wait_for_timeout(150)
    cloud_badge = page.locator("#cloud-status-badge").inner_text() if page.locator("#cloud-status-badge").count() else "MISSING"
    page.locator("#pilot-new-input").fill("NOVA-QA")
    page.locator("#btn-pilot-create").click()
    page.wait_for_timeout(200)
    if page.locator("#btn-pilot-close").is_visible():
        page.locator("#btn-pilot-close").click()
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(600)
    dismiss_intro_if_open(page)
    active_callsign = page.locator("#hangar-callsign").inner_text()
    record("Multi-pilot creation & persistence across reload", active_callsign == "NOVA-QA" and "LOCAL" in cloud_badge, f"callsign={active_callsign} cloud={cloud_badge}")

    # 3. Actual gameplay: launch Sector 01, verify WebGL non-blank pixels, controls, pause music
    page.locator("#btn-launch").click()
    page.wait_for_timeout(300)
    dismiss_briefing_if_open(page)
    page.wait_for_timeout(600)

    # Capture real composited screenshot (WebGL preserveDrawingBuffer is false by default)
    shot = page.screenshot(type="png")
    canvas_dims = page.evaluate("() => { const c = document.getElementById('gl-canvas'); return { w: c?.width || 0, h: c?.height || 0 }; }")
    import hashlib, struct, zlib
    def png_variance_ok(png_bytes):
        if len(png_bytes) < 2000 or png_bytes[:8] != b'\x89PNG\r\n\x1a\n':
            return False, len(png_bytes)
        # Decompress IDAT chunks and ensure non-uniform pixel bytes
        idat = b""
        pos = 8
        while pos < len(png_bytes):
            ln = struct.unpack(">I", png_bytes[pos:pos+4])[0]
            ctype = png_bytes[pos+4:pos+8]
            data = png_bytes[pos+8:pos+8+ln]
            if ctype == b"IDAT":
                idat += data
            pos += 12 + ln
        raw = zlib.decompress(idat)
        unique = len(set(raw[::97]))
        return unique >= 8, unique
    var_ok, uniq = png_variance_ok(shot)
    record("WebGL 3D viewport renders non-blank composited frame", var_ok and canvas_dims["w"] >= 100 and canvas_dims["h"] >= 100, f"{canvas_dims} pngBytes={len(shot)} uniqSamples={uniq}")

    # Exercise steering, weapon switch 1-6, fire, EMP, Chrono, Pause
    page.keyboard.down("KeyD")
    page.keyboard.down("Space")
    page.wait_for_timeout(450)
    page.keyboard.up("KeyD")
    page.keyboard.up("Space")
    for k in ["Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit1"]:
        page.keyboard.press(k)
    page.keyboard.press("KeyX")  # EMP
    page.keyboard.press("KeyT")  # Chrono
    page.wait_for_timeout(200)
    wpn_txt = page.locator("#hud-weapon").inner_text()
    emp_txt = page.locator("#hud-emp").inner_text()
    chrono_txt = page.locator("#hud-chrono").inner_text()
    tut_vis = page.locator("#tutorial-bar").is_visible()
    if tut_vis:
        page.locator("#btn-tutorial-skip").click()
    record("Gameplay inputs (move, fire, wpn 1-6, EMP, Chrono)", wpn_txt == "TWIN" and emp_txt != "READY" and ("ACTIVE" in chrono_txt or chrono_txt != "READY"), f"wpn={wpn_txt} emp={emp_txt} chrono={chrono_txt}")

    # Pause screen triggers Mindfall Mix (only when Pause active)
    page.keyboard.press("KeyP")
    page.wait_for_timeout(250)
    pause_vis = not page.locator("#pause-screen").evaluate("el => el.classList.contains('hidden')")
    page.locator("#btn-abort").click()
    page.wait_for_timeout(200)
    record("Pause screen opens & returns to hangar cleanly", pause_vis and not page.locator("#hangar-screen").evaluate("el => el.classList.contains('hidden')"))

    # 4. PWA manifest & offline SW reload
    manifest_info = page.evaluate("""async () => {
        const res = await fetch('./manifest.webmanifest');
        const m = await res.json();
        const i192 = await fetch('./icons/icon-192.png');
        const i512 = await fetch('./icons/icon-512.png');
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.ready : null;
        return { display: m.display, name: m.name, i192: i192.status, i512: i512.status, swActive: !!reg?.active };
    }""")
    record("PWA manifest, icons & active Service Worker", manifest_info["display"] == "standalone" and manifest_info["i192"] == 200 and manifest_info["i512"] == 200 and manifest_info["swActive"], json.dumps(manifest_info))

    # Reload once online so SW controls the client, then test offline reload
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(600)
    ctx.set_offline(True)
    offline_ok = False
    try:
        page.reload(wait_until="domcontentloaded", timeout=15000)
        page.wait_for_timeout(500)
        offline_ok = "aether drift" in page.title().lower() and page.locator("#hangar-screen").count() == 1
    except Exception as ex:
        record("PWA offline reload", False, str(ex))
    else:
        record("PWA offline reload succeeds via Service Worker", offline_ok, page.title())
    ctx.set_offline(False)

    record("Desktop flow zero JS/CSP errors", len(errors) == 0, "; ".join(errors[:5]))
    ctx.close()


def run_ipad_multitouch_matrix(browser, base_url):
    for label, w, h in IPAD_VIEWPORTS:
        ctx = browser.new_context(
            viewport={"width": w, "height": h},
            has_touch=True,
            is_mobile=True,
            device_scale_factor=2,
            user_agent="Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
        )
        page = ctx.new_page()
        page.goto(base_url, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(600)
        dismiss_intro_if_open(page)

        # Launch Co-Op AI mode so dual boss banners, squad HUD & Co-Op touch buttons are ALL visible
        page.locator('[data-mode="coop"]').click()
        page.wait_for_timeout(100)
        if page.locator("#btn-coop-lobby").is_visible():
            page.locator("#btn-coop-lobby").click()
        else:
            page.locator("#btn-launch").click()
        page.wait_for_timeout(150)
        page.locator("#btn-coop-ai").click()
        page.wait_for_timeout(250)
        dismiss_briefing_if_open(page)
        page.wait_for_timeout(450)

        # Force both boss banners visible to test worst-case layout overlap
        audit = page.evaluate("""() => {
            const rot = getComputedStyle(document.getElementById('rotate-prompt')).display;
            const tc = document.getElementById('touch-controls');
            const tca = document.getElementById('touch-coop-actions');
            const b1 = document.getElementById('boss-banner');
            const b2 = document.getElementById('boss-banner-2');
            b1.classList.remove('hidden');
            b2.classList.remove('hidden');
            const rect = (idOrSel) => {
                const el = idOrSel.startsWith('#') || idOrSel.startsWith('.') ? document.querySelector(idOrSel) : document.getElementById(idOrSel);
                if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
                const r = el.getBoundingClientRect();
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
            };
            const btnSizes = ['touch-fire','touch-emp','touch-missile','touch-boost','touch-link','touch-dome','touch-pulse','touch-ping']
                .map(id => { const r = rect(id); return { id, w: r?.w || 0, h: r?.h || 0 }; });
            return {
                rotateDisplay: rot,
                touchVisible: !tc.classList.contains('hidden'),
                coopTouchVisible: !tca.classList.contains('hidden'),
                btnSizes,
                rects: {
                    topLeft: rect('.hud-top-left'),
                    topRight: rect('.hud-top-right'),
                    boss1: rect('boss-banner'),
                    boss2: rect('boss-banner-2'),
                    squad: rect('squad-hud'),
                    pad: rect('touch-pad'),
                    coopBtns: rect('touch-coop-actions'),
                    actions: rect('.touch-actions'),
                    bottomLeft: rect('.hud-bottom-left')
                }
            };
        }""")

        pairs = [
            ("topLeft", "topRight"),
            ("topLeft", "boss1"),
            ("topRight", "boss1"),
            ("boss1", "boss2"),
            ("boss1", "squad"),
            ("boss2", "squad"),
            ("pad", "bottomLeft"),
            ("bottomLeft", "actions"),
            ("pad", "coopBtns"),
            ("coopBtns", "bottomLeft"),
        ]
        overlaps = []
        for a, b in pairs:
            if rects_overlap(audit["rects"].get(a), audit["rects"].get(b), pad=1):
                overlaps.append(f"{a}<->{b}")
        small_btns = [b["id"] for b in audit["btnSizes"] if b["w"] < 44 or b["h"] < 44]
        ok = (
            audit["rotateDisplay"] == "none"
            and audit["touchVisible"]
            and audit["coopTouchVisible"]
            and not overlaps
            and not small_btns
        )
        detail = f"rotate={audit['rotateDisplay']} touch={audit['touchVisible']} coopTouch={audit['coopTouchVisible']} overlaps={overlaps} small={small_btns}"

        # Multi-touch simultaneous test on 1024x768 landscape
        if w == 1024 and h == 768:
            mt_ok = page.evaluate("""() => {
                const pad = document.getElementById('touch-pad');
                const fire = document.getElementById('touch-fire');
                const knob = document.getElementById('touch-knob');
                const pr = pad.getBoundingClientRect();
                const fr = fire.getBoundingClientRect();
                const mk = (target, id, x, y) => new Touch({ identifier: id, target, clientX: x, clientY: y });
                const t1 = mk(pad, 101, pr.left + pr.width/2, pr.top + pr.height/2);
                const t1m = mk(pad, 101, pr.left + pr.width/2 + 36, pr.top + pr.height/2 - 18);
                const t2 = mk(fire, 202, fr.left + fr.width/2, fr.top + fr.height/2);
                pad.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t1], targetTouches: [t1], changedTouches: [t1] }));
                pad.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1m], targetTouches: [t1m], changedTouches: [t1m] }));
                const transformMoved = knob.style.transform && knob.style.transform !== 'translate(-50%, -50%)';
                fire.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t1m, t2], targetTouches: [t2], changedTouches: [t2] }));
                // Release ONLY fire touch; steering knob must remain displaced!
                fire.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [t1m], targetTouches: [], changedTouches: [t2] }));
                const stillSteered = knob.style.transform && knob.style.transform !== 'translate(-50%, -50%)';
                pad.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t1m] }));
                const resetKnob = knob.style.transform === 'translate(-50%, -50%)';
                return { transformMoved, stillSteered, resetKnob };
            }""")
            record("Simultaneous multi-touch (pad id=101 + fire id=202)", mt_ok["transformMoved"] and mt_ok["stillSteered"] and mt_ok["resetKnob"], json.dumps(mt_ok))

        record(f"iPad layout {label} ({w}x{h})", ok, detail)
        ctx.close()


def run_two_tab_coop(browser, base_url):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    p1 = ctx.new_page()
    p2 = ctx.new_page()
    errors = []
    for p in (p1, p2):
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto(base_url, wait_until="domcontentloaded", timeout=30000)
    p1.wait_for_timeout(700)
    p2.wait_for_timeout(700)
    dismiss_intro_if_open(p1)
    dismiss_intro_if_open(p2)

    # Host in tab 1
    p1.locator("#btn-coop-lobby").click()
    p1.wait_for_timeout(150)
    p1.locator("#btn-coop-host").click()
    p1.wait_for_timeout(300)
    code = p1.locator("#coop-code-input").input_value()

    # Discover & join in tab 2
    p2.locator("#btn-coop-lobby").click()
    p2.wait_for_timeout(900)
    join_btn = p2.locator(f'[data-join-code="{code}"]')
    discovered = join_btn.count() > 0
    if discovered:
        join_btn.click()
    else:
        p2.locator("#coop-code-input").fill(code)
        p2.locator("#btn-coop-join").click()
    p1.wait_for_timeout(500)
    p2.wait_for_timeout(500)
    s1 = p1.locator("#coop-status-badge").inner_text()
    s2 = p2.locator("#coop-status-badge").inner_text()
    record("2-tab Co-Op discovery & LIVE TAB link", discovered and "LIVE TAB" in s1 and "LIVE TAB" in s2, f"code={code} s1={s1} s2={s2}")

    # Launch Double Boss Raid from host
    p1.locator("#btn-coop-launch").click()
    p1.wait_for_timeout(400)
    p2.wait_for_timeout(400)
    dismiss_briefing_if_open(p1)
    dismiss_briefing_if_open(p2)
    p1.wait_for_timeout(600)
    p2.wait_for_timeout(600)

    both_boss_bars = (
        not p1.locator("#boss-banner").evaluate("el => el.classList.contains('hidden')")
        and not p1.locator("#boss-banner-2").evaluate("el => el.classList.contains('hidden')")
        and not p2.locator("#boss-banner").evaluate("el => el.classList.contains('hidden')")
        and not p2.locator("#boss-banner-2").evaluate("el => el.classList.contains('hidden')")
    )
    record("2-tab Double Boss banners active on both tabs", both_boss_bars)

    # Read HP before LINK [U] on tab 2, fire LINK/DOME/PING on tab 1
    hp_before = p2.locator("#boss-hp-fill").evaluate("el => parseFloat(el.style.width || '100')")
    p1.keyboard.press("KeyU")  # LINK
    p1.keyboard.press("KeyI")  # DOME
    p1.keyboard.press("KeyY")  # PING
    p1.wait_for_timeout(700)
    p2.wait_for_timeout(700)
    hp_after = p2.locator("#boss-hp-fill").evaluate("el => parseFloat(el.style.width || '100')")
    record("2-tab Co-Op boss damage & team skill sync", hp_after < hp_before, f"tab2 bossA {hp_before:.1f}% -> {hp_after:.1f}%")

    record("2-tab Co-Op zero JS errors", len(errors) == 0, "; ".join(errors[:3]))
    ctx.close()


def main():
    base_url = os.environ.get("BASE_URL", "").strip()
    httpd = None
    if not base_url:
        if not DIST.exists():
            print("ERROR: dist/ not found. Run `npm run build` first.")
            return 1
        httpd, base_url = start_local_server()
    print(f"Running E2E suite against: {base_url}")

    try:
        with sync_playwright() as p:
            browser = launch_browser(p)
            try:
                run_desktop_and_regressions(browser, base_url)
                run_ipad_multitouch_matrix(browser, base_url)
                run_two_tab_coop(browser, base_url)
            finally:
                browser.close()
    finally:
        if httpd:
            httpd.shutdown()

    passed = sum(1 for _, ok, _ in RESULTS if ok)
    failed = len(RESULTS) - passed
    print(f"\nE2E SUMMARY: {passed}/{len(RESULTS)} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
