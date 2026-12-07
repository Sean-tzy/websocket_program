import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createStore } from './order.mjs';
const root=path.resolve(fileURLToPath(new URL('../frontend/dist/',import.meta.url)));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
function json(res,code,data){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function staticFile(req,res){
 try {const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)&&file!==path.join(root,'index.html'))return json(res,403,{error:'Forbidden'});const body=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(body);}catch{json(res,404,{error:'Not found. For production, run npm run build first.'});}
}

import {WebSocketServer,WebSocket} from 'ws';
const peers=new Set();
const store=createStore(order=>{for(const ws of peers)if(ws.orderId===order.id&&ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'status',order}));});
const server=http.createServer((req,res)=>{if(req.url==='/health')return json(res,200,{ok:true,transport:'websocket'});staticFile(req,res);});
const wss=new WebSocketServer({server,path:'/live',maxPayload:4096});
wss.on('connection',ws=>{
 peers.add(ws);
 ws.on('message',raw=>{try{const msg=JSON.parse(raw);if(msg.type==='subscribe'){const order=store.get(msg.id)||store.create();ws.orderId=order.id;ws.send(JSON.stringify({type:'snapshot',order}));}else if(msg.type==='restart'){const order=store.create();ws.orderId=order.id;ws.send(JSON.stringify({type:'snapshot',order}));}else if(msg.type==='disconnect'){ws.close(4000,'Demo disconnect requested');}}catch{ws.close(1008,'Invalid message');}});
 ws.on('error',()=>{});ws.on('close',()=>peers.delete(ws));
});
server.listen(Number(process.env.PORT)||4102,'127.0.0.1',()=>console.log('WebSocket backend: http://127.0.0.1:4102'));

