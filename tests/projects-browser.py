"""Local full app fixture; CHROMIUM_EXEC selects an installed Chromium."""
import json
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
s=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root))
Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXEC'),args=['--no-sandbox'])
    for width in (320,390):
        ctx=b.new_context(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
        pg=ctx.new_page()
        errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        legacy='{"version":2,"sheets":[{"name":"أ","rows":[["رقم","اسم"],["0012","أحمد"]]},{"name":"ب","rows":[["س"]]}],"sheetIndex":0}'
        pg.goto(url)
        pg.evaluate("(v)=>localStorage.setItem('smart-table-local-draft-v1',v)",legacy)
        pg.reload()
        expect(pg.locator('#dataTable td').first).to_have_text('0012')
        pg.locator('#projectSection summary').click()
        pg.locator('#projectTitle').fill('أرشيف العقود')
        pg.locator('#projectCopy').click()
        expect(pg.locator('#projectCurrent')).to_contain_text('أرشيف العقود')
        assert pg.evaluate("localStorage.getItem('smart-table-local-draft-v1')")==legacy
        pg.locator('#dataTable td').first.fill('0073')
        expect(pg.locator('#projectDirty')).to_be_visible()
        pg.locator('#projectSave').click()
        expect(pg.locator('#projectDirty')).to_be_hidden()
        with pg.expect_download() as dl:
            pg.locator('#projectExport').click()
        portable=Path(dl.value.path()).read_text()
        assert json.loads(portable)['workbook']['sheets'][0]['rows'][1][0]=='0073'
        pg.locator('#projectReturn').click()
        expect(pg.locator('#dataTable td').first).to_have_text('0012')
        pg.locator('#projectImport').set_input_files({'name':'copy.json','mimeType':'application/json','buffer':portable.encode()})
        expect(pg.locator('#projectStatus')).to_contain_text('استُوردت النسخة')
        expect(pg.locator('#projectPicker option')).to_have_count(3)
        expect(pg.locator('#dataTable td').first).to_have_text('0012')
        pg.locator('#projectOpen').click()
        expect(pg.locator('#dataTable td').first).to_have_text('0073')
        assert pg.evaluate("localStorage.getItem('smart-table-local-draft-v1')")==legacy
        observed=pg.evaluate("""async ()=>{const store=TableProjects.createStore(), [a,b]=await store.list(), old=await store.get(a.id);
          const changed={title:'مجلد مستقل',workbook:old.workbook};await store.save(changed,old);
          try{await store.save({title:'لا يستبدل',workbook:old.workbook},old);return false;}catch(e){return (await store.get(a.id)).title===changed.title&&(await store.get(b.id)).title===b.title;}}""")
        assert observed
        assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
        pg.wait_for_function('!!navigator.serviceWorker.controller')
        ctx.set_offline(True)
        pg.reload()
        pg.locator('#projectSection summary').click()
        expect(pg.locator('#projectPicker option')).to_have_count(3)
        assert not errors,errors
        ctx.close()
        print('PASS',width,'legacy V2 recovery, project save/open, portable JSON, conflict, unaffected sibling project, offline')
    b.close()
