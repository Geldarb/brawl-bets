import os, sys, time, json, subprocess
from playwright.sync_api import sync_playwright
PORT = 3093; BASE = f"http://127.0.0.1:{PORT}"; SHOTS = "/workspace/brawl-bets-shots/v0.9.3"
srv = subprocess.Popen(["node", "server.js"], cwd="/workspace/brawl-bets", env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
time.sleep(1.2)
errors, rep = [], {}
def att(pg, t):
    pg.on("pageerror", lambda e: errors.append(f"{t} pageerror: {e}"))
    pg.on("console", lambda m: errors.append(f"{t} console.error: {m.text}") if m.type == "error" else None)
def st(pg): return pg.evaluate("() => window.BB_TEST ? null : null")
def room(pg): return pg.evaluate("() => { const r = window.__bbroom; return r; }")
def wait_end(A, B, ff=True, shot=None, check_banner=False):
    A.wait_for_selector("#fightScreen.active", timeout=15000); B.wait_for_selector("#fightScreen.active", timeout=15000)
    banner = None
    if check_banner:
        time.sleep(1.0)
        banner = A.evaluate("() => [document.getElementById('spA').textContent, document.getElementById('spB').textContent, document.getElementById('spA').classList.contains('show'), document.getElementById('spB').classList.contains('show')]")
    jit = []; cam = []
    try: A.wait_for_function("() => window.__BB_frame && window.__BB_frame.phase === 'fight'", timeout=15000)
    except Exception: pass
    for _ in range(30):
        jit.append(A.evaluate("() => window.__BB_frame && [window.__BB_frame.camX, window.__BB_frame.sx, window.__BB_frame.shaking]")); cam.append(A.evaluate("() => { const m = window.__BB && window.__BB.match; return m ? [m.tick, m.phase] : null; }")); time.sleep(0.05)
    jumps = []
    for i in range(1, len(jit)):
        a, b = jit[i-1], jit[i]
        if not a or not b or a[2] or b[2]: continue
        jumps.append(round(abs(b[0] - a[0]), 1))
    rep.setdefault("camera_steps_px", []).append({"max_step": max(jumps) if jumps else None, "n": len(jumps), "phases": sorted(set(c[1] for c in cam if c))})
    if shot: time.sleep(2.5); A.screenshot(path=shot)
    if ff:
        A.click("#ffBtn"); time.sleep(0.15); A.click("#ffBtn")
    A.wait_for_selector("#resultModal.show", timeout=120000); B.wait_for_selector("#resultModal.show", timeout=120000)
    ra = A.evaluate("() => window.__BB_last"); rb = B.evaluate("() => window.__BB_last")
    assert ra["winner"] == rb["winner"] and ra["bet"]["seed"] == rb["bet"]["seed"], "DESYNC"
    rep.setdefault("cam_samples", []).append(cam)
    return ra, banner
def ready(pg):
    pg.wait_for_selector("#duelReadyBtn", timeout=10000); pg.click("#duelReadyBtn")
def forge(pg, name):
    if pg.locator("[data-dtab='sig']").count(): pg.click("[data-dtab='sig']")
    if pg.locator("#fName").count():
        pg.fill("#fName", name)
        if pg.locator("#fGo").count(): pg.click("#fGo")
def duel_room(A, B, na="Leg", nb="Guest"):
    A.click("#mpBtn"); A.fill("#mpNick", na); A.click("#mpCreate")
    A.wait_for_selector("#roomCode", timeout=15000)
    code = A.locator("#roomCode").inner_text().strip()
    B.goto(BASE + "/?room=" + code, wait_until="load")
    B.wait_for_selector("#mpNick", timeout=10000); B.fill("#mpNick", nb); B.click("#mpJoin")
    B.wait_for_selector("#roomCode", timeout=15000)
    A.click("#rbMode [data-mode='duel']")
    A.wait_for_selector("body.in-duel #duelPanel.show", timeout=10000); B.wait_for_selector("body.in-duel #duelPanel.show", timeout=10000)
    return code
try:
  with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True)
    A = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
    B = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
    att(A, "Host"); att(B, "Guest")
    A.goto(BASE, wait_until="load"); B.goto(BASE, wait_until="load")
    A.wait_for_selector("#mpBtn")
    # homepage buttons
    rep["home_buttons"] = {"draftBtn": A.locator("#draftBtn").count(), "duelBtn": A.locator("#duelBtn").count(), "mpText": A.locator("#mpBtn").inner_text(), "ver": A.locator(".ver").inner_text()}
    assert rep["home_buttons"]["draftBtn"] == 0 and rep["home_buttons"]["duelBtn"] == 0 and "v0.9.3" in rep["home_buttons"]["ver"]
    coins0 = int(A.locator("#coinVal").inner_text())
    code = duel_room(A, B)
    rep["deeplink_join_code"] = code
    rep["mode_tabs"] = A.locator("#rbMode").inner_text().replace("\n", " | ")
    assert "Pick a mode" in rep["mode_tabs"]
    # settings sync
    A.click("[data-dset='start:150']"); A.click("[data-dset='perRound:5']"); A.click("[data-dset='bestOf:3']"); A.click("[data-dset='shift:5']"); A.click("[data-dset='time:30']")
    B.wait_for_function("() => document.querySelector('#duelSettings') && document.querySelector('#duelSettings').innerText.includes('150')", timeout=8000)
    rep["guest_settings_text"] = B.locator("#duelSettings").inner_text().replace("\n", " ")
    rep["guest_settings_readonly"] = B.evaluate("() => [...document.querySelectorAll('#duelSettings .dopt')].every(b => b.disabled)")
    A.screenshot(path=f"{SHOTS}/lobby-settings.png")
    # reset to defaults for series 1 except keep defaults: start auto(100), per 10, bo5, shift 10, time off
    A.click("[data-dset='start:100']"); A.click("[data-dset='perRound:10']"); A.click("[data-dset='bestOf:5']"); A.click("[data-dset='shift:10']"); A.click("[data-dset='time:0']")
    time.sleep(0.5)
    A.click("#duelStartBtn")
    A.wait_for_selector("#duelReadyBtn", timeout=8000); B.wait_for_selector("#duelReadyBtn", timeout=8000)
    rep["build_settings_line"] = A.locator("#duelSetLine").inner_text()
    # names Leg's Brawler default
    # R1 hidden
    assert "HIDDEN" in A.locator(".duel-spy").inner_text()
    A.screenshot(path=f"{SHOTS}/builder.png")
    budgets = []
    rnd = 0; banners_checked = None
    while True:
        rnd += 1
        for pg, nm in [(A, "Reeeee"), (B, "Spearocalypse")]:
            pass
        # signature forge checks before R3
        if rnd >= 3:
            pg = A
            if rnd == 3: assert pg.locator("#duelReadyBtn").is_disabled()
            rep.setdefault("sig_ready_hint", pg.locator("#duelReadyBtn").inner_text() + " / " + (pg.locator("#duelReadyHint").inner_text() if pg.locator("#duelReadyHint").count() else ""))
            pg.click("[data-dtab='sig']")
            if rnd == 3:
                rep["forge_note"] = pg.locator("#duelForgeNote").inner_text()
                rep["forge_pts_label"] = pg.locator(".sigbox .ptsleft").first.inner_text()
                rep["forge_minus_enabled"] = pg.locator("[data-fpp$=':-1']:not([disabled])").count()
                pg.screenshot(path=f"{SHOTS}/sig-forge.png")
                pg.fill("#fName", "Thunderclap Belly Bump")
                rep["name_counter"] = pg.locator("#fNameCount").inner_text()
                rep["name_value"] = pg.input_value("#fName")
            forge(A, "Thunderclap Belly Bump" if rnd == 3 else A.input_value("#fName") if A.locator("#fName").count() else "Thunderclap Belly Bump")
            if A.locator("[data-dtab='sig']").count(): A.click("[data-dtab='sig']")
            forge(B, "Spearocalypse")
            A.wait_for_function("() => !document.querySelector('#duelReadyBtn').disabled", timeout=5000)
        A.click("#duelReadyBtn"); B.click("#duelReadyBtn")
        ra, ban = wait_end(A, B, shot=f"{SHOTS}/fight.png" if rnd == 1 else None)
        w = ra["winner"]
        # feed check
        feed = A.evaluate("() => [...document.querySelectorAll('#feed div')].map(d => d.innerText)")
        rep.setdefault("feed_samples", []).append(feed)
        mp = A.locator("#mpResults").inner_text()
        rep.setdefault("mpresults_by_round", []).append(mp.replace("\n", " | "))
        sc = ra["scores"]
        if sc[0] >= 3 or sc[1] >= 3: break
        A.click("#nextBtn"); B.click("#nextBtn")
        A.wait_for_selector("#duelReadyBtn", timeout=8000); B.wait_for_selector("#duelReadyBtn", timeout=8000)
        if rnd == 1:
            # budgets after R1: winner +10 loser +20
            pa = A.locator(".duel-pts").inner_text(); pb = B.locator(".duel-pts").inner_text()
            rep["budgets_after_r1"] = {"host": pa.replace("\n", " "), "guest": pb.replace("\n", " "), "winner_side": w}
            # shift cap 10 check: try shifting 11
            A.click("[data-dtab='stats']")
    rep["series1_rounds"] = rnd
    rep["series1_final_modal"] = A.locator("#resTitle").inner_text()
    time.sleep(1.5)
    assert A.locator("#resultModal.show").is_visible() and B.locator("#resultModal.show").is_visible()
    rep["final_mpresults"] = A.locator("#mpResults").inner_text().replace("\n", " | ")
    A.screenshot(path=f"{SHOTS}/result.png")
    # Bug 5/6: host starts new Extreme series while guest has NOT dismissed
    A.click("#nextBtn")  # host dismisses
    A.wait_for_selector("#duelStartBtn", timeout=8000)
    A.check("#duelExtChk"); time.sleep(0.4)
    rep["extreme_default_start"] = A.locator("#duelSettings .dcur").inner_text()
    A.click("#duelStartBtn")
    A.wait_for_selector("#duelReadyBtn", timeout=8000)
    time.sleep(0.8)
    rep["guest_old_result_after_new_series"] = B.locator("#resultModal.show").count()
    rep["guest_build_visible"] = B.locator("#duelReadyBtn").is_visible()
    B.screenshot(path=f"{SHOTS}/guest-new-series.png")
    rep["series2_budget"] = A.locator(".duel-pts").inner_text().replace("\n", " ")
    rep["series2_settings_line"] = A.locator("#duelSetLine").inner_text()
    # fight series 2 round 1 and check banners during countdown
    A.screenshot(path=f"{SHOTS}/dbg-host.png"); B.screenshot(path=f"{SHOTS}/dbg-guest.png")
    rep["dbg"] = [A.evaluate("() => [document.body.className, document.querySelector('#resultModal').className, document.querySelector('#betScreen').className]"), B.evaluate("() => [document.body.className, document.querySelector('#resultModal').className, document.querySelector('#betScreen').className]")]
    A.click("#duelReadyBtn"); B.click("#duelReadyBtn")
    ra, ban = wait_end(A, B, check_banner=True)
    rep["series2_r1_banners_during_countdown"] = ban
    sc = ra["scores"]; r2 = 1
    while not (sc[0] >= 3 or sc[1] >= 3):
        A.click("#nextBtn"); B.click("#nextBtn")
        A.wait_for_selector("#duelReadyBtn", timeout=8000); B.wait_for_selector("#duelReadyBtn", timeout=8000)
        if A.locator("#duelReadyBtn").is_disabled():
            forge(A, "Extreme A")
        if B.locator("#duelReadyBtn").is_disabled():
            forge(B, "Extreme B")
        A.click("#duelReadyBtn"); B.click("#duelReadyBtn")
        ra, _ = wait_end(A, B); sc = ra["scores"]; r2 += 1
    rep["series2_rounds"] = r2
    time.sleep(1.0)
    # guest dismiss, ensure no pop back
    B.click("#nextBtn"); time.sleep(1.0)
    rep["guest_result_after_dismiss"] = B.locator("#resultModal.show").count()
    A.click("#nextBtn")
    # wallet reload
    A.goto(BASE, wait_until="load"); A.wait_for_selector("#coinVal")
    rep["wallet"] = [coins0, int(A.locator("#coinVal").inner_text())]
    # solo betting
    C = br.new_context(viewport={"width": 390, "height": 844}).new_page(); att(C, "Solo")
    C.goto(BASE, wait_until="load")
    C.wait_for_function("() => !document.querySelector('#cardA').innerText.includes('…')", timeout=10000)
    C.click("#cardA"); C.click("[data-stake='p25']"); C.click("#fightBtn")
    C.wait_for_selector("#fightScreen.active", timeout=8000); C.click("#ffBtn"); C.click("#ffBtn")
    C.wait_for_selector("#resultModal.show", timeout=30000)
    rep["solo_betting"] = "PASS"
    br.close()
except Exception as ex:
    print("EXC", repr(ex)); rep["exc"] = repr(ex)
finally:
    srv.terminate()
print(json.dumps({"rep": rep, "errors": errors}, indent=1, ensure_ascii=False))
