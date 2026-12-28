import {spawn} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const work = name=>resolve('../tmp/alpha-print',name);
const chrome = spawn(process.env.OVERDRIVE_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-pipe','--user-data-dir='+work('chrome'),'about:blank'],
  {windowsHide:true,stdio:['ignore','ignore','inherit','pipe','pipe']});
let id=0,buffer='',sessionId;
const pending=new Map();
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
  const parts=(buffer+chunk).split('\0');
  buffer=parts.pop();
  for(const part of parts){
    const msg=JSON.parse(part);
    if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}
  }
});
function send(method,params={}){
  return new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(Error(method+' timeout')),30000);
    pending.set(++id,msg=>{clearTimeout(timer);msg.error?fail(Error(msg.error.message)):ok(msg.result)});
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
async function evaluate(expression){
  const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result.value;
}
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Page.navigate',{url:pathToFileURL(work('index.html')).href});
  for(let i=0;i<100 && !await evaluate('!!window.AlphaPrint');i++)await new Promise(r=>setTimeout(r,100));
  if(process.argv.includes('--book-consoles')){
    await send('Emulation.setDeviceMetricsOverride',{width:2480,height:1748,deviceScaleFactor:1,mobile:false});
    for(const mode of ['color','print'])for(const kind of ['sections','damage','letter']){
      await evaluate(`AlphaPrint.bookConsole("${kind}","${mode}")`);
      const name=kind==='sections'?(mode==='color'?'console_sections_color':'console_sections')
        :(kind==='damage'?'damage-console-':'letter-to-a-lost-friend-')+mode;
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:94});
      writeFileSync(work(name+'.jpg'),Buffer.from(data,'base64'));
    }
  }else{
  await evaluate('AlphaPrint.init('+readFileSync(work('input.json'),'utf8')+')');
  const wide=process.argv.includes('--ships-wide');
  if(wide||process.argv.includes('--ships')){
    for(const mode of ['color','print']){
      const {width,height,notes}=await evaluate('AlphaPrint.shipReview("'+mode+'",'+wide+')');
      console.log(mode,notes.join('\n'));
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      const {data}=await send('Page.captureScreenshot',{format:'png'});
      writeFileSync(resolve('../output/alpha-08F/Ships-'+(wide?'3x2-':'')+mode+'.png'),Buffer.from(data,'base64'));
    }
  }else if(process.argv.includes('--profiles')){
    for(const name of ['Profile','Character']){
      const height=await evaluate(`AlphaPrint.profileReview(${name==='Character'})`);
      await send('Emulation.setDeviceMetricsOverride',{width:1480,height,deviceScaleFactor:1,mobile:false});
      const {data}=await send('Page.captureScreenshot',{format:'png'});
      writeFileSync(resolve('../output/alpha-08F/'+name+'-mosaic.png'),Buffer.from(data,'base64'));
    }
  }else{
  const notes=new Set();
  for(const pack of ['Overdrive','Alpha','Beta','Gamma','Missions'])for(const mode of ['color','print']){
    const report=await evaluate(`AlphaPrint.render("${pack}","${mode}")`);
    report.forEach(line=>notes.add(pack+' / '+line));
    const {data}=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,marginTop:0,marginBottom:0,marginLeft:0,marginRight:0});
    writeFileSync(work(pack+'-'+mode+'.pdf'),Buffer.from(data,'base64'));
  }
  writeFileSync(work('proof-notes.txt'),[...notes].join('\n'));
  }
  }
}finally{chrome.kill()}


