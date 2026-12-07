import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from "ws";
const port=4202;

test('real transport lifecycle', {timeout:55000}, async t=>{
 const child=spawn(process.execPath,['backend/server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(()=>child.kill());
 const base=`http://127.0.0.1:${port}`;
 let ready=false;
 for(let i=0;i<60;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{}await sleep(100);}
 assert.ok(ready,'server starts');

 const open=()=>new Promise((resolve,reject)=>{const ws=new WebSocket(`ws://127.0.0.1:${port}/live`);ws.once('open',()=>resolve(ws));ws.once('error',reject);});
 let ws=await open();t.after(()=>ws.close());
 const next=ws=>new Promise(resolve=>ws.once('message',data=>resolve(JSON.parse(data))));
 let incoming=next(ws);ws.send(JSON.stringify({type:'subscribe'}));const snapshot=await incoming;
 assert.equal(snapshot.type,'snapshot');assert.equal(snapshot.order.stage,0);
 let noise=0;ws.on('message',()=>noise++);await sleep(1200);assert.equal(noise,0,'no repeated idle messages');
 const closed=new Promise(resolve=>ws.once('close',code=>resolve(code)));ws.send(JSON.stringify({type:'disconnect'}));assert.equal(await closed,4000);
 ws=await open();incoming=next(ws);ws.send(JSON.stringify({type:'subscribe',id:snapshot.order.id}));const restored=await incoming;assert.equal(restored.order.id,snapshot.order.id);
 const seen=[];
 await new Promise(resolve=>{ws.on('message',data=>{const msg=JSON.parse(data);assert.equal(msg.type,'status');seen.push(msg.order.stage);if(msg.order.stage===4)resolve();});});
 assert.deepEqual(seen,[1,2,3,4]);
 ws.close();
});
