import { randomUUID } from 'node:crypto';
export const stages = ['Order Placed','Preparing','Out for Delivery','Arriving Soon','Delivered'];
export function createStore(onChange = () => {}, stageMs = 10000) {
 const orders = new Map();
 function create() {
  const now = Date.now();
  const order = {id:randomUUID(),stage:0,status:stages[0],version:0,createdAt:now,updatedAt:now,etaAt:now+stageMs*4};
  orders.set(order.id,order); return {...order};
 }
 const timer=setInterval(()=>{
  const now=Date.now();
  for(const [id,o] of orders) {
   if(now-o.createdAt>3600000) {orders.delete(id);continue;}
   const next=Math.min(4,Math.floor((now-o.createdAt)/stageMs));
   if(next!==o.stage) {o.stage=next;o.status=stages[next];o.version++;o.updatedAt=now;onChange({...o});}
  }
 },Math.min(100,stageMs));
 timer.unref();
 return {create,get:id=>orders.has(id)?{...orders.get(id)}:null,close:()=>clearInterval(timer)};
}
