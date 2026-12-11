const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:320,height:680}});
    if(process.env.XLSX_SCRIPT) await page.route('**/xlsx.full.min.js',async route=>route.fulfill({path:process.env.XLSX_SCRIPT}));
    await page.goto(process.env.URL, {waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#rowsStat').textContent(),'0');
    assert.equal(await page.locator('#colsStat').textContent(),'0');
    assert.equal(await page.locator('#emptyStat').textContent(),'0');
    assert.equal(await page.locator('#exportExcel').isDisabled(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await page.locator('[data-mode=manual]').click();
    await page.locator('#manualText').fill('مرجع\tالوصف\tالكمية\n0012\tبند   محفوظ\t٢٫٥\n0009\t\t۰');
    await page.getByRole('button',{name:'تحويل النص إلى جدول'}).click();
    assert.equal(await page.locator('#rowsStat').textContent(),'2');
    assert.equal(await page.locator('#colsStat').textContent(),'3');
    assert.equal(await page.locator('#emptyStat').textContent(),'1');
    assert.equal(await page.locator('tbody tr').first().locator('td').nth(2).textContent(),'٢٫٥');
    await page.locator('tbody tr').first().locator('td').nth(2).fill('٣٫٥');
    await page.locator('h2').last().click();
    assert.equal(await page.locator('tbody tr').first().locator('td').nth(2).textContent(),'3.5');
    const event = page.waitForEvent('download');
    await page.locator('#exportExcel').click();
    const download = await event;
    await download.saveAs(process.env.OUTPUT || '/tmp/table-dec11-test.xlsx');
    console.log('320px empty state, mixed-script TSV, preserved source, edited digits and XLSX download OK');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
