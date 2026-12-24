import {findRoute} from './route-planning.js';
import {stepPeople} from './multi-person.js';
// Local fixed-step destination following. Waiting is bounded; no teleportation.
export function destinationTick(world,people,goals,previous={},manualIntents={}){
 const intents=Object.create(null),routes=Object.create(null);
 for(const p of people){
  if(!Object.hasOwn(goals,p.id)){if(Object.hasOwn(manualIntents,p.id))intents[p.id]=manualIntents[p.id];continue;}
  const goal=goals[p.id],old=Object.hasOwn(previous,p.id)?previous[p.id]:null;
  const same=old&&old.goal.xMm===goal.xMm&&old.goal.zMm===goal.zMm;
  let r=same?{...old}:null;
  if(!r||r.status==='replan'){
   const result=findRoute(world,p.body,p,goal);
   r={goal:{...goal},points:result.points,index:1,status:result.status==='found'?'moving':result.status,reason:result.reason??null,waitTicks:0,retries:same?(old.retries??0):0};
  }
  if(r.status==='moving'||r.status==='waiting'){
   while(r.index<r.points.length&&Math.hypot(r.points[r.index].xMm-p.xMm,r.points[r.index].zMm-p.zMm)<.001)r.index++;
   if(r.index>=r.points.length)r.status='arrived';
   else{const target=r.points[r.index],dx=target.xMm-p.xMm,dz=target.zMm-p.zMm,d=Math.hypot(dx,dz),speed=p.speedMmPerTick??60;if(!Number.isFinite(speed)||speed<=0||speed>1000)throw new RangeError('Invalid speed');const k=Math.min(1,speed/d);intents[p.id]={dx:dx*k,dz:dz*k};}
  }
  routes[p.id]=r;
 }
 const next=stepPeople(world,people,intents);
 for(const p of next){const r=routes[p.id];if(!r||!['moving','waiting'].includes(r.status))continue;
  if(Math.hypot(p.xMm-r.goal.xMm,p.zMm-r.goal.zMm)<.001){r.status='arrived';r.waitTicks=0;}
  else if(p.blocked){r.waitTicks++;r.reason=p.blocked;if(r.waitTicks>=20){if(p.blocked!=='person'&&r.retries<2){r.retries++;r.status='replan';}else r.status='stalled';}else r.status='waiting';}
  else{r.status='moving';r.waitTicks=0;r.reason=null;}
 }
 return {people:next,routes};
}
