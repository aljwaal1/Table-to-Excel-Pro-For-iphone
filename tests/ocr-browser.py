"""Run with Python Playwright + Pillow and WebKit installed; no CDN access required."""
import io
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent.parent
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
# Its OCR geometry is at the app's 2.25× scale. This test uses fake OCR
# output intentionally so that image wiring and fallback are deterministic.
im = Image.new("RGB", (640, 480), "#fff")
ink = ImageDraw.Draw(im)
# The inset table occupies less than one third of the page height, with
# rule gaps comparable to low-contrast seams in a photograph.
for x in (170, 263, 355, 446):
    for y in range(142, 290):
        if y % 29 < 23:
            ink.line((x, y, x + 1, y), fill="black")
for y in (142, 194, 238, 289):
    for x in range(170, 447):
        if x % 31 < 25:
            ink.line((x, y, x, y + 1), fill="black")
buf = io.BytesIO()
im.save(buf, format="PNG")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ['CHROMIUM_EXEC'], args=['--no-sandbox']) if 'CHROMIUM_EXEC' in os.environ else p.webkit.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(url, wait_until="load")
    page.evaluate("""() => {
      window.ocrCalls = [];
      const word=(x,y,text)=>({text,bbox:{x0:x*2.25,x1:(x+44)*2.25,y0:y*2.25,y1:(y+14)*2.25}});
      window.Tesseract={async createWorker(lang,_,options){
        ocrCalls.push({lang});
        return {setParameters:async()=>{},terminate:async()=>{ocrCalls.at(-1).closed=true},
          recognize:async()=>{options.logger({status:'recognizing text',progress:.5});return {data:{
            text:'الصنف  الكمية  السعر\\nدفتر    ١٠\\nقلم  ٢  ٣',confidence:91,
            words:[word(379,155,'الصنف'),word(289,155,'الكمية'),word(192,155,'السعر'),
              word(379,210,'دفتر'),word(192,210,'١٠'),
              word(379,253,'قلم'),word(289,253,'٢'),word(192,253,'٣')]
          }}}};}};
    }""")
    def extract():
        page.locator("#imageInput").set_input_files({"name": "fixture.png", "mimeType": "image/png", "buffer": buf.getvalue()})
        page.locator("#processBtn").click()
        page.locator("#processBtn").wait_for(state="visible")
        expect(page.locator("#processBtn")).to_be_enabled()
    extract()
    assert "خلايا الشبكة" in page.locator("#status").inner_text()
    assert page.locator("#dataTable tr").evaluate_all(
        "(trs)=>trs.map(tr=>[...tr.cells].map(x=>x.textContent))"
    ) == [["الصنف", "الكمية", "السعر"], ["دفتر", "", "١٠"], ["قلم", "٢", "٣"]]
    assert page.evaluate("ocrCalls") == [{"lang": "ara+eng", "closed": True}]
    page.on("dialog", lambda dialog: dialog.accept())
    page.locator("#enhanceImage").uncheck()
    extract()
    assert "دون الاعتماد على حدود الخلايا" in page.locator("#status").inner_text()
    assert len(page.evaluate("ocrCalls")) == 2
    assert not errors, errors
    browser.close()
print("Mobile browser: local grid path, missing cell, original-image fallback, worker cleanup.")
