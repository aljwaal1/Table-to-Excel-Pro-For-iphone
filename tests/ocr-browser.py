"""Run with Python Playwright + Pillow and WebKit installed; no CDN access required."""
import io
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
# Its OCR geometry is at the app's 2.25× scale. This test uses fake OCR
# output intentionally so that image wiring and fallback are deterministic.
im = Image.new("RGB", (480, 300), "#fff")
ink = ImageDraw.Draw(im)
for x in (20, 160, 310, 450):
    ink.line((x, 20, x, 280), fill="black", width=2)
for y in (20, 100, 190, 280):
    ink.line((20, y, 450, y), fill="black", width=2)
buf = io.BytesIO()
im.save(buf, format="PNG")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ['CHROMIUM_EXEC'], args=['--no-sandbox']) if 'CHROMIUM_EXEC' in os.environ else p.webkit.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("https://cdn.jsdelivr.net/**", lambda route: route.fulfill(status=200, content_type="application/javascript", body=""))
    page.goto(url, wait_until="load")
    page.evaluate("""() => {
      window.ocrCalls = [];
      const word=(x,y,text)=>({text,bbox:{x0:x*2.25,x1:(x+44)*2.25,y0:y*2.25,y1:(y+14)*2.25}});
      window.Tesseract={async createWorker(lang,_,options){
        ocrCalls.push({lang});
        return {setParameters:async()=>{},terminate:async()=>{ocrCalls.at(-1).closed=true},
          recognize:async()=>{options.logger({status:'recognizing text',progress:.5});return {data:{
            text:'الصنف  الكمية  السعر\\nدفتر    ١٠\\nقلم  ٢  ٣',confidence:91,
            words:[word(340,40,'الصنف'),word(190,40,'الكمية'),word(60,40,'السعر'),
              word(340,130,'دفتر'),word(60,130,'١٠'),
              word(340,220,'قلم'),word(190,220,'٢'),word(60,220,'٣')]
          }}}};}};
    }""")
    def extract():
        page.locator("#imageInput").set_input_files({"name": "fixture.png", "mimeType": "image/png", "buffer": buf.getvalue()})
        page.locator("#processBtn").click()
        page.locator("#processBtn").wait_for(state="visible")
        page.wait_for_function("!document.getElementById('processBtn').disabled")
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
