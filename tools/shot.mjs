// Headless Chrome screenshot via CDP. usage: node tools/shot.mjs <url> <out.jpg> [waitMs] [w] [h]
import {spawn} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const CH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [url,out,wait='6000',W='1600',H='900']=process.argv.slice(2);
const port=9300+Math.floor(Math.random()*500),dir=fs.mkdtempSync(path.join(os.tmpdir(),'cdp'));
const ch=spawn(CH,['--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${dir}`,'--hide-scrollbars','--use-angle=metal','--enable-unsafe-swiftshader','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function j(u,o){for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${port}${u}`,o);return await r.json()}catch{await sleep(200)}}throw Error('no chrome')}
const t=await j('/json/new?about:blank',{method:'PUT'});
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend={};const logs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result);delete pend[m.id]}
 if(m.method==='Runtime.exceptionThrown')logs.push('EXC '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text));
 if(m.method==='Runtime.consoleAPICalled')logs.push(m.params.type+' '+m.params.args.map(a=>a.value??a.description).join(' '));};
const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:+W,height:+H,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url});await sleep(+wait);
if(process.env.EVAL){const e=await send('Runtime.evaluate',{expression:process.env.EVAL,returnByValue:true});console.log('EVAL',JSON.stringify(e.result&&e.result.value))}
const r=await send('Page.captureScreenshot',{format:'jpeg',quality:85});fs.writeFileSync(out,Buffer.from(r.data,'base64'));
console.log(out);for(const l of logs)console.log(l.slice(0,400));ws.close();ch.kill();process.exit(0);
