import {readFile,mkdir,writeFile,cp,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {config,availableDays,report,BUDGET,REQUEST_RESERVE} from './core.mjs';
import {stateClient} from './state-client.mjs';
import {Aoc} from './aoc.mjs';
import {startModelProxy} from './model-proxy.mjs';
import {execute,testSolution,solve,exportSolution} from './files.mjs';
import {runSolver} from './solver.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const mode=process.argv[2];
if(!['--plan','--live','--status'].includes(mode)) throw new Error('Usage: node agent/src/run.mjs --plan|--status|--live');
const days=availableDays();
if(mode==='--plan') {
  console.log(`Year ${config.year}; available days: ${days.join(', ')||'none'}; model ${config.model}; budget at most $5 per puzzle, shared by both parts and reruns.`);
  console.log('Plan only: no model calls, AoC requests, submissions or pushes.');
} else if(mode==='--status') {
  const state=stateClient(process.env.AGENT_WORKER_URL);
  for(const day of days) {
    const s=await state(day,'status');
    console.log(JSON.stringify({day,spentUsd:s.spent/1e6,reservedUsd:Object.values(s.reservations).reduce((sum,r)=>sum+r.amount,0)/1e6,
      acceptedParts:s.approved,publishedCommit:s.published,attempts:Object.fromEntries(Object.entries(s.attempts).map(([part,attempts])=>[part,attempts.length])),
      cooldownUntil:s.nextSubmissionAt?new Date(s.nextSubmissionAt).toISOString():null}));
  }
} else {
  await live();
}
async function live() {
  if(process.env.GITHUB_ACTIONS!=='true') throw new Error('Live runs are restricted to GitHub Actions.');
  for(const name of ['ANTHROPIC_API_KEY','AOC_SESSION','AGENT_WORKER_URL']) if(!process.env[name]) throw new Error(`Missing ${name}.`);
  const manifest=JSON.parse(await readFile(path.join(root,'advent.json'),'utf8'));
  if(manifest.year!==2026 || String(manifest.aoc_user_id)!=='1487429') throw new Error('Unexpected advent.json account or year.');
  const state=stateClient(process.env.AGENT_WORKER_URL);
  if(!days.length) {console.log('No puzzles released in the configured range.');return;}
  // Verify the cookie's account before reading input, spending money or submitting answers.
  await new Aoc({day:days[0],session:process.env.AOC_SESSION,state}).verifyAccount(manifest.aoc_user_id);
  const privateRoot=path.join(root,'.private/agent');await mkdir(privateRoot,{recursive:true});
  const planPath=path.join(privateRoot,'publish-plan.json');const plan=[];
  await writeFile(planPath,'[]\n');
  const pulled=await execute('docker',['pull',config.pythonImage],{timeout:180000});
  if(pulled.code!==0) throw new Error('Python Docker image is unavailable.');
  const readme=await readFile(path.join(root,'README.md'),'utf8');
  const instructions=await readFile(new URL('../instructions/solve.md',import.meta.url),'utf8');
  for(const day of days) {
    const initial=await state(day,'claim');
    if(initial.published) {await state(day,'release');console.log(`Day ${day}: already completed and published.`);continue;}
    const dd=String(day).padStart(2,'0'),workspace=path.join(privateRoot,`work-${dd}`),staged=path.join(privateRoot,'publish',`days/${dd}/agent`);
    const aoc=new Aoc({day,session:process.env.AOC_SESSION,state});let proxy,failure;
    try {
      if(initial.spent+Object.values(initial.reservations).reduce((sum,r)=>sum+r.amount,0)+REQUEST_RESERVE>BUDGET) throw new Error('budget_exhausted');
      await mkdir(workspace,{recursive:true});
      // Resume only your own previously published agent implementation, never manual solutions.
      for(const folder of ['src','tests','README.md']) {
        const source=path.join(root,`days/${dd}/agent`,folder);
        if(await access(source).then(()=>true,()=>false)) await cp(source,path.join(workspace,folder),{recursive:true,dereference:false});
      }
      await aoc.getPage();await aoc.input();
      proxy=await startModelProxy({day,state,apiKey:process.env.ANTHROPIC_API_KEY});
      console.log(`Day ${day}: autonomous solver started.`);
      await runSolver({workspace,home:path.join(privateRoot,`home-${dd}`),instructions,readme,aoc,proxy,state,day});
    } catch(error) {failure=error;}
    finally {
      try {await proxy?.close();} catch(error) {failure ||= error;}
      try {
        const status=await state(day,'status');
        if(status.approved.length && (await testSolution(workspace)).passed) {
          const page=await aoc.getPage(true),input=await aoc.input();
          for(const part of status.approved) if(await solve(workspace,part,input)!==page.answers[part-1]) throw new Error('accepted_solution_changed');
          await exportSolution({source:workspace,target:staged,parts:status.approved,metadata:report(status),privateTexts:[input,...page.puzzles,process.env.AOC_SESSION,process.env.ANTHROPIC_API_KEY]});
          plan.push({day,parts:status.approved,complete:status.approved.length===2});await writeFile(planPath,JSON.stringify(plan,null,2)+'\n');
          console.log(`Day ${day}: verified parts ${status.approved.join(', ')} staged for publication. Estimated tokens charged: $${(status.spent/1e6).toFixed(4)}.`);
        }
      } catch(error) {failure ||= error;}
      await state(day,'release');
    }
    if(failure || !(await state(day,'status')).approved.includes(2)) {
      const code=/^(?:budget_exhausted|submission_limit|submission_cooldown|answer_already_attempted|aoc_http_\d+|anthropic_http_\d+|agent_did_not_finish|accepted_solution_changed|private_material_in_output|secret_in_output|cost_exceeded_reservation|incomplete_model_response)$/.test(failure?.message||'')?failure.message:'run_incomplete';
      console.error(`Day ${day} stopped (${code}). No further puzzles will run in this job. Use the workflow's status mode before retrying.`);
      // Do not print raw SDK/API errors, puzzle text, answers or private input to public logs.
      process.exitCode=1;break;
    }
  }
}
