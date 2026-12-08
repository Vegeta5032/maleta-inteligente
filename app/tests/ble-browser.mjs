// Browser-only simulation of Capacitor's iOS native bridge, not a radio test.
import {chromium, devices} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try {
 const context=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
 await context.addInitScript(()=>{
  const callbacks=new Map();window.bleCalls=[];window.bleSensorReady=true;window.testKg=2.75;
  const hex=v=>Array.from(new Uint8Array(v.buffer)).map(n=>n.toString(16).padStart(2,'0')).join('');
  window.CapacitorCustomPlatform={name:'ios'};
  window.emitNative=(plugin,event,data)=>callbacks.get(plugin+':'+event)?.(data);
  const promiseMethods=['initialize','requestDevice','connect','disconnect','startNotifications','read','write','removeListener'];
  window.Capacitor={
   PluginHeaders:[{name:'BluetoothLe',methods:[...promiseMethods.map(name=>({name,rtype:'promise'})),{name:'addListener',rtype:'callback'}]},
    {name:'PesoBridge',methods:['saveWeight','authorizeAlerts','notifyDrop'].map(name=>({name,rtype:'promise'}))},
    {name:'App',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'}]}],
   nativeCallback(plugin,method,args,callback){callbacks.set(plugin+':'+args.eventName,callback);return args.eventName;},
   async nativePromise(plugin,method,args){
    window.bleCalls.push({method,args});
    if(method==='authorizeAlerts')return {allowed:true};
    if(method==='requestDevice')return {deviceId:'mochila-test',name:'Mochila'};
    if(method==='read'){
     const v=new DataView(new ArrayBuffer(20));v.setUint8(0,1);
     if(args.characteristic.startsWith('14d20003'))[0x4d,2,2,1].forEach((n,i)=>v.setUint8(i+1,n));
     else {v.setUint8(1,window.bleSensorReady?4:0);v.setUint8(2,3);v.setFloat32(8,window.testKg,true);v.setUint32(4,4,true);}
     return {value:hex(v)};
    }
    if(method==='write'){
     const bytes=Uint8Array.from(args.value.match(/../g).map(x=>parseInt(x,16))),input=new DataView(bytes.buffer),reply=new DataView(new ArrayBuffer(20));
     reply.setUint8(0,1);reply.setUint8(1,input.getUint8(1));reply.setUint16(2,input.getUint16(2,true),true);reply.setUint32(6,123,true);
     window.emitNative('BluetoothLe','notification|mochila-test|14d20000-7b6d-4f20-9b52-2e678e491f10|14d20002-7b6d-4f20-9b52-2e678e491f10',{value:hex(reply)});
    }
    return {};
   }
  };
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.PREVIEW_URL||'http://127.0.0.1:4173');
 assert.match(await page.locator('#network-help').textContent(),/Bluetooth/);
 assert.equal(await page.locator('#connection-settings').isVisible(),false);
 await page.locator('#connect').click();await page.waitForFunction(()=>document.querySelector('#connection-label').textContent==='Conectada');
 await page.waitForFunction(()=>document.querySelector('#weight-value').textContent==='2.75');
 await page.waitForFunction(()=>bleCalls.some(c=>c.method==='saveWeight' && c.args.kg===2.75));
 await page.locator('#weight-reference').click();
 await page.waitForFunction(()=>document.querySelector('#weight-reminder-status').textContent.includes('Referencia: 2.75'));
 await page.evaluate(()=>{window.testKg=2.72;});
 await page.waitForFunction(()=>bleCalls.some(c=>c.method==='saveWeight' && Math.abs(c.args.kg - 2.72) < 0.001));
 assert.equal(await page.evaluate(()=>bleCalls.filter(c=>c.method==='notifyDrop').length),0);
 await page.evaluate(()=>{window.testKg=2.71;});
 await page.waitForFunction(()=>bleCalls.some(c=>c.method==='notifyDrop' && c.args.grams===40));
 await page.waitForFunction(()=>document.querySelector('#weight-reference').textContent.startsWith('Guardar referencia'));
 assert.equal(await page.evaluate(()=>bleCalls.filter(c=>c.method==='notifyDrop').length),1);
 assert.match(await page.locator('#weight-drop').innerText(), /40 g menos/);
 assert.equal(await page.locator('#weight-drop').isVisible(), true);
 await page.locator('#weight-drop-dismiss').click();
 assert.equal(await page.locator('#weight-drop').isVisible(), false);
 await page.locator('#forward').scrollIntoViewIfNeeded();
 const box=await page.locator('#forward').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
 await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='EN MOVIMIENTO',null,{timeout:3000}).catch(async error=>{ console.log(await page.evaluate(()=>({message:document.querySelector('#message').textContent,calls:bleCalls.slice(-12)})));throw error;});
 await page.waitForTimeout(650);await page.mouse.up();
 await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='DETENIDO');
 const ops=await page.evaluate(()=>bleCalls.filter(c=>c.method==='write').map(c=>parseInt(c.args.value.slice(2,4),16)));
 assert.ok(ops.filter(x=>x===2).length>=3);assert.equal(ops.at(-1),3);
 await page.evaluate(()=>{window.bleSensorReady=false;});
 await page.waitForFunction(()=>document.querySelector('#weight-status').textContent==='Sensor sin conexión');
 assert.equal(await page.locator('#weight-value').textContent(),'—');assert.equal(await page.locator('#forward').isDisabled(),false);
 await page.locator('#forward').focus();await page.keyboard.down('Space');
 await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='EN MOVIMIENTO');
 await page.evaluate(()=>window.emitNative('App','appStateChange',{isActive:false}));
 await page.waitForFunction(()=>document.querySelector('#motor-state').textContent==='DETENIDO');
 await page.keyboard.up('Space');
 await page.evaluate(()=>window.emitNative('BluetoothLe','disconnected|mochila-test',{}));
 await page.waitForFunction(()=>document.querySelector('#forward').disabled && !document.querySelector('#connect').disabled);
 assert.equal(await page.locator('#weight-value').textContent(),'—');assert.deepEqual(errors,[]);
 console.log('Simulated iOS bridge: BLE selection, native codec/ACKs, hold/release, sensor absent, background stop and disconnect OK. No physical BLE tested.');
} finally {await browser.close();}
