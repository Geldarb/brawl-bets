# v0.9.3 homepage: one multiplayer entry, in-room mode tabs obvious, deep link + ?room= join still work (390x844, two contexts)
import os, time, json, subprocess
from playwright.sync_api import sync_playwright
PORT = 3095; BASE = f"http://127.0.0.1:{PORT}"; SHOTS = "/workspace/brawl-bets-shots/v0.9.3"
os.makedirs(SHOTS, exist_ok=True)
srv = subprocess.Popen(["node", "server.js"], cwd="/workspace/brawl-bets", env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
errors, rep, fails = [], [], []
def ok(name, cond, info=None):
    rep.append((name, "PASS" if cond else "FAIL", info))
    if not cond: fails.append(name)
def att(pg, t):
    pg.on("pageerror", lambda e: errors.append(f"{t} pageerror: {e}"))
    pg.on("console", lambda m: errors.append(f"{t} console.error: {m.text}") if m.type == "error" else None)
try:
  with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    vp = {"width": 390, "height": 844}
    A = br.new_context(viewport=vp).new_page(); att(A, "host")
    A.goto(BASE, wait_until="load"); A.wait_for_selector("#mpBtn")
    home = A.evaluate("""() => [...document.querySelectorAll('#betScreen button, .menu button, button')].filter(b => b.offsetParent).map(b => b.id + ':' + b.innerText.replace(/\\n/g,' / '))""")
    rep.append(("home_visible_buttons", home))
    ok("no_draft_button", A.locator("#draftBtn").count() == 0 and not any("Draft Tournament" in b and "Play with a friend" not in b for b in home))
    ok("no_duel_button", A.locator("#duelBtn").count() == 0 and not any("Build-a-Brawler Duel" in b and "Play with a friend" not in b for b in home))
    mp = A.locator("#mpBtn").inner_text()
    ok("single_multiplayer_entry", A.locator("#mpBtn").is_visible() and mp.startswith("👥 Play with a friend"), mp.replace("\n", " / "))
    ok("mp_description_general", "each bets their own coins" not in mp and all(k in mp for k in ["betting", "Fighter vs Fighter", "Draft", "Duel"]), mp.replace("\n", " / "))
    A.screenshot(path=f"{SHOTS}/home.png", full_page=True)
    # host creates a room
    A.click("#mpBtn"); A.fill("#mpNick", "Leg"); A.click("#mpCreate")
    A.wait_for_function("() => /Room\\s+[A-Z]{4}/.test(document.body.innerText)", timeout=15000)
    code = A.evaluate("() => (document.body.innerText.match(/Room\\s+([A-Z]{4})/) || [])[1]")
    rep.append(("room_code", code))
    # guest joins through the ?room=CODE deep link (fresh context, no saved room)
    B = br.new_context(viewport=vp).new_page(); att(B, "guest")
    B.goto(f"{BASE}/?room={code}", wait_until="load")
    B.wait_for_selector("#mpScreen.active", timeout=10000)
    ok("deeplink_opens_join_with_code", B.input_value("#mpCode") == code, B.input_value("#mpCode"))
    ok("lobby_lead_general", "each bets their own coins" not in B.locator("#mpLead").inner_text(), B.locator("#mpLead").inner_text())
    B.fill("#mpNick", "Guest"); B.click("#mpJoin")
    B.wait_for_function("() => document.querySelector('#rbMode') && document.querySelector('#rbMode').innerText.length > 0", timeout=15000)
    A.wait_for_function("() => document.querySelectorAll('#rbMode [data-mode]').length === 4", timeout=10000)
    tabs = A.locator("#rbMode").inner_text().replace("\n", " | ")
    boxes = A.evaluate("() => [...document.querySelectorAll('#rbMode [data-mode]')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.mode, Math.round(r.width), Math.round(r.height), r.top >= 0 && r.bottom <= innerHeight]; })")
    ok("host_mode_tabs_labelled", "Pick a mode" in tabs and all(k in tabs for k in ["Bet", "FvF", "Draft", "Duel"]), tabs)
    ok("host_mode_tabs_big_and_on_screen", len(boxes) == 4 and all(b[2] >= 44 and b[3] for b in boxes), boxes)
    ok("guest_sees_current_mode", "Betting round" in B.locator("#rbMode").inner_text(), B.locator("#rbMode").inner_text())
    A.screenshot(path=f"{SHOTS}/room-mode-tabs.png")
    # each tab switches the room mode, guest follows
    for mode, needle in [("duel", "Build-a-Brawler"), ("draft", "Draft"), ("fvf", "Fighter vs Fighter"), ("bet", "Betting round")]:
        A.click(f"#rbMode [data-mode='{mode}']")
        got = B.wait_for_function(f"() => document.querySelector('#rbMode').innerText.includes({json.dumps(needle)})", timeout=8000)
        time.sleep(0.5)
        on = A.evaluate(f"() => document.querySelector(\"#rbMode [data-mode='{mode}']\").classList.contains('on')")
        ok(f"tab_{mode}_switches_room", bool(got) and on, B.locator("#rbMode").inner_text().replace("\n", " "))
        if mode == "duel":
            ok("duel_lobby_has_settings", A.locator("#duelSettings").count() == 1 and B.locator("#duelSettings").count() == 1)
    # shared ?room= link opened by someone already in the room resumes it
    B.goto(f"{BASE}/?room={code}", wait_until="load")
    resumed = False
    try:
        B.wait_for_function(f"() => document.body.innerText.includes({json.dumps(code)}) && document.querySelector('#rbMode') && document.querySelector('#rbMode').innerText.length > 0", timeout=10000); resumed = True
    except Exception: pass
    ok("deeplink_rejoin_existing_room", resumed)
    # a bad/old link code shows the join screen with an error, not a crash
    C = br.new_context(viewport=vp).new_page(); att(C, "bad")
    C.goto(f"{BASE}/?room=ZZZZ", wait_until="load"); C.wait_for_selector("#mpScreen.active", timeout=10000)
    C.fill("#mpNick", "Nope"); C.click("#mpJoin"); time.sleep(1.5)
    ok("unknown_room_link_handled", "No room" in C.locator("#mpScreen").inner_text(), C.locator("#mpScreen").inner_text().replace("\n", " ")[:160])
    ok("no_page_errors", not errors, errors)
    br.close()
except Exception as ex:
    fails.append("exception"); rep.append(("exception", repr(ex)))
finally:
    srv.terminate()
print(json.dumps({"rep": rep, "fails": fails, "errors": errors}, indent=1, ensure_ascii=False))
