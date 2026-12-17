const {webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs/promises');
(async()=>{
 const browser=await webkit.launch({executablePath:process.env.BROWSER_PATH||undefined});
 try{
  for(const width of [320,390]){
   const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height:780},acceptDownloads:true});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   if(process.env.XLSX_PATH)await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:process.env.XLSX_PATH,contentType:'text/javascript'}));
   await page.route(/cdn\.jsdelivr\.net.*(tesseract|mammoth)/,route=>route.abort());
   await page.goto(process.env.URL,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!!window.ExcelJS);
   await page.getByRole('button',{name:'نص',exact:true}).click();
   await page.locator('#manualText').fill('مرجع\tالقيمة\tرمز\n0012\t1200.5\t٢٫٥\n۰\t0\t=1+2');
   await page.getByRole('button',{name:'تحويل النص إلى جدول'}).click();
   assert.match(await page.locator('#excelPreview').textContent(),/4 رقم · 0 تاريخ/);
   for(const mode of ['auto','text']){
    await page.selectOption('#excelMode',mode);
    if(mode==='text')assert.match(await page.locator('#excelPreview').textContent(),/كل الخلايا كنص/);
    const download=page.waitForEvent('download');await page.locator('#exportExcel').click();
    const dl=await download;assert.equal(dl.suggestedFilename(),'smart-table.xlsx');
    const path=await dl.path();
    const check=spawnSync('python',['-c',`import sys
from openpyxl import load_workbook
# File is a randomly named Playwright download. Open binary bytes, not path suffix.
with open(sys.argv[1], 'rb') as f:
 s=load_workbook(f).active
 assert (s['A2'].value,s['C3'].value)==('0012','=1+2')
 assert s['C3'].data_type=='s'
 if sys.argv[2]=='text':
  assert (s['C2'].value,s['A3'].value)==('٢٫٥','۰')
  assert (s['B2'].value,s['B3'].value,s['B2'].data_type)==('1200.5','0','s')
 else:
  assert (s['C2'].value,s['A3'].value)==(2.5,0)
  assert (s['B2'].value,s['B3'].value,s['B2'].data_type)==(1200.5,0,'n')
`,path,mode],{encoding:'utf8'});
    assert.equal(check.status,0,check.stderr);
    assert.ok((await fs.stat(path)).size>5000);
   }
   assert.deepEqual(await page.locator('tbody td').allTextContents(),['0012','1200.5','٢٫٥','۰','0','=1+2']);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.deepEqual(errors,[]);
   if(width===390&&process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
   console.log('PASS',width,'XLSX types, preservation, formula as literal text, source table unchanged');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
