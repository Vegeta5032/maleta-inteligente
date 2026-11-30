import {chromium, devices} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try {
 const context=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.PREVIEW_URL||'http://127.0.0.1:4173');
 assert.equal(await page.title(),'Mochila');
 assert.equal(await page.locator('#forward').isDisabled(),true);
 assert.equal(await page.locator('#weight-value').textContent(),'—');
 assert.equal(await page.locator('#calibrate-open').isDisabled(),true);
 assert.equal(await page.getByText('DOS MOTORES. EN TUS MANOS.').count(),0);
 await page.locator('#demo').click();
 await page.waitForFunction(()=>document.querySelector('#connection-label').textContent==='Demo conectada');
 await page.waitForFunction(()=>document.querySelector('#weight-value').textContent==='6.40');
 assert.match(await page.locator('#weight-status').textContent(),/simulado/);
 await page.screenshot({path:'../Vista-previa.png',fullPage:true});
 const box=await page.locator('#forward').boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
 await page.waitForFunction(()=>document.querySelector('#motion-label').textContent==='AVANCE');
 assert.equal(await page.locator('[data-target=right]').isDisabled(),true);
 assert.equal(await page.locator('#calibrate-open').isDisabled(),true);
 assert.match(await page.locator('#weight-status').textContent(),/lectura estable/);
 await page.mouse.up();await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='DETENIDO');
 await page.locator('#reverse').focus();await page.keyboard.down('Space');
 await page.waitForFunction(()=>document.querySelector('#motion-label').textContent==='REVERSA');
 await page.keyboard.up('Space');await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='DETENIDO');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('#demo').click();
 const calls=[];let sensorMode='ready',revision=0,tareUntil=0,weightKg=3.25;
 await page.route('http://192.168.4.1/api/**',async route=>{
  const url=new URL(route.request().url()),data=route.request().postData();calls.push({path:url.pathname,data});
  let status=200,body={ok:true};
  const sample=()=>{if(tareUntil&&Date.now()>=tareUntil){tareUntil=0;revision++;weightKg=0;}return {status:tareUntil?'taring':sensorMode,calibrated:sensorMode==='ready',weightKg:!tareUntil&&sensorMode==='ready'?weightKg:null,tareRevision:revision,tareReady:revision>0};};
  if(url.pathname==='/api/status')body={device:'MandoESP32',protocol:2,ready:true,motors:2,pwm:false};
  if(url.pathname==='/api/acquire')body={ticket:'test'};
  if(url.pathname==='/api/weight'){
   if(sensorMode==='missing'){status=404;body={error:'Ruta no disponible'};}
   else if(sensorMode==='error'){status=503;body={error:'Sin sensor'};}
   else body=sample();
  }
  if(url.pathname==='/api/weight/tare'){status=202;tareUntil=Date.now()+100;body={status:'taring',expectedTareRevision:revision+1};}
  if(url.pathname==='/api/weight/calibrate'){weightKg=Number(new URLSearchParams(data).get('massKg'));body=sample();}
  await route.fulfill({status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)});
 });
 await page.locator('#connect').click();await page.waitForFunction(()=>document.querySelector('#connection-label').textContent==='Conectada');
 await page.waitForFunction(()=>document.querySelector('#weight-value').textContent==='3.25');
 await page.locator('#calibrate-open').click();assert.equal(await page.locator('#calibration-save').isDisabled(),true);
 await page.locator('#tare').click();await page.locator('#calibration-close').click();
 assert.equal(await page.locator('#forward').isDisabled(),true);
 await page.waitForFunction(()=>document.querySelector('#calibration-message').textContent.startsWith('Cero ajustado'));
 assert.equal(await page.locator('#forward').isDisabled(),false);
 await page.locator('#calibrate-open').click();await page.locator('#tare').click();
 await page.waitForFunction(()=>document.querySelector('#calibration-message').textContent.startsWith('Cero ajustado'));
 await page.locator('#calibration-mass').fill('0.5');await page.locator('#calibration-save').click();
 await page.waitForFunction(()=>document.querySelector('#calibration-message').textContent.startsWith('Calibración guardada'));
 assert.equal(await page.locator('#weight-value').textContent(),'0.50');await page.locator('#calibration-close').click();
 sensorMode='disconnected';await page.waitForFunction(()=>document.querySelector('#weight-status').textContent==='Sensor sin conexión');
 assert.equal(await page.locator('#weight-value').textContent(),'—');await page.screenshot({path:'../Vista-peso-sin-sensor.png',fullPage:true});
 sensorMode='uncalibrated';await page.waitForFunction(()=>document.querySelector('#weight-status').textContent.includes('Calibra la báscula'));
 assert.equal(await page.locator('#weight-value').textContent(),'—');
 sensorMode='missing';await page.waitForFunction(()=>document.querySelector('#weight-status').textContent.includes('Actualiza el programa'));
 assert.equal(await page.locator('#forward').isDisabled(),false);
 sensorMode='error';const before=calls.filter(c=>c.path==='/api/motor').length;
 await page.locator('#forward').focus();await page.keyboard.down('Space');await page.waitForFunction(()=>document.querySelector('#message').textContent==='Ambos motores en avance');
 await page.waitForTimeout(1300);assert.ok(calls.filter(c=>c.path==='/api/motor').length-before>=4);
 assert.equal(await page.locator('#connection-label').textContent(),'Conectada');
 await page.keyboard.up('Space');await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='DETENIDO');
 await page.locator('[data-target=right]').click();await page.locator('#forward').focus();await page.keyboard.down('Space');
 await page.waitForFunction(()=>document.querySelector('#message').textContent==='Motor derecho en avance');await page.keyboard.up('Space');await page.waitForTimeout(50);
 assert.ok(calls.some(c=>c.path==='/api/motor'&&new URLSearchParams(c.data).get('target')==='both'));
 assert.ok(calls.some(c=>c.path==='/api/motor'&&new URLSearchParams(c.data).get('target')==='right'));
 assert.ok(calls.some(c=>c.path==='/api/stop'));assert.equal(await page.locator('#speed').count(),0);
 await page.setViewportSize({width:320,height:740});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('#demo').click();await page.waitForFunction(()=>document.querySelector('#weight-value').textContent==='6.40');
 await page.screenshot({path:'../Vista-previa-320.png',fullPage:true});
 await page.evaluate(()=>{const d=document.querySelector('#calibration-dialog');d.showModal=undefined;d.close=undefined;});
 await page.locator('#calibrate-open').click();
 assert.equal(await page.locator('#calibration-dialog').getAttribute('open'),'');
 assert.equal(await page.locator('#forward').isDisabled(),true);
 await page.locator('#calibration-close').click();
 assert.equal(await page.locator('#calibration-dialog').getAttribute('open'),null);
 assert.equal(await page.locator('#forward').isDisabled(),false);
 assert.deepEqual(errors,[]);
 console.log('UI390/320: peso/demo/sin sensor/sin calibrar/404, tara202, calibración y fallo de peso durante movimiento OK.');
} finally {await browser.close();}
