"""Headless browser test for docs/index.html: load a panel company, run the screen, read the result."""
import pathlib, re, sys
from playwright.sync_api import sync_playwright

page_url = (pathlib.Path(__file__).parent / "index.html").resolve().as_uri()
company = sys.argv[1] if len(sys.argv) > 1 else "CECO ENVIRONMENTAL CORP"

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(page_url)
    pg.select_option("#companySelect", label=company)
    pg.click("#loadBtn")
    pg.click("#runBtn")
    text = pg.inner_text("#results")
    flags = len(pg.query_selector_all("#results .flag"))
    print("page errors:", errors or "none")
    print("flags shown:", flags)
    print(text.splitlines()[0])
    pg.screenshot(path=str(pathlib.Path(__file__).parent / "screenshot.png"), full_page=True)
    b.close()
