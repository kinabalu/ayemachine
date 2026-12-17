"""Exercise the beat maker in WebKit with iPhone emulation."""
import sys, pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.webkit.launch(); c = b.new_context(**p.devices["iPhone 14"]); g = c.new_page(); errs = []
    g.on("pageerror", lambda e: errs.append(e.message))
    g.goto(sys.argv[1]); g.wait_for_timeout(400)
    g.get_by_role("button", name="Clear").tap()
    g.locator('.cell[data-k="d"][data-r="4"][data-s="2"]').tap(); g.locator('.cell[data-k="a"][data-r="5"][data-s="0"]').tap()
    print("cells", g.evaluate("[ayeMachine.state.pats[0].d[4].join(''), ayeMachine.state.pats[0].a[5].join('')]"))
    g.locator("#play").tap(); seen = []
    for _ in range(6):
        seen.append(g.evaluate("document.querySelector('.ayes .now')?.dataset.s")); g.wait_for_timeout(130)
    print("playhead", seen, "width", g.evaluate("[document.documentElement.scrollWidth, innerWidth]"))
    print("export bytes", g.evaluate("ayeMachine.render().then(b => b.size)"))
    g.screenshot(path=sys.argv[2]); print("errors", errs); b.close()
