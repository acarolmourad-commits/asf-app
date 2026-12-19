'use strict';

const assert=require('node:assert/strict');
const {test}=require('node:test');
const os=require('node:os');
const {setTimeout:sleep}=require('node:timers/promises');
const {fetchPinnedCommit,runGit,withPreparationBudget}=require('./support/pinned-layout-git.cjs');
const repo='asf-bemestar',dir='/fixture',pin='a'.repeat(40);
const remote='https://github.com/acarolmourad-commits/'+repo+'.git';
const shot=['fetch','--quiet','--depth=1','origin',pin];
const timeout=()=>Object.assign(new Error('deadline'),{code:'ASF_GIT_TIMEOUT'});
const status=(stderr)=>Object.assign(new Error('git failed'),{code:128,stderr});

function fixture({origin=remote,outcomes=[],result=pin,type='commit',signal}={}){
 const calls=[],delays=[],events=[];
 const git=async(d,args,options)=>{
  assert.equal(d,dir);assert.equal(options.signal,signal);calls.push(args);
  if(args[0]==='remote')return origin;
  if(args[0]==='rev-parse')return result;
  if(args[0]==='cat-file')return type;
  assert.deepEqual(args,shot);
  assert.equal(options.timeoutMs,30_000);
  const outcome=outcomes.shift();
  if(outcome)throw outcome;
 };
 return {calls,delays,events,run:()=>fetchPinnedCommit(dir,repo,pin,{
  git,signal,delay:async ms=>delays.push(ms),log:s=>events.push(s)
 })};
}

test('the process deadline terminates stalled Git, with no live child keeping the runner waiting',async()=>{
 if(process.platform==='win32')return;
 await assert.rejects(runGit(os.tmpdir(),['-c','alias.pause=!exec sleep 5','pause'],{timeoutMs:120}),{code:'ASF_GIT_TIMEOUT'});
});

test('timeout then success: identical origin and full SHA, short backoff, strict verification',async()=>{
 const f=fixture({outcomes:[timeout()]});await f.run();
 assert.deepEqual(f.calls,[
  ['remote','get-url','origin'],shot,shot,['rev-parse','--verify','FETCH_HEAD'],['cat-file','-t',pin]
 ]);
 assert.deepEqual(f.delays,[350]);
 assert.equal(f.events.length,1);
});

test('wrong FETCH_HEAD or non-commit is rejected without any retry',async()=>{
 for(const config of [{result:'b'.repeat(40)},{type:'tag'}]){
  const f=fixture(config);await assert.rejects(f.run(),/Unexpected FETCH_HEAD|Pinned object must be a commit/);
  assert.equal(f.calls.filter(c=>c[0]==='fetch').length,1);
  assert.deepEqual(f.delays,[]);
 }
});

test('ref or origin mismatch, auth and trust failures cannot be retried',async()=>{
 const f=fixture({origin:'https://github.com/other/'+repo+'.git'});
 await assert.rejects(f.run(),/Unexpected GitHub origin/);
 assert.deepEqual(f.calls,[['remote','get-url','origin']]);
 for(const message of ['fatal: authentication failed', 'fatal: not our ref', 'certificate verification failed', 'The requested URL returned error: 403; connection timed out', 'error: corrupt git object']){
  const h=fixture({outcomes:[status(message)]});
  await assert.rejects(h.run(),/not retryable/);
  assert.equal(h.calls.filter(c=>c[0]==='fetch').length,1);assert.deepEqual(h.delays,[]);
 }
});

test('explicit Git transport timeouts get at most three attempts then fail closed',async()=>{
 const f=fixture({outcomes:Array.from({length:3},()=>status('fatal: Connection timed out after 300015 milliseconds'))});
 await assert.rejects(f.run(),/3 attempt\(s\) \(transport\)/);
 assert.deepEqual(f.calls,[['remote','get-url','origin'],shot,shot,shot]);
 assert.deepEqual(f.delays,[350,900]);
});

test('global deadline aborts a child and does not retry through it',async()=>{
 await assert.rejects(withPreparationBudget(async({signal})=>{
  const calls=[];
  try{
   await fetchPinnedCommit(dir,repo,pin,{
    signal,log:()=>{},
    git:async(_d,args)=>{
      calls.push(args);
      if(args[0]==='remote')return remote;
      return sleep(60_000,undefined,{signal});
    }
   });
  }finally{assert.deepEqual(calls,[['remote','get-url','origin'],shot]);}
 },{budgetMs:40}),/total deadline/);
});

test('global deadline cancels the backoff before another fetch starts',async()=>{
 let started=0;
 await assert.rejects(withPreparationBudget(async({signal})=>{
  await fetchPinnedCommit(dir,repo,pin,{signal,log:()=>{},git:async(_d,args)=>{
   if(args[0]==='remote')return remote;
   started++;throw timeout();
  }});
 },{budgetMs:40}),/total deadline/);
 assert.equal(started,1);
});
