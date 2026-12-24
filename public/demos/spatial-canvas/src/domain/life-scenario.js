import {advanceHousehold} from './household-simulation.js';
// Sequential destinations per person; all people advance in the same tick.
export function advanceScenario(world,session,plans,progress={}){
 const goals=Object.create(null),next=Object.create(null);
 for(const p of session.people){
  const plan=Object.hasOwn(plans,p.id)?plans[p.id]:[];
  const old=Object.hasOwn(progress,p.id)?progress[p.id]:{index:0,dwell:0,status:'moving'};
  const state={...old};next[p.id]=state;
  if(state.status==='failed'||state.status==='complete')continue;
  if(state.index>=plan.length){state.status='complete';continue;}
  const action=plan[state.index];
  if(!Number.isInteger(action.dwellTicks??0)||(action.dwellTicks??0)<0)throw new RangeError('Invalid dwell');
  if(state.status==='dwelling'){state.dwell++;if(state.dwell>=(action.dwellTicks??0)){state.index++;state.dwell=0;state.status=state.index>=plan.length?'complete':'moving';}continue;}
  goals[p.id]=action.goal;
 }
 const updated=advanceHousehold(world,session,{},goals);
 for(const [id,r] of Object.entries(updated.routes??{})){
  const s=next[id];if(!s||!Object.hasOwn(goals,id))continue;
  if(r.status==='arrived'){const action=plans[id][s.index];if((action.dwellTicks??0)>0){s.status='dwelling';s.dwell=0;}else{s.index++;s.status=s.index>=plans[id].length?'complete':'moving';}}
  else if(['blocked','unreachable','limit','stalled'].includes(r.status)){s.status='failed';s.reason=r.reason??r.status;}
 }
 return {session:updated,progress:next};
}
