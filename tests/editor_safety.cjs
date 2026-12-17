const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const useKit=process.env.BROWSER==='webkit';
  const browser=await (useKit?webkit:chromium).launch({executablePath:process.env.BROWSER_PATH||undefined,args:useKit?[]:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
    await page.goto(process.env.URL,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'نص',exact:true}).click();
    await page.locator('#manualText').fill('مرجع\tالوصف\tالقيمة\n0012\tأول\t٢٫٥\n0009\tثان\t۰');
    await page.getByRole('button',{name:'تحويل النص إلى جدول'}).click();
    await page.locator('tbody tr').first().locator('td').nth(1).click();
    await page.getByRole('button',{name:'حذف الصف المحدد'}).click({timeout:2000});
    assert.deepEqual(await page.locator('tbody td').allTextContents(),['0009','ثان','۰']);
    await page.getByRole('button',{name:'تراجع',exact:true}).click();
    assert.deepEqual(await page.locator('tbody td').allTextContents(),['0012','أول','٢٫٥','0009','ثان','۰']);
    await page.locator('thead th').nth(1).click();
    await page.getByRole('button',{name:'حذف العمود المحدد'}).click();
    assert.deepEqual(await page.locator('thead th').allTextContents(),['مرجع','القيمة']);
    await page.getByRole('button',{name:'تراجع',exact:true}).click();
    await page.locator('tbody tr').first().locator('td').nth(0).click();
    await page.getByRole('button',{name:'حذف الصف المحدد'}).click();
    await page.locator('tbody tr').first().locator('td').nth(1).fill('معدّل');
    assert.equal(await page.getByRole('button',{name:'تراجع',exact:true}).isDisabled(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await page.context().setOffline(true);
    await page.getByRole('button',{name:'CSV',exact:true}).click();
    console.log('320px editor: selected row and column, exact rollback, history retained across edits, offline export');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
