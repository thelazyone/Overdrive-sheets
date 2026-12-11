import {spawn} from 'node:child_process';
import {existsSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
const [url,cwd,...args]=process.argv.slice(2);
const log=join(cwd,'tool-launcher.log');
const ready=async()=>{try{return (await fetch(url,{signal:AbortSignal.timeout(1000)})).ok;}catch{return false;}};
try {
  if(!existsSync(cwd))throw new Error(`Missing tool folder: ${cwd}`);
  if(!await ready()){
    const server=spawn(process.execPath,args,{cwd,detached:true,windowsHide:true,stdio:'ignore'});
    let failure;server.once('error',error=>failure=error);server.unref();
    let started=false;
    for(let i=0;i<120;i++){
      if(failure)throw failure;
      if(await ready()){started=true;break;}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    if(!started)throw new Error(`Could not start ${url}`);
  }
  const browser=spawn('explorer.exe',[url],{windowsHide:true,detached:true,stdio:'ignore'});
  browser.once('error',error=>appendFileSync(log,String(error)+'\n'));browser.unref();
}catch(error){appendFileSync(log,new Date().toISOString()+' '+String(error)+'\n');process.exitCode=1;}
