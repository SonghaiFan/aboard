import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {writeFileSync} from 'node:fs';
const child=spawn('/Users/songhaifan/.npm/_npx/af752b90495482d7/node_modules/.bin/rea',['mcp'],{env:{...process.env,HOPPER_LAUNCHER_PATH:'/Users/songhaifan/Applications/Hopper Disassembler.app/Contents/MacOS/hopper',REA_HOPPER_STARTUP_TIMEOUT_MS:'300000'},stdio:['pipe','pipe','inherit']});
let seq=0;const pending=new Map();
createInterface({input:child.stdout}).on('line',line=>{let data;try{data=JSON.parse(line)}catch{return}if(data.id&&pending.has(data.id)){pending.get(data.id)(data);pending.delete(data.id);}});
const send=(method,params)=>new Promise(resolve=>{const id=++seq;pending.set(id,resolve);child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
await send('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'spatial-evidence',version:'1'}});
child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
const catalog=await send('tools/list',{});writeFileSync('research/evidence/rea-tool-catalog.json',JSON.stringify(catalog,null,2));console.log('READY');
for await(const line of createInterface({input:process.stdin})){try{const request=JSON.parse(line);const result=await send('tools/call',{name:request.name,arguments:request.arguments||{}});writeFileSync(request.output,JSON.stringify(result,null,2));console.log(JSON.stringify({saved:request.output,error:result.error||result.result?.isError||false}));if(request.name==='close_binary'){child.stdin.end();await new Promise(r=>setTimeout(r,500));child.kill('SIGTERM');break;}}catch(e){console.log(String(e));}}
