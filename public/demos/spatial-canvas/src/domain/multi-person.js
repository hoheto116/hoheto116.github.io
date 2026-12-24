import {clearance} from './walkthrough.js';

// Experimental local simulation; no persistence, rendering or network.
export function stepPeople(world, people, intents = {}) {
  const ids=new Set();
  for(const p of people){
    if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!Number.isFinite(p.body?.widthMm)||p.body.widthMm<=0||!Number.isFinite(p.body?.heightMm)||p.body.heightMm<=0||!clearance(world,p.body,p).ok)throw new Error('Invalid person');
    ids.add(p.id);
  }
  const next=people.map(p=>({...p,body:{...p.body}}));
  const overlaps=(a,b)=>Math.hypot(a.xMm-b.xMm,a.zMm-b.zMm)<(a.body.widthMm+b.body.widthMm)/2;
  if(next.some((p,i)=>next.slice(i+1).some(q=>overlaps(p,q))))throw new Error('Overlapping initial people');
  for(const p of next){
    const {dx=0,dz=0}=Object.hasOwn(intents,p.id)?intents[p.id]:{};
    if(!Number.isFinite(dx)||!Number.isFinite(dz)||Math.hypot(dx,dz)>1000)throw new Error('Invalid movement');
    const start={xMm:p.xMm,zMm:p.zMm};
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.min(15,p.body.widthMm/8)));
    p.blocked=null;
    for(let i=1;i<=count;i++){
      const candidate={...p,xMm:start.xMm+dx*i/count,zMm:start.zMm+dz*i/count};
      const result=clearance(world,p.body,candidate);
      if(!result.ok){p.blocked=result.reason;break;}
      if(next.some(q=>q.id!==p.id&&overlaps(candidate,q))){p.blocked='person';break;}
      p.xMm=candidate.xMm;p.zMm=candidate.zMm;
    }
  }
  return next;
}
