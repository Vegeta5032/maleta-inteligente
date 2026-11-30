import test from 'node:test';
import assert from 'node:assert/strict';
import {WeightMonitor, weightView} from '../src/weight.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('only calibrated finite ready samples become numbers; genuine zero remains valid',()=>{
 assert.equal(weightView({status:'ready',calibrated:true,weightKg:0}).value,'0.00');
 assert.equal(weightView({status:'ready',calibrated:true,weightKg:6.4}).value,'6.40');
 for(const state of ['disconnected','uncalibrated','stale','taring','unsupported']) assert.equal(weightView({status:state,calibrated:true,weightKg:0}).value,'—');
 for(const weightKg of [null,undefined,NaN,Infinity,'0']) assert.equal(weightView({status:'ready',calibrated:true,weightKg}).value,'—');
 assert.equal(weightView({status:'ready',calibrated:false,weightKg:0}).value,'—');
});
test('sensor polls do not overlap and stop invalidates a pending response',async()=>{
 let resolve,calls=0;const values=[];
 const monitor=new WeightMonitor(async()=>{calls++;return new Promise(r=>resolve=r)},v=>values.push(v),5);
 monitor.start();monitor.refresh();monitor.refresh(); await sleep(15); assert.equal(calls,1);
 monitor.stop(); resolve({status:'ready',calibrated:true,weightKg:7});await sleep(10);
 assert.equal(values.length,0);assert.equal(calls,1);
});
test('restarting during an old request does not leak old readings or overlap requests',async()=>{
 let resolve,calls=0;const values=[];
 const monitor=new WeightMonitor(async()=>{calls++;if(calls===1)return new Promise(r=>resolve=r);return {status:'ready',calibrated:true,weightKg:2}},v=>values.push(v),1000);
 monitor.start();monitor.stop();monitor.start();assert.equal(calls,1);
 resolve({status:'ready',calibrated:true,weightKg:99});await sleep(20);monitor.stop();
 assert.equal(calls,2);assert.equal(values.length,1);assert.equal(values[0].weightKg,2);
});
test('weight transport errors map to stale and old firmware to unsupported',async()=>{
 for(const [status,expected] of [[503,'stale'],[404,'unsupported']]) {
  const error=Error('sensor unavailable');error.status=status;const values=[];
  const monitor=new WeightMonitor(async()=>{throw error},v=>values.push(v),1000);
  monitor.start();await sleep(5);monitor.stop();
  assert.equal(values[0].status,expected);assert.equal(values[0].weightKg,null);
 }
});
