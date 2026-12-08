import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4173');
  await page.locator('#demo').click();
  await page.waitForFunction(() => document.querySelector('#weight-value').textContent === '6.40');
  for (const [width,height] of [[390,844],[599,900],[600,900],[669,951],[951,669],[320,740],[390,844]]) {
    await page.setViewportSize({width,height});
    const weight = await page.locator('.weight-card').boundingBox();
    const control = await page.locator('.control-panel').boundingBox();
    const connection = await page.locator('.connection').boundingBox();
    if (width >= 600) {
      assert.ok(weight.x + weight.width < control.x, 'Weight and controls occupy separate columns');
      assert.ok(Math.abs(weight.y - control.y) < 1, 'Both columns start together');
      assert.ok(connection.x + connection.width < control.x, 'Connection stays below weight');
    } else {
      assert.ok(control.y >= weight.y + weight.height, 'Compact view keeps the original vertical order');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('#weight-value').textContent(), '6.40', 'Resizing preserves the reading');
    assert.equal(await page.locator('#forward').count(), 1, 'There is one live set of controls');
    await page.locator('#forward').focus();
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('#motion-label').textContent === 'AVANCE');
    await page.keyboard.up('Space');
    await page.waitForFunction(() => document.querySelector('#motor-state').textContent === 'DETENIDO');
    if (width === 390 || width === 669) await page.screenshot({path:`../Mochila-${width === 390 ? 'cerrado' : 'abierto'}.png`,fullPage:true});
  }
  assert.deepEqual(errors, []);
  console.log('Compacto y dos columnas: 320/390/599/600/669/951, lectura persistente, avance y parada OK.');
} finally { await browser.close(); }
