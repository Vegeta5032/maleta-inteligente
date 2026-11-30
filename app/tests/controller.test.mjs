import test from 'node:test';
import assert from 'node:assert/strict';
import {MotorController} from '../src/controller.mjs';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function fixture(interval = 8) {
  const calls=[];
  const c = new MotorController(async (path,data) => {
    calls.push({path,data});
    if (path === '/api/status') return {device:'MandoESP32',protocol:2,ready:true,motors:2,pwm:false};
    if (path === '/api/acquire') return {ticket:'abc'};
    return {ok:true};
  }, () => {}, interval);
  return {c,calls};
}
test('disabled before connect; hold renews; release prevents further motion', async () => {
  const {c,calls}=fixture();
  await c.hold(1); assert.equal(calls.length,0);
  await c.connect(); await c.hold(1); await sleep(25);
  assert.ok(calls.filter(x=>x.path==='/api/motor').length>=2);
  assert.ok(calls.some(x=>x.path==='/api/motor'&&x.data.target==='both'));
  assert.equal(c.setTarget('right'),false);
  await c.stop(); const count=calls.length; await sleep(25);
  assert.equal(calls.length,count); assert.equal(c.direction,0);
  const motion=calls.filter(x=>x.path==='/api/motor');
  assert.deepEqual(motion.map(x=>x.data.seq),motion.map((_,i)=>i+1));
});
test('release while acquiring never sends a movement', async () => {
  let resolveLease; const calls=[];
  const c=new MotorController(async path=>{
    calls.push(path);
    if(path==='/api/acquire') return new Promise(r=>resolveLease=r);
    return {ok:true};
  });
  c.connected=true;
  const hold=c.hold(1); await c.stop(); resolveLease({ticket:'late'}); await hold;
  assert.ok(!calls.includes('/api/motor')); assert.equal(c.direction,0);
});
test('in-flight heartbeat response cannot schedule another after release', async () => {
  let finish; const calls=[];
  const c=new MotorController(async path=>{
    calls.push(path);
    if(path==='/api/acquire') return {ticket:'a'};
    if(path==='/api/motor') return new Promise(r=>finish=r);
    return {ok:true};
  },()=>{},5);
  c.connected=true;
  const hold=c.hold(-1); await sleep(0); await c.stop(); finish({ok:true}); await hold; await sleep(20);
  assert.equal(calls.filter(p=>p==='/api/motor').length,1);
});
test('network failure clears output and requires an explicit reconnect', async()=>{
  const c=new MotorController(async path=>{
    if(path==='/api/acquire') return {ticket:'a'};
    if(path==='/api/motor') throw Error('offline');
    return {ok:true};
  });
  c.connected=true; await c.hold(1);
  assert.equal(c.connected,false); assert.equal(c.direction,0); assert.equal(c.timer,null);
});
test('rejects unrelated and old firmware',async()=>{
  const c=new MotorController(async()=>({device:'other',protocol:2,ready:true,motors:2,pwm:false}));
  await c.connect(); assert.equal(c.connected,false);
  const old=new MotorController(async()=>({device:'MandoESP32',protocol:1,ready:true}));
  await old.connect(); assert.equal(old.connected,false);
});
test('selects an individual motor and sends no pretend PWM',async()=>{
  const {c,calls}=fixture(); await c.connect();
  assert.equal(c.setTarget('wrong'),false);
  assert.equal(c.setTarget('right'),true);
  await c.hold(-1); assert.equal(c.setTarget('left'),false);
  await c.stop();
  const move=calls.find(x=>x.path==='/api/motor');
  assert.equal(move.data.target,'right'); assert.equal(move.data.direction,-1);
  assert.equal('speed' in move.data,false);
  assert.equal(c.setTarget('left'),true);
  await c.hold(1); await c.stop();
  assert.ok(calls.some(x=>x.data?.target==='left'));
});
