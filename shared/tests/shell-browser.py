"""Verify offline shell and explicit updates on a localhost fixture. No network or Push service needed."""
import functools
import http.server
import os
import pathlib
import shutil
import tempfile
import threading

from playwright.sync_api import sync_playwright

shared = pathlib.Path(__file__).resolve().parents[1]

class QuietServer(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        super().end_headers()

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Browser cancelled the replaced page request.

def markup(version):
    return f'''<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ExplApp {version}</title><h1>واجهة {version}</h1>
<script src="pwa-core.js"></script><script src="notifications-core.js"></script>
<button id="update" style="min-width:44px;min-height:44px" hidden>تحديث</button>
<script>
document.querySelector('#update').onclick = async () =>
    (await navigator.serviceWorker.getRegistration()).waiting.postMessage({{type:'EXPLAPP_APPLY_UPDATE'}});
</script></html>'''

def run(browser, addr, directory):
    ctx = browser.new_context(viewport={"width":320,"height":720}, is_mobile=True, has_touch=True)
    page=ctx.new_page()
    errors=[]
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(addr+'/a/')
    page.evaluate("navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).then(() => navigator.serviceWorker.ready)")
    page.wait_for_function("navigator.serviceWorker.controller !== null")

    # Persist a synthetic identifier through upgrade and exercise backup on real IndexedDB.
    page.evaluate("""async () => {
      window.db=ExplAppCore.createStorage({app:'shell-fixture',collection:'rows',version:1,validate:r=>typeof r.value==='string'});
      await db.put({id:'a',value:'0012'});
      const snapshot = await db.exportJSON();
      window.backup = new Blob([snapshot]);
      const preview = await db.inspect(window.backup);
      if (preview.count !== 1) throw Error('Backup preview failed');
      await db.close();
    }""")

    other=ctx.new_page()
    other.goto(addr+'/b/')
    other.evaluate("navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).then(() => navigator.serviceWorker.ready)")
    other.wait_for_function("navigator.serviceWorker.controller !== null")

    a=directory/'a'
    # First try a deliberately incomplete release. It must not replace v1.
    code=(shared/'service-worker.template.js').read_text()
    (a/'service-worker.js').write_text(code.replace("VERSION='v1'","VERSION='broken'").replace("new Set([","new Set(['./missing.js',",1))
    page.evaluate("""async () => {
      const r=await navigator.serviceWorker.getRegistration();
      await new Promise((ok,fail)=>{
        const failTimer=setTimeout(()=>fail(Error('missing updatefound or install failure')),8000);
        r.addEventListener('updatefound',()=>{
          const w=r.installing;
          if(!w){clearTimeout(failTimer);fail(Error('no installing worker'));return;}
          const check=()=>{
            if(w.state==='redundant'){clearTimeout(failTimer);ok();}
            if(w.state==='installed'){clearTimeout(failTimer);fail(Error('bad release installed'));}
          };
          w.addEventListener('statechange',check);
          check();
        },{once:true});
        r.update().catch(e=>{clearTimeout(failTimer);fail(e);});
      });
    }""")
    ctx.set_offline(True)
    page.reload()
    assert page.locator("h1").inner_text()=="واجهة v1"

    ctx.set_offline(False)
    (a/'index.html').write_text(markup('v2'))
    (a/'service-worker.js').write_text(code.replace("VERSION='v1'","VERSION='v2'"))
    page.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())")
    page.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)")
    page.reload()
    assert page.locator("h1").inner_text()=="واجهة v1"
    # The first tab keeps the old release until the person actively accepts.
    page.evaluate("""() => {
      window.activated = new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));
      document.querySelector('#update').hidden=false;
    }""")
    page.locator("#update").click()
    page.evaluate("Promise.race([window.activated,new Promise((_,reject)=>setTimeout(()=>reject(Error('activation timed out')),8000))])")
    ctx.set_offline(True)
    page.reload()
    other.reload()
    assert page.locator("h1").inner_text()=="واجهة v2"
    assert other.locator("h1").inner_text()=="واجهة v1"
    assert page.evaluate("""async () => {
      const db=ExplAppCore.createStorage({app:'shell-fixture',collection:'rows',version:1,validate:r=>typeof r.value==='string'});
      const rows=await db.list();await db.close();return rows[0].value;
    }""")=="0012"
    assert not errors, errors
    ctx.close()
    print('PASS shell browser: offline cold reload, incomplete install, explicit release, scoped caches, IndexedDB preserved')

def main():
    with tempfile.TemporaryDirectory() as root, sync_playwright() as pw:
        directory=pathlib.Path(root)
        for scope in ('a','b'):
            d=directory/scope;d.mkdir()
            (d/'index.html').write_text(markup('v1'))
            for src,dst in [('pwa-core.js','pwa-core.js'),('notifications-core.js','notifications-core.js'),
                            ('service-worker.template.js','service-worker.js')]:
                shutil.copyfile(shared/src,d/dst)
        handler=functools.partial(QuietServer,directory=root)
        with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            binary=os.environ.get('CHROMIUM_BIN')
            browser=pw.chromium.launch(executable_path=binary,args=['--no-sandbox'])
            try:
                run(browser,f'http://127.0.0.1:{server.server_port}',directory)
            finally:
                browser.close();server.shutdown()

if __name__=='__main__':
    main()
