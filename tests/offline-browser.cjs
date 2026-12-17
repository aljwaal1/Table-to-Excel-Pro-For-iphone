/* Run against a localhost/HTTPS server for this checkout (or a completed app).
   PLAYWRIGHT_MODULE may point to an external playwright-core install. */
const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
(async()=>{
  const browser=await (process.env.WEBKIT?webkit:chromium).launch({
    ...(process.env.WEBKIT?{}:{executablePath:process.env.CHROMIUM||'/usr/bin/chromium'}),
    args:process.env.WEBKIT?[]:['--no-sandbox','--no-zygote','--single-process'],
    ...(!process.env.ASSET_MIRROR&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}}:{})
  });
  try{
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844}});
    if(process.env.ASSET_MIRROR){
      const {ASSETS}=require('../table-offline.js');
      const {join}=require('node:path');
      for(const [name,url] of Object.entries(ASSETS)){
        await ctx.route(url,route=>route.fulfill({
          path:join(process.env.ASSET_MIRROR,name),
          contentType:name.endsWith('.gz')?'application/gzip':'application/javascript',
          headers:{'access-control-allow-origin':'*'}
        }));
      }
    }
    const page=await ctx.newPage();
    await page.goto(process.env.APP_URL||'http://127.0.0.1:18761/app/');
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await page.locator('.options-stack').filter({has:page.locator('#offlineInstall')}).locator('summary').click();
    await page.locator('#offlineInstall').click();
    await page.waitForFunction(()=>document.getElementById('offlineStatus').textContent.includes('متاحة حاليًا'),{},{timeout:120000});
    assert.equal(await page.evaluate(()=>TableOffline.isReady()),true);
    await ctx.unrouteAll();
    await ctx.setOffline(true);
    await page.reload({waitUntil:'load'});
    const values=await page.evaluate(async()=>{
      const canvas=document.createElement('canvas');
      canvas.width=400;canvas.height=120;
      const c=canvas.getContext('2d');
      c.fillStyle='white';c.fillRect(0,0,400,120);
      c.fillStyle='black';c.font='bold 38px Arial';c.fillText('TEST 123',28,76);
      const worker=await Tesseract.createWorker('ara+eng',1,{
        ...TableOffline.ocrOptions,
        cacheMethod:'none'
      });
      try{
        const {data:{text}}=await worker.recognize(canvas);
        const pdf=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
        return [text.trim(),typeof ExcelJS.Workbook,typeof mammoth.extractRawText,typeof pdf.getDocument,await TableOffline.isReady()];
      }finally{await worker.terminate();}
    });
    assert.deepEqual(values,['TEST 123','function','function','function',true]);
    if(process.env.DOCUMENT_FIXTURES){
      const {join}=require('node:path');
      page.on('dialog',d=>d.accept());
      await page.locator('[data-mode="pdf"]').click();
      await page.locator('#pdfSheets').check();
      await page.locator('#pdfInput').setInputFiles(join(process.env.DOCUMENT_FIXTURES,'fixture.pdf'));
      await page.locator('#processBtn').click();
      await page.waitForFunction(()=>!document.getElementById('processBtn').disabled);
      assert.match(await page.locator('#status').textContent(),/تم استخراج 2/);
      await page.locator('#activeSheetSelect').selectOption('1');
      assert.match(await page.locator('#dataTable tbody').textContent(),/Code2/);
      await page.locator('[data-mode="word"]').click();
      await page.locator('#wordInput').setInputFiles(join(process.env.DOCUMENT_FIXTURES,'fixture.docx'));
      await page.locator('#processBtn').click();
      await page.waitForFunction(()=>!document.getElementById('processBtn').disabled);
      assert.match(await page.locator('#status').textContent(),/بيانات Word/);
      assert.match(await page.locator('#dataTable tbody').textContent(),/Code25/);
      const downloaded=page.waitForEvent('download');await page.locator('#exportExcel').click();
      assert.equal((await downloaded).suggestedFilename(),'smart-table.xlsx');
      console.log('Offline file upload: two PDF pages as sheets, DOCX table, Excel download: PASS');
    }
    console.log('Offline shell reload, bilingual Tesseract without IndexedDB, ExcelJS, Mammoth, PDF API: PASS');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
