import { spawn } from 'node:child_process';
const children = [spawn(process.execPath,['backend/server.mjs'],{stdio:'inherit'}),spawn(process.execPath,['node_modules/vite/bin/vite.js','frontend','--host','127.0.0.1','--port','5174','--strictPort'],{stdio:'inherit'})];
function stop() { for (const child of children) child.kill(); }
process.on('SIGINT',()=>{stop();process.exit();}); process.on('SIGTERM',()=>{stop();process.exit();});
for (const child of children) child.on('exit', code=>{stop();process.exit(code ?? 0);});
