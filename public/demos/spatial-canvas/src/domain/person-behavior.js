import {stepPeople} from './multi-person.js';

// Fixed-step wandering prototype. No route planning or network.
export function wanderTick(world, people, state, manualIntents={}){
  if(!Number.isInteger(state.seed)||!Number.isInteger(state.tick)||state.tick<0)throw new Error('Invalid simulation state');
  let seed=state.seed>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const headings=Object.create(null),intents=Object.create(null);
  for(const p of people){
    if(p.controller!=='auto'){
      if(Object.hasOwn(manualIntents,p.id))intents[p.id]=manualIntents[p.id];
      continue;
    }
    let angle=Object.hasOwn(state.headings??{},p.id)?state.headings[p.id]:undefined;
    if(!Number.isFinite(angle)||p.blocked||state.tick%20===0)angle=random()*Math.PI*2;
    headings[p.id]=angle;
    const speed=p.speedMmPerTick??60;
    if(!Number.isFinite(speed)||speed<0||speed>1000)throw new Error('Invalid speed');
    intents[p.id]={dx:Math.cos(angle)*speed,dz:Math.sin(angle)*speed};
  }
  return {people:stepPeople(world,people,intents),state:{seed,tick:state.tick+1,headings}};
}
