"""Test the live export controls with real XLSX files under mobile-size Chromium."""
import io,json,os
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=repo))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
seed={'version':2,'sheets':[{'name':'عقود','rows':[['رقم الحساب','مرجع','المبلغ'],['12345','2026-12-17','25'],['67890','4','-4']]},{'name':'إيرادات','rows':[['القيمة'],['12345']]}],'sheetIndex':0}
def workbook(page):
    with page.expect_download() as download:
        page.locator('#exportExcel').click()
    return load_workbook(io.BytesIO(Path(download.value.path()).read_bytes()))
with sync_playwright() as p:
    opts={'executable_path':os.environ['CHROMIUM_EXEC']} if os.environ.get('CHROMIUM_EXEC') else {}
    browser=p.chromium.launch(**opts,args=['--no-sandbox'])
    for width in (320,390):
        ctx=browser.new_context(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
        page=ctx.new_page()
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.evaluate("(value)=>localStorage.setItem('smart-table-local-draft-v1',value)",json.dumps(seed,ensure_ascii=False))
        page.reload()
        expect(page.locator('#dataTable tbody td').first).to_have_text('12345')
        page.wait_for_function("!!globalThis.ExcelJS")
        page.locator('#excelTextOptions summary').click()
        page.get_by_role('checkbox',name='1 · رقم الحساب').check()
        page.get_by_role('checkbox',name='2 · مرجع').check()
        page.locator('#excelTotals').check()
        w=workbook(page)
        assert w['عقود']['A2'].value=='12345' and w['عقود']['A2'].data_type=='s'
        assert w['عقود']['B2'].value=='2026-12-17' and w['عقود']['B2'].data_type=='s'
        assert w['عقود']['C2'].value==25 and w['عقود']['C4'].value=='=SUM(C2:C3)'
        assert w['إيرادات']['A2'].value==12345 and w['إيرادات']['A2'].data_type=='n'
        page.locator('#activeSheetSelect').select_option('1')
        expect(page.get_by_role('checkbox',name='1 · القيمة')).not_to_be_checked()
        page.locator('#activeSheetSelect').select_option('0')
        expect(page.get_by_role('checkbox',name='1 · رقم الحساب')).to_be_checked()
        expect(page.get_by_role('checkbox',name='2 · مرجع')).to_be_checked()
        assert page.locator('#dataTable tbody td').first.inner_text()=='12345'
        page.locator('#dataTable tbody td').first.fill('55555')
        page.locator('#undoDeletion').click()
        expect(page.locator('#dataTable tbody td').first).to_have_text('12345')
        expect(page.get_by_role('checkbox',name='1 · رقم الحساب')).to_be_checked()
        assert workbook(page)['عقود']['A2'].value=='12345'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        print('PASS',width,'real Excel workbook: selected types, totals, isolated sheet settings, untouched values')
        ctx.close()
