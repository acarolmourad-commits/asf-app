'use strict';

const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {setTimeout: sleep} = require('node:timers/promises');

const FETCH_TIMEOUT_MS = 30_000;
const BATCH_TIMEOUT_MS = 360_000;
const BACKOFF_MS = [350,900];

function runGit(dir,args,{signal,timeoutMs=FETCH_TIMEOUT_MS}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(signal.reason);
  const grouped=process.platform!=='win32';
  const child=spawn('git',['-C',dir,...args],{
   detached:grouped,stdio:['ignore','pipe','pipe'],
   env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_NO_REPLACE_OBJECTS:'1'}
  });
  let stdout='',stderr='',done=false;
  const append=(body,chunk)=>(body+chunk.toString('utf8')).slice(-65536);
  child.stdout.on('data',chunk=>{stdout=append(stdout,chunk);});
  child.stderr.on('data',chunk=>{stderr=append(stderr,chunk);});
  function finish(error,value){
   if(done)return;
   done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   if(error)reject(error);else resolve(value);
  }
  function stop(error){
   if(child.pid){
    try{
     if(grouped)process.kill(-child.pid,'SIGKILL');else child.kill('SIGKILL');
    }catch(err){if(err.code!=='ESRCH')error=err;}
   }
   child.stdout.destroy();child.stderr.destroy();
   finish(error);
  }
  function abort(){stop(signal.reason);}
  const timer=setTimeout(()=>stop(Object.assign(new Error('Git command deadline exceeded'),{code:'ASF_GIT_TIMEOUT'})),timeoutMs);
  signal?.addEventListener('abort',abort,{once:true});
  child.on('error',error=>finish(error));
  child.on('close',(code,killedBy)=>{
   if(code===0)finish(null,stdout.trim());
   else finish(Object.assign(new Error('Git command failed'),{code,killedBy,stderr}));
  });
 });
}

function isTransient(error){
 if(error.code==='ASF_GIT_TIMEOUT')return true;
 if(typeof error.code!=='number'||error.killedBy)return false;
 const diagnostics=error.stderr||'';
 // A transport symptom must not mask an explicit refusal, trust or object error.
 if(/authentication|authorization|access denied|requested URL returned error: (?:401|403|404)|repository not found|couldn't find remote ref|not our ref|unadvertised object|certificate|permission denied|invalid object|corrupt|object mismatch/i.test(diagnostics))return false;
 return /connection timed out|operation timed out|failed to connect .* (?:timeout|timed out)|connection reset by peer|network is unreachable|temporary failure in name resolution|requested URL returned error: (?:502|503|504)(?:\D|$)/i.test(diagnostics);
}

async function fetchPinnedCommit(dir,repository,sha,{signal,git=runGit,delay=sleep,log=console.warn}={}){
 assert(/^asf-[a-z0-9-]+$/.test(repository),'Unexpected GitHub repository name');
 assert(/^[a-f0-9]{40}$/.test(sha),'Repository pins must be immutable full SHAs');
 const canonical='https://github.com/acarolmourad-commits/'+repository;
 const origin=await git(dir,['remote','get-url','origin'],{signal});
 assert(origin===canonical||origin===canonical+'.git','Unexpected GitHub origin for '+repository);
 for(let attempt=0;;attempt++){
  try {
   await git(dir,['fetch','--quiet','--depth=1','origin',sha],{signal,timeoutMs:FETCH_TIMEOUT_MS});
   break;
  } catch(error) {
   if(signal?.aborted)throw signal.reason;
   if(!isTransient(error)||attempt===BACKOFF_MS.length)throw new Error(
    repository+' '+sha+': pinned fetch failed after '+(attempt+1)+' attempt(s)'+(isTransient(error)?' (transport)':' (not retryable)'),{cause:error});
   log(repository+' '+sha+': transient transport failure; retry '+(attempt+2)+'/'+(BACKOFF_MS.length+1));
   await delay(BACKOFF_MS[attempt],undefined,{signal});
  }
 }
 // Assertions are deliberately outside the retry loop: wrong content is not transient.
 const fetched=await git(dir,['rev-parse','--verify','FETCH_HEAD'],{signal});
 assert.equal(fetched,sha,'Unexpected FETCH_HEAD for '+repository);
 assert.equal(await git(dir,['cat-file','-t',sha],{signal}),'commit','Pinned object must be a commit');
}

async function withPreparationBudget(operation,{budgetMs=BATCH_TIMEOUT_MS}={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(new Error('Pinned layout-source preparation exceeded the total deadline')),budgetMs);
 try{return await operation(controller);}
 catch(error){if(controller.signal.aborted)throw controller.signal.reason;throw error;}
 finally{clearTimeout(timer);}
}

module.exports={fetchPinnedCommit,runGit,withPreparationBudget};
