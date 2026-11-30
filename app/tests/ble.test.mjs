import test from 'node:test';
import assert from 'node:assert/strict';
import {BLE, OPS, encodeCommand, decodeWeight, decodeStatus} from '../src/ble-protocol.mjs';
import {BleTransport} from '../src/ble-transport.mjs';
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function status() { const v = new DataView(new ArrayBuffer(20)); [1,0x4d,2,2,1].forEach((x,i) => v.setUint8(i,x)); return v; }
function sample(state = 4) {
 const v = new DataView(new ArrayBuffer(20)); v.setUint8(0,1);v.setUint8(1,state);v.setUint8(2,3);
 v.setUint32(4,7,true);v.setFloat32(8,1.25,true);v.setFloat32(12,1000,true);v.setUint32(16,40,true);return v;
}
class Client {
 constructor() { this.events=[];this.disconnects=[];this.callbacks=[];this.autoAck=true; }
 async initialize() {} async requestDevice() { return {deviceId:'test'}; }
 async connect(id, callback) { this.callbacks.push(callback); }
 async startNotifications(id,s,c,callback) { this.notify=callback; }
 async disconnect(id) { this.disconnects.push(id); }
 async read(id,s,c) { this.events.push(c===BLE.weight?'weight':'status');return c===BLE.weight?sample():status(); }
 async write(id,s,c,value) { this.events.push(value.getUint8(1));this.last=value;if(this.autoAck)this.ack(value); }
 ack(value=this.last, offset=0) {
  const v=new DataView(new ArrayBuffer(20));v.setUint8(0,1);v.setUint8(1,value.getUint8(1));v.setUint16(2,value.getUint16(2,true)+offset,true);
  v.setUint32(6,123,true);v.setUint32(10,8,true);this.notify(v);
 }
}
test('BLE command golden vector matches C++ decoder at minimum MTU',()=>{
 const p=encodeCommand(OPS.motor,0x1234,{ticket:0x78563412,seq:0x01020304,target:'left',direction:-1,massKg:1.5});
 assert.equal(Buffer.from(p.buffer).toString('hex'),'01023412123456780403020101ff0000c03f0000');
 assert.equal(p.byteLength,20);
});
test('BLE rejects incompatible status and never displays missing sensor as weight',()=>{
 assert.equal(decodeStatus(status()).ready,true);
 const bad=status();bad.setUint8(2,1);assert.throws(()=>decodeStatus(bad));
 assert.equal(decodeWeight(sample(0)).weightKg,null);
 assert.equal(decodeWeight(sample()).weightKg,1.25);
 const zero=sample();zero.setFloat32(8,0,true);assert.equal(decodeWeight(zero).weightKg,0);
 const badWeight=sample();badWeight.setFloat32(8,NaN,true);assert.equal(decodeWeight(badWeight).weightKg,null);
});
test('BLE handshake, lease, tare revision and calibrated weight use the same controller API',async()=>{
 const c=new Client(),t=new BleTransport(c);await t.connect();
 assert.equal((await t.request('/api/status')).protocol,2);
 assert.equal((await t.request('/api/acquire',{})).ticket,'123');
 assert.equal((await t.request('/api/weight/tare',{})).expectedTareRevision,8);
 assert.equal((await t.request('/api/weight/calibrate',{massKg:1.25})).weightKg,1.25);
});
test('BLE stop invalidates queued motion and jumps ahead of sensor reads',async()=>{
 const c=new Client(),t=new BleTransport(c);await t.connect();c.autoAck=false;
 const first=t.request('/api/motor',{ticket:123,seq:1,target:'both',direction:1});
 const weight=t.request('/api/weight');
 const cancelled=assert.rejects(t.request('/api/motor',{ticket:123,seq:2,target:'both',direction:1}),/cancelado/);
 const stop=t.request('/api/stop',{});c.autoAck=true;c.ack();
 await Promise.all([first,weight,cancelled,stop]);assert.deepEqual(c.events,[OPS.motor,OPS.stop,'weight']);
});
test('BLE ignores unrelated ACKs and disconnects on missing ACK instead of replaying',async()=>{
 const c=new Client(),t=new BleTransport(c,()=>{},25);await t.connect();c.autoAck=false;
 const rejected=assert.rejects(t.request('/api/motor',{ticket:123,seq:1,target:'both',direction:1}),/confirmó/);
 c.ack(c.last,1);await rejected;assert.equal(t.deviceId,null);assert.equal(c.disconnects.length,1);
 await assert.rejects(t.request('/api/motor',{ticket:123,seq:2,target:'both',direction:1}),/Conecta/);
 assert.deepEqual(c.events,[OPS.motor]);
});
test('BLE disconnect invalidates queued requests; a previous connection callback cannot kill a new one',async()=>{
 const c=new Client(),t=new BleTransport(c);await t.connect();const old=c.callbacks[0];
 await t.disconnect();await t.connect();old();assert.equal(t.deviceId,'test');
 c.autoAck=false;const rejected=assert.rejects(t.request('/api/motor',{ticket:123,seq:1,target:'both',direction:1}),/perdió/);
 c.callbacks[1]();await rejected;await tick();assert.equal(t.deviceId,null);
});
