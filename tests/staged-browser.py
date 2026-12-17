"""Mobile WebKit integration. Uses the pinned real ExcelJS bundle and mocked OCR/vision transport."""
import io
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from openpyxl import load_workbook
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()

def image(name, color):
    buf=io.BytesIO()
    Image.new("RGB",(60,50),color).save(buf, format="PNG")
    return {"name":name, "mimeType":"image/png", "buffer":buf.getvalue()}

with sync_playwright() as p:
    executable=os.environ.get("WEBKIT_EXEC")
    browser = p.chromium.launch(executable_path=os.environ["CHROMIUM_EXEC"],args=["--no-sandbox"]) if "CHROMIUM_EXEC" in os.environ else p.webkit.launch(**({"executable_path": executable} if executable else {}))
    page=browser.new_page(viewport={"width":320,"height":720},is_mobile=True,has_touch=True,service_workers="block")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("https://cdn.jsdelivr.net/**",lambda r:r.fulfill(status=200,content_type="text/javascript",path=os.environ["EXCELJS_DIR"]) if "/exceljs@" in r.request.url else r.fulfill(status=200,content_type="text/javascript",body=""))
    seen=[]
    def intercept(r):
        seen.append(r.request.method)
        r.fulfill(status=200,headers={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"POST,OPTIONS"},json={"rows":[["الصنف","السعر"],["قلم","3"]]})
    page.route("https://example.com/table",intercept)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth")<=320
    page.evaluate("""() => {
      window.calls=0;
      window.Tesseract={async createWorker(){return {setParameters:async()=>{},terminate:async()=>{},
        recognize:async()=>{const n=++calls;return {data:{confidence:98,text:'صنف\\tمبلغ\\tتاريخ\\n00'+n+'\\t25\\t2026-12-17'}};}}}};
    }""".replace("\\\\n","\\n").replace("\\\\t","\\t"))
    page.locator("#enhanceImage").uncheck()
    page.locator("#imageOutput").select_option("sheets")
    page.locator("#imageInput").set_input_files([image("one.png","white"),{"name":"broken.png","mimeType":"image/png","buffer":b"bad"},image("three.png","gray")])
    page.locator("#processBtn").click()
    page.wait_for_function("!document.querySelector('#processBtn').disabled")
    assert "2 من 3" in page.locator("#status").inner_text()
    page.locator("#activeSheetSelect").select_option("1")
    first=page.locator("#dataTable tbody td").nth(0)
    assert first.inner_text()=="002"
    first.fill("009")
    page.locator("#undoDeletion").click()
    assert first.inner_text()=="002"
    page.locator("#redoEdit").click()
    assert first.inner_text()=="009"
    page.locator("#retainDraft").check()
    page.locator("#excelTotals").check()
    with page.expect_download() as download:
        page.locator("#exportExcel").click()
    wb=load_workbook(io.BytesIO(Path(download.value.path()).read_bytes()))
    assert wb.sheetnames==["one","three"]
    assert wb["three"]["A2"].value=="009" and wb["three"]["B2"].value==25
    assert wb["three"]["B3"].value=="=SUM(B2:B2)"
    assert wb["three"]["C2"].value.year==2026 and wb["three"].sheet_view.rightToLeft
    page.reload()
    assert page.locator("#activeSheetSelect").input_value()=="1"
    assert first.inner_text()=="009"
    # Optional cloud recognition sends no request when the dialog is dismissed.
    page.locator("#imageInput").set_input_files(image("single.png","white"))
    page.get_by_text("الوضع الفائق (AI Vision)",exact=True).click()
    page.locator("#visionEnabled").check()
    page.locator("#visionEndpoint").fill("https://example.com/table")
    page.locator("#visionToken").fill("x"*43)
    dismiss=lambda d:d.dismiss()
    page.on("dialog",dismiss)
    page.locator("#processBtn").click()
    page.wait_for_function("!document.querySelector('#processBtn').disabled")
    assert seen==[] and first.inner_text()=="009"
    page.remove_listener("dialog",dismiss)
    page.on("dialog",lambda d:d.accept())
    page.locator("#processBtn").click()
    page.wait_for_function("!document.querySelector('#processBtn').disabled")
    assert "POST" in seen and "بالذكاء الاصطناعي" in page.locator("#status").inner_text()
    assert not page.evaluate("JSON.stringify(localStorage).includes('xxxxxxxx')")
    # Synthetic ClipboardEvent verifies routing independently of iOS permission UI.
    page.evaluate("""() => {const dt=new DataTransfer();
     dt.items.add(new File([new Uint8Array([1,2,3])],'pasted.png',{type:'image/png'}));
     document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}));}""")
    assert "pasted.png" in page.locator("#status").inner_text()
    assert not errors,errors
    browser.close()
print("Mobile browser 320px: batch order/partial failure, undo/redo, restored sheets, real XLSX, consent, mock vision, paste.")
