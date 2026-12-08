import {createRemoteJWKSet,jwtVerify} from 'jose';
import {repairRejectedRun} from './repair-rejected-run.mjs';
import {config,validDay,isCronDate,availableDays,transition} from './core.mjs';
const keys=createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));
export function checkClaims(claims) {
  if (claims.repository!==config.repository || claims.repository_id!==config.repositoryId ||
      claims.ref!==`refs/heads/${config.branch}` || claims.event_name!=='workflow_dispatch' ||
      claims.workflow_ref!==`${config.repository}/.github/workflows/agent.yml@refs/heads/${config.branch}` ||
      !/^[1-9]\d*$/.test(claims.run_id||'')) throw new Error('wrong_workflow');
  return claims.run_id;
}
export async function identity(request) {
  const token=request.headers.get('authorization')?.replace(/^Bearer /,'');
  if (!token || token.length>16000) throw new Error('identity_required');
  const {payload}=await jwtVerify(token,keys,{issuer:'https://token.actions.githubusercontent.com',audience:new URL(request.url).origin,algorithms:['RS256'],maxTokenAge:'10 minutes'});
  return checkClaims(payload);
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if (url.pathname==='/health' && request.method==='GET') return Response.json({status:'ok',enabled:env.ENABLED==='true',year:2026,days:[7,12]});
    if (url.pathname!=='/state' || request.method!=='POST') return new Response('Not found',{status:404});
    try {
      const run=await identity(request);
      const text=await request.text(); if(text.length>8000) throw new Error('body_too_large');
      const operation=JSON.parse(text); validDay(operation.day);
      if (!availableDays().includes(operation.day)) throw new Error('day_not_released');
      const object=env.STATE.get(env.STATE.idFromName('2026'));
      return object.fetch(new Request('https://state/operation',{method:'POST',body:JSON.stringify({operation,run})}));
    } catch { return Response.json({error:'invalid_request_or_identity'},{status:403}); }
  },
  async scheduled(controller,env) {
    const now=new Date(controller.scheduledTime);
    if (env.ENABLED!=='true' || !isCronDate(now)) return;
    if (!env.GITHUB_DISPATCH_TOKEN) throw new Error('missing_dispatch_token');
    const object=env.STATE.get(env.STATE.idFromName('2026'));
    const response=await object.fetch(new Request('https://state/dispatch',{method:'POST',body:JSON.stringify({date:now.toISOString().slice(0,10)})}));
    if (!response.ok) throw new Error('dispatch_failed');
  }
};
export class AgentState {
  constructor(ctx,env) {this.ctx=ctx;this.env=env;}
  async fetch(request) {
    const body=await request.json();
    if (new URL(request.url).pathname==='/dispatch') {
      const key=`dispatch:${body.date}`;
      const claimed=await this.ctx.storage.transaction(async tx=>{
        if(await tx.get(key)) return false;
        await tx.put(key,'started'); return true;
      });
      if(!claimed) return Response.json({already_dispatched:true});
      const response=await fetch(`https://api.github.com/repos/${config.repository}/actions/workflows/agent.yml/dispatches`,{
        method:'POST',redirect:'error',headers:{Authorization:`Bearer ${this.env.GITHUB_DISPATCH_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':config.userAgent,'X-GitHub-Api-Version':'2022-11-28'},
        body:JSON.stringify({ref:config.branch,inputs:{live:'true'}}),signal:AbortSignal.timeout(20000)});
      // Unknown network outcomes remain claimed; GitHub workflow concurrency is a second guard.
      if(response.status!==204) {await this.ctx.storage.put(key,`failed:${response.status}`);return new Response('Dispatch failed',{status:502});}
      await this.ctx.storage.put(key,'sent');return Response.json({dispatched:true});
    }
    try {
      const {operation,run}=body; validDay(operation.day);
      const state=await this.ctx.storage.transaction(async tx=>{
        const key=`day:${operation.day}`;
        const saved = await tx.get(key);
        const repaired = repairRejectedRun(saved, operation.day);
        const next=transition(repaired,operation,run);
        if(operation.op!=='status' || repaired !== saved) await tx.put(key,next);
        return next;
      });
      return Response.json(state);
    } catch(error) {return Response.json({error:error.message},{status:409});}
  }
}
