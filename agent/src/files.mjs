import {mkdir,readFile,writeFile,readdir,lstat,realpath,rm} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {config} from './core.mjs';

export function allowedFile(name) {
  return name==='README.md' || /^(src|tests)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.py$/.test(name);
}
export async function safePath(root,name) {
  if(!allowedFile(name)) throw new Error('Only README.md and Python files under src/ and tests/ are allowed.');
  let current=root;
  for(const segment of name.split('/')) {
    current=path.join(current,segment);
    const stat=await lstat(current).catch(error=>{if(error.code!=='ENOENT') throw error;return null;});
    if(stat?.isSymbolicLink()) throw new Error('Symlinks are not allowed.');
  }
  return current;
}
export async function listFiles(root,prefix='') {
  const result=[];
  for(const entry of await readdir(path.join(root,prefix),{withFileTypes:true}).catch(error=>{if(error.code!=='ENOENT') throw error;return [];})) {
    const name=prefix?`${prefix}/${entry.name}`:entry.name;
    if(entry.isSymbolicLink()) throw new Error('Symlinks are not allowed.');
    if(entry.isDirectory()) result.push(...await listFiles(root,name));
    else if(allowedFile(name)) result.push(name);
    else throw new Error(`Unexpected generated file: ${name}`);
  }
  return result.sort();
}
export async function readSource(root,name) {return readFile(await safePath(root,name),'utf8');}
export async function writeSource(root,name,content) {
  if(Buffer.byteLength(content)>100000 || content.includes('\0')) throw new Error('File must be UTF-8 text, at most 100 kB.');
  const file=await safePath(root,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,content);
}
export function execute(command,args,{cwd,input='',timeout=60000,maxOutput=32000,env=process.env}={}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{cwd,env,stdio:['pipe','pipe','pipe']});
    let stdout='',stderr='',truncated=false,timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;child.kill('SIGKILL');},timeout);
    const add=(target,chunk)=>{const text=target+chunk;if(text.length>maxOutput)truncated=true;return text.slice(0,maxOutput);};
    child.stdout.on('data',chunk=>{stdout=add(stdout,chunk);});child.stderr.on('data',chunk=>{stderr=add(stderr,chunk);});
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('close',code=>{clearTimeout(timer);resolve({code,stdout,stderr,timedOut,truncated});});
    child.stdin.on('error',()=>{});child.stdin.end(input);
  });
}
export async function python(root,args,input='') {
  const directory=await realpath(root),name=`aoc-agent-${crypto.randomUUID()}`;
  try {
    return await execute('docker',['run','--rm','--name',name,'--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
      '--memory','512m','--cpus','1','--pids-limit','64','--user','65532:65532','--tmpfs','/tmp:rw,noexec,nosuid,size=64m',
      '--mount',`type=bind,src=${directory},dst=/app,readonly`,'--workdir','/app','--env','PYTHONDONTWRITEBYTECODE=1','-i',config.pythonImage,'python',...args],{input,timeout:60000});
  } finally {await execute('docker',['rm','--force',name],{timeout:10000});}
}
export async function testSolution(root) {
  const files=await listFiles(root);
  if(!files.some(name=>/^tests\/test_.+\.py$/.test(name))) throw new Error('Write tests/test_solution.py first.');
  const result=await python(root,['-m','unittest','discover','-s','tests','-v']);
  const summary=result.stderr+result.stdout;
  const count=Number(summary.match(/Ran (\d+) tests?/)?.[1]||0);
  return {...result,passed:result.code===0&&!result.timedOut&&count>0&&!/skipped|expected failures/i.test(summary)};
}
export async function solve(root,part,input) {
  const result=await python(root,['src/main.py','--part',String(part)],input);
  const answer=result.stdout.trim();
  if(result.code!==0||result.timedOut||result.truncated||!answer||answer.length>100||/[\r\n]/.test(answer)) throw new Error('Solution must finish and print exactly one answer line.');
  return answer;
}
export function checkPrivacy(content,privateTexts) {
  if(/-----BEGIN .*PRIVATE KEY-----|\b(?:sk-ant-|ghp_|github_pat_)[A-Za-z0-9_-]{10,}/.test(content)) throw new Error('secret_in_output');
  // Refuse verbatim long fragments, even when the file is named like source or a test.
  for(const text of privateTexts.filter(Boolean)) {
    if(text.length>=12&&content.includes(text.trim())) throw new Error('private_material_in_output');
    for(let i=0;i+80<=text.length;i+=40) if(content.includes(text.slice(i,i+80))) throw new Error('private_material_in_output');
  }
}
export async function exportSolution({source,target,parts,metadata,privateTexts}) {
  const files=await listFiles(source);if(files.length>38) throw new Error('Too many files for the analysis contract.');
  if(!files.includes('src/main.py')||!files.includes('README.md')) throw new Error('Missing source or README.');
  let total=0;
  // Validate ALL files before copying any file into the publish tree.
  const contents=[];
  for(const name of files) {
    const text=await readSource(source,name);total+=Buffer.byteLength(text);checkPrivacy(text,privateTexts);
    if(Buffer.byteLength(text)>100000||total>1_000_000) throw new Error('Output exceeds analysis limits.');
    contents.push([name,text]);
  }
  for(const [name,text] of contents) {const file=path.join(target,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,text);}
  const json=value=>JSON.stringify(value,null,2)+'\n';
  await writeFile(path.join(target,'run.json'),json(metadata));
  // Explicit parts prevent a partially completed run from claiming support for part 2.
  if(parts.length<2) await writeFile(path.join(target,'solution.json'),json({parts}));
  else await rm(path.join(target,'solution.json'),{force:true});
  const day=path.basename(path.dirname(target));
  await writeFile(path.join(target,'Dockerfile'),`FROM ${config.pythonImage}\nENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1\nWORKDIR /app\nCOPY days/${day}/agent/src/ ./src/\nCOPY days/${day}/agent/tests/ ./tests/\nRUN python -m unittest discover -s tests -v\nUSER 65532:65532\nENTRYPOINT ["python", "src/main.py"]\n`);
}
