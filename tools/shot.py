"""Drive the game in real Chrome: open a URL, run steps, take screenshots, print console errors.
usage: python -I tools/shot.py <out_dir> <url_query> [WxH] step step ...
steps: wait:SEC  shot:NAME  key:CODE  hold:CODE:SEC  click:X:Y  js:CODE  type:TEXT
example: python -I tools/shot.py tmp/a "?crew=kbA&bots=1&island=1&skiplesson" 1280x720 wait:4 shot:start hold:KeyD:1 shot:moved
"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
if not os.path.exists(CHROME):
    CHROME = r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"

out, query = sys.argv[1], sys.argv[2]
import re
if len(sys.argv) > 3 and re.fullmatch(r"\d+x\d+", sys.argv[3]):
    size, steps = sys.argv[3], sys.argv[4:]
else:
    size, steps = "1280x720", sys.argv[3:]
w, h = map(int, size.split("x"))
os.makedirs(out, exist_ok=True)
port = os.environ.get("PORT", "5216")
url = f"http://localhost:{port}/{query}"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_page(viewport={"width": w, "height": h})
    errs = []
    pg.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errs.append(f"[pageerror] {e}"))
    pg.goto(url)
    for s in steps:
        kind, _, rest = s.partition(":")
        if kind == "wait":
            time.sleep(float(rest))
        elif kind == "shot":
            pg.screenshot(path=os.path.join(out, rest + ".png"))
            print("shot", rest)
        elif kind == "key":
            pg.keyboard.press(rest)
        elif kind == "hold":
            code, sec = rest.rsplit(":", 1)
            pg.keyboard.down(code); time.sleep(float(sec)); pg.keyboard.up(code)
        elif kind == "click":
            x, y = rest.split(":")
            pg.mouse.click(float(x), float(y))
        elif kind == "js":
            r = pg.evaluate(rest)
            print("js ->", r)
        elif kind == "type":
            pg.keyboard.type(rest)
    for e in errs[:30]:
        print(e)
    b.close()
