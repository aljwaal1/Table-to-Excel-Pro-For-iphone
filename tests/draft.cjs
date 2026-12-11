const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const context = await browser.newContext({viewport:{width:320,height:680}});
    const page = await context.newPage();
    page.setDefaultTimeout(2500);
    await page.route(/cdn\.jsdelivr\.net/, route => route.abort());
    await page.goto(process.env.URL);
    await page.locator('[data-mode=manual]').click();
    await page.locator('#manualText').fill('مرجع\tالوصف\n0012\tسجل');
    await page.getByRole('button',{name:'تحويل النص إلى جدول'}).click();
    await page.locator('#retainDraft').check();
    await page.locator('tbody td').nth(1).fill('تم التعديل');
    await page.reload();
    assert.equal(await page.locator('tbody td').nth(1).textContent(),'تم التعديل');
    assert.equal(await page.locator('tbody td').first().textContent(),'0012');
    assert.equal(await page.locator('#retainDraft').isChecked(),true);
    await page.locator('[data-mode=manual]').click();
    await page.locator('#manualText').fill('أ\tب\n3\t4');
    page.once('dialog', d=>d.dismiss());
    await page.getByRole('button',{name:'تحويل النص إلى جدول'}).click();
    assert.equal(await page.locator('tbody td').nth(1).textContent(),'تم التعديل');
    const other=await page.context().newPage();
    await other.goto(process.env.URL);
    await other.evaluate(()=>localStorage.setItem('smart-table-local-draft-v1',JSON.stringify({version:1,rows:[['من نافذة أخرى']]})));
    await page.waitForFunction(()=>!document.querySelector('#retainDraft').checked);
    assert.match(await page.locator('#draftStatus').textContent(),/نافذة أخرى/);
    assert.equal(await page.locator('tbody td').nth(1).textContent(),'تم التعديل');
    await other.close();
    await page.locator('#retainDraft').check();
    await page.locator('#retainDraft').uncheck();
    await page.reload();
    assert.equal(await page.locator('tbody td').count(),0);
    console.log('Opt-in draft survives reload; canceled replacement keeps cells; opt-out removes draft.');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
