# v0.9.3 regression: Draft and FvF modes (reached through the in-room tabs) still work; duel 30s time limit in the browser
import os, time, json, subprocess
from playwright.sync_api import sync_playwright
PORT = 3097; BASE = f"http://127.0.0.1:{PORT}"; SHOTS = "/workspace/brawl-bets-shots/v0.9.3"
srv = subprocess.Popen(["node", "server.js"], cwd="/workspace/brawl-bets", env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
errors, rep, fails = [], {}, []
def ok(n, c, i=None):
    rep[n] = ("PASS" if c else "FAIL") + ("" if i is None else " " + json.dumps(i, ensure_ascii=False))
    if not c: fails.append(n)
def att(pg, t):
    pg.on("pageerror", lambda e: errors.append(f"{t} pageerror: {e}"))
    pg.on("console", lambda m: errors.append(f"{t} console.error: {m.text}") if m.type == "error" else None)
def room(A, B):
    A.click("#mpBtn"); A.fill("#mpNick", "Leg"); A.click("#mpCreate")
    A.wait_for_selector("#roomCode", timeout=15000); code = A.locator("#roomCode").inner_text().strip()
    B.goto(BASE + "/?room=" + code, wait_until="load"); B.wait_for_selector("#mpNick", timeout=10000)
    B.fill("#mpNick", "Guest"); B.click("#mpJoin"); B.wait_for_selector("#roomCode", timeout=15000)
    return code
try:
  with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    vp = {"width": 390, "height": 844}
    # ---- Draft via tab
    A = br.new_context(viewport=vp).new_page(); B = br.new_context(viewport=vp).new_page(); att(A, "dA"); att(B, "dB")
    A.goto(BASE, wait_until="load"); room(A, B)
    A.click("#rbMode [data-mode='draft']"); A.wait_for_selector("#draftStartBtn", timeout=10000)
    A.wait_for_function("() => !document.querySelector('#draftStartBtn').disabled", timeout=10000)
    A.click("#draftStartBtn")
    steps = 0
    for step in range(8):
        sel = '[data-dpick]' if step < 5 else '[data-rpick]'
        try:
            A.wait_for_selector('#draftPanel ' + sel, timeout=15000); B.wait_for_selector('#draftPanel ' + sel, timeout=15000)
        except Exception: break
        A.locator('#draftPanel ' + sel).first.click(); B.locator('#draftPanel ' + sel).nth(1).click(); steps += 1; time.sleep(0.3)
    ok("draft_picks_completed", steps == 8, steps)
    A.wait_for_selector("#fightScreen.active", timeout=20000); B.wait_for_selector("#fightScreen.active", timeout=20000)
    A.click("#ffBtn"); A.click("#ffBtn")
    A.wait_for_selector("#resultModal.show", timeout=240000); B.wait_for_selector("#resultModal.show", timeout=240000)
    ok("draft_tournament_finished", True, A.locator("#resTitle").inner_text())
    A.screenshot(path=f"{SHOTS}/draft-result.png")
    A.context.close(); B.context.close()
    # ---- FvF via tab
    A = br.new_context(viewport=vp).new_page(); B = br.new_context(viewport=vp).new_page(); att(A, "fA"); att(B, "fB")
    A.goto(BASE, wait_until="load"); room(A, B)
    A.click("#rbMode [data-mode='fvf']"); time.sleep(1)
    rep["fvf_panel_host"] = A.locator("#fvfPanel").inner_text().replace("\n", " | ")[:300]
    rep["fvf_panel_guest"] = B.locator("#fvfPanel").inner_text().replace("\n", " | ")[:300]
    ok("fvf_panel_shown", A.locator("#fvfPanel").is_visible() and len(rep["fvf_panel_host"]) > 0)
    if A.locator("#fvfWatch").count() and B.locator("#fvfWatch").count():
        A.click("#fvfWatch"); B.click("#fvfWatch")
        try:
            A.wait_for_selector("#fightScreen.active", timeout=20000); A.click("#ffBtn"); A.click("#ffBtn")
            A.wait_for_selector("#resultModal.show", timeout=120000); B.wait_for_selector("#resultModal.show", timeout=120000)
            ok("fvf_watch_fight_finished", True, A.locator("#resTitle").inner_text())
        except Exception as e: ok("fvf_watch_fight_finished", False, repr(e)[:200])
    A.context.close(); B.context.close()
    # ---- Duel with 30s time limit in the browser
    A = br.new_context(viewport=vp).new_page(); B = br.new_context(viewport=vp).new_page(); att(A, "tA"); att(B, "tB")
    A.goto(BASE, wait_until="load"); room(A, B)
    A.click("#rbMode [data-mode='duel']"); A.wait_for_selector("#duelStartBtn", timeout=10000)
    A.click("[data-dset='time:30']"); A.click("[data-dset='bestOf:1']"); time.sleep(0.5)
    rep["guest_sees_time_setting"] = B.locator("#duelSettings").inner_text().replace("\n", " ")
    A.click("#duelStartBtn"); A.wait_for_selector("#duelReadyBtn", timeout=8000); B.wait_for_selector("#duelReadyBtn", timeout=8000)
    rep["build_line_timed"] = A.locator("#duelSetLine").inner_text()
    for pg in (A, B):
        if pg.locator("#duelReadyBtn").is_disabled():
            pg.click("[data-dtab='sig']")
            if pg.locator("#fName").count(): pg.fill("#fName", "Timed Sig")
            if pg.locator("#fGo").count(): pg.click("#fGo")
    A.wait_for_function("() => !document.querySelector('#duelReadyBtn').disabled", timeout=5000)
    A.click("#duelReadyBtn"); B.click("#duelReadyBtn")
    A.wait_for_selector("#fightScreen.active", timeout=15000); time.sleep(4.5)
    rep["timer_hud_at_start"] = A.evaluate("() => (document.querySelector('#timer') || document.querySelector('.timer') || {}).innerText")
    A.screenshot(path=f"{SHOTS}/duel-30s-limit.png")
    A.wait_for_selector("#resultModal.show", timeout=90000); B.wait_for_selector("#resultModal.show", timeout=90000)
    ra = A.evaluate("() => window.__BB_last"); rb = B.evaluate("() => window.__BB_last")
    ok("timed_duel_synced", ra["winner"] == rb["winner"])
    ok("timed_duel_finished", True, A.locator("#resTitle").inner_text() + " / " + A.locator("#mpResults").inner_text().replace("\n", " | "))
    ok("best_of_1_result_is_series_end", A.evaluate("() => window.__BB.mp.room.phase") == "duel_done", A.evaluate("() => window.__BB.mp.room.phase"))
    ok("no_page_errors", not errors, errors)
    br.close()
except Exception as ex:
    fails.append("exception"); rep["exception"] = repr(ex)
finally:
    srv.terminate()
print(json.dumps({"rep": rep, "fails": fails, "errors": errors}, indent=1, ensure_ascii=False))
