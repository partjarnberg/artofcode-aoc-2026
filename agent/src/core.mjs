import config from '../config.json' with {type:'json'};
export {config};
export const MICROS = 1_000_000;
// Sonnet 5.5: $2/MTok input, $10/MTok output. No cache writes or premium features.
// Reserve the WHOLE supported 1M context (rounded up to 2^20) plus max output.
// This deliberately stops early when the remaining budget cannot cover another request.
export const REQUEST_RESERVE = 2_200_000;
export const BUDGET = 5 * MICROS;
export function availableDays(now = new Date()) {
  return Array.from({length:6}, (_,i) => i+7).filter(day => now >= new Date(Date.UTC(2026,11,day,5)));
}
export function isCronDate(now) {
  return now.getUTCFullYear() === 2026 && now.getUTCMonth() === 11 && now.getUTCDate() >= 7 && now.getUTCDate() <= 12;
}
export function validDay(day) {
  if (!Number.isInteger(day) || day < 7 || day > 12) throw new Error('invalid_day');
  return day;
}
export function actualCost(usage) {
  for (const key of ['input_tokens','output_tokens']) if (!Number.isSafeInteger(usage?.[key]) || usage[key]<0) throw new Error('missing_usage');
  if (usage.cache_creation_input_tokens) throw new Error('unexpected_cache_write');
  const cached = usage.cache_read_input_tokens || 0;
  if (!Number.isSafeInteger(cached) || cached<0) throw new Error('invalid_usage');
  // Charge cache reads at full input price too, conservatively.
  return (usage.input_tokens+cached)*2 + usage.output_tokens*10;
}
export function emptyDay() { return {spent:0,reservations:{},models:{},approved:[],attempts:{},published:null,lease:null}; }
export function transition(original, operation, run, now = Date.now()) {
  const state = structuredClone(original || emptyDay());
  const reserved = () => Object.values(state.reservations).reduce((a,b)=>a+b.amount,0);
  const requireLease = () => {if (state.lease?.run !== run || state.lease.until < now) throw new Error('lease_required');};
  switch (operation.op) {
    case 'status': break;
    case 'claim':
      if (state.lease?.run !== run && state.lease?.until > now) throw new Error('already_running');
      state.lease={run,until:now+60*60*1000}; break;
    case 'release': requireLease(); state.lease=null; break;
    case 'reserve': {
      requireLease();
      if (!/^[a-f0-9-]{36}$/.test(operation.id)) throw new Error('invalid_request_id');
      if (state.reservations[operation.id]) throw new Error('duplicate_reservation');
      if (state.spent+reserved()+REQUEST_RESERVE>BUDGET) throw new Error('budget_exhausted');
      state.reservations[operation.id]={amount:REQUEST_RESERVE,run};
      state.lease.until=now+60*60*1000; break;
    }
    case 'reject': {
      const reservation = state.reservations[operation.id];
      if (!reservation || reservation.run !== run) throw new Error('unknown_reservation');
      // A definitive HTTP rejection is not billable. Interrupted requests remain reserved.
      if (!Number.isInteger(operation.status) || operation.status < 400 || operation.status > 599) {
        throw new Error('invalid_rejection');
      }
      delete state.reservations[operation.id];
      break;
    }
    case 'settle': {
      const reservation=state.reservations[operation.id];
      if (!reservation || reservation.run!==run) throw new Error('unknown_reservation');
      const cost=actualCost(operation.usage);
      if (cost>reservation.amount) throw new Error('cost_exceeded_reservation');
      if (!/^claude-sonnet-5-5(?:-\d{8})?$/.test(operation.model)) throw new Error('unexpected_model');
      state.spent+=cost; delete state.reservations[operation.id];
      const model=state.models[operation.model] ||= {requests:0,input_tokens:0,output_tokens:0};
      model.requests++; model.input_tokens+=operation.usage.input_tokens+(operation.usage.cache_read_input_tokens||0);
      model.output_tokens+=operation.usage.output_tokens; break;
    }
    case 'attempt': {
      requireLease();
      if (![1,2].includes(operation.part) || !/^[a-f0-9]{64}$/.test(operation.hash)) throw new Error('invalid_attempt');
      if (operation.part===2 && !state.approved.includes(1)) throw new Error('part_one_required');
      const attempts=state.attempts[operation.part] ||= [];
      if (attempts.length>=config.maxSubmissionsPerPart) throw new Error('submission_limit');
      if (attempts.some(item=>item.hash===operation.hash)) throw new Error('answer_already_attempted');
      if (state.nextSubmissionAt>now) throw new Error('submission_cooldown');
      attempts.push({hash:operation.hash,at:now}); state.nextSubmissionAt=now+65_000; break;
    }
    case 'cooldown':
      requireLease();
      if (!Number.isFinite(operation.until) || operation.until<now || operation.until>now+86400_000) throw new Error('invalid_cooldown');
      state.nextSubmissionAt=Math.max(state.nextSubmissionAt||0,operation.until); break;
    case 'approve':
      requireLease();
      if (![1,2].includes(operation.part) || (operation.part===2&&!state.approved.includes(1))) throw new Error('invalid_part');
      if (!state.approved.includes(operation.part)) state.approved.push(operation.part);
      break;
    case 'published':
      if (state.approved.length!==2 || !/^[a-f0-9]{40}$/.test(operation.commit)) throw new Error('not_complete');
      state.published=operation.commit; break;
    default: throw new Error('unknown_operation');
  }
  return state;
}
export function report(state) {
  return {schema_version:1,source:'participant_report',tool:{name:'claude-agent-sdk',version:'0.3.337'},
    human_interventions:null,models:Object.entries(state.models).map(([model_id,usage])=>({provider:'anthropic',model_id,...usage}))};
}
