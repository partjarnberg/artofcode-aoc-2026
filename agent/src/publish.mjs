import {readFile,cp,access,readdir,lstat,rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {config,validDay} from './core.mjs';
import {execute,allowedFile} from './files.mjs';
import {stateClient} from './state-client.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const planPath=path.join(root,'.private/agent/publish-plan.json');
if(!await access(planPath).then(()=>true,()=>false)) {console.log('Nothing staged for publication.');process.exit(0);}
const plan=JSON.parse(await readFile(planPath,'utf8'));
if(!plan.length) {console.log('Nothing verified for publication.');process.exit(0);}
if(!process.env.GH_TOKEN || process.env.GITHUB_ACTIONS!=='true') throw new Error('Publication requires the GitHub workflow token.');
const gitEnv={...process.env,GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',
  GIT_CONFIG_VALUE_0:`AUTHORIZATION: basic ${Buffer.from(`x-access-token:${process.env.GH_TOKEN}`).toString('base64')}`};
async function git(args) {const r=await execute('git',args,{cwd:root,env:gitEnv,timeout:60000});if(r.code!==0) throw new Error(`Git ${args[0]} failed; no force push will be attempted.`);return r.stdout.trim();}
const initial=await git(['rev-parse','HEAD']);
if((await git(['status','--porcelain'])).trim()) throw new Error('Checkout must be clean before publication.');
await git(['fetch','origin',config.branch]);
if(await git(['rev-parse',`origin/${config.branch}`])!==initial) {
  const protectedPaths=['agent/','.github/','advent.json',...plan.map(item=>`days/${String(validDay(item.day)).padStart(2,'0')}/agent/`)];
  if(await git(['diff','--name-only',initial,`origin/${config.branch}`,'--',...protectedPaths])) throw new Error('Agent files changed during this run. Download the verified artifact; no existing work will be overwritten.');
  await git(['merge','--ff-only',`origin/${config.branch}`]);
}
for(const item of plan) {
  validDay(item.day);const relative=`days/${String(item.day).padStart(2,'0')}/agent`;
  const staged=path.join(root,'.private/agent/publish',relative);
  async function check(directory,prefix='') {
    for(const entry of await readdir(directory,{withFileTypes:true})) {
      const name=prefix?`${prefix}/${entry.name}`:entry.name;
      if(entry.isSymbolicLink()) throw new Error('Cannot publish symlinks.');
      if(entry.isDirectory()) await check(path.join(directory,entry.name),name);
      else if(!allowedFile(name)&&!['run.json','solution.json','Dockerfile'].includes(name)) throw new Error('Unexpected publish file.');
    }
  }
  await check(staged);
  // Refuse existing symlink parents in the destination, too.
  let parent=root;
  for(const component of relative.split('/')) {parent=path.join(parent,component);if((await lstat(parent).catch(()=>null))?.isSymbolicLink()) throw new Error('Unsafe destination.');}
  await cp(staged,path.join(root,relative),{recursive:true,dereference:false});
  if(item.complete) {
    const configPath=path.join(root,relative,'solution.json');
    if(await access(configPath).then(()=>true,()=>false)) {
      const previous=JSON.parse(await readFile(configPath,'utf8'));
      if(Object.keys(previous).some(key=>key!=='parts')) throw new Error('An existing custom solution.json needs review.');
      await rm(configPath);
    }
  }
  await git(['add','--',relative]);
}
if(await git(['diff','--cached','--name-only'])) {
  await git(['-c','user.name=ART of Code agent','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit','-m',`Add agent solutions for day ${plan.map(x=>x.day).join(', ')}`]);
  await git(['push','origin',`HEAD:${config.branch}`]);
}
const commit=await git(['rev-parse','HEAD']);
// GITHUB_TOKEN pushes do NOT trigger another push workflow. Dispatch explicitly.
const response=await fetch(`https://api.github.com/repos/${config.repository}/actions/workflows/advent.yml/dispatches`,{
  method:'POST',headers:{Authorization:`Bearer ${process.env.GH_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':config.userAgent,'X-GitHub-Api-Version':'2022-11-28'},
  body:JSON.stringify({ref:config.branch}),signal:AbortSignal.timeout(20000)});
if(response.status!==204) throw new Error('Code was pushed, but publication workflow dispatch failed. Rerun Publicera Advent-lösningar on main.');
const state=stateClient(process.env.AGENT_WORKER_URL);
for(const item of plan) if(item.complete) await state(item.day,'published',{commit});
console.log(`Pushed ${commit} and started Publicera Advent-lösningar.`);
