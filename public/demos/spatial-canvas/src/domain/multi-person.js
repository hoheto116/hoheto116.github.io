import {clearance,escapeDoorWorld} from './walkthrough.js';

// Experimental local simulation; no persistence, rendering or network.
export function stepPeople(world, people, intents = {}) {
  const ids=new Set();
  for(const p of people){
    if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!Number.isFinite(p.body?.widthMm)||p.body.widthMm<=0||!Number.isFinite(p.body?.heightMm)||p.body.heightMm<=0||!clearance(escapeDoorWorld(world,p.body,p),p.body,p).ok)throw new Error('Invalid person');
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
      const result=clearance(escapeDoorWorld(world,p.body,p),p.body,candidate);
      if(!result.ok){p.blocked=result.reason;break;}
      if(next.some(q=>q.id!==p.id&&overlaps(candidate,q))){p.blocked='person';break;}
      p.xMm=candidate.xMm;p.zMm=candidate.zMm;
    }
  }
  return next;
}

// REQ-19 / T19: choose nearby collision-free starts without editing the input world.
// Return null atomically if any requested actor cannot fit.
export function spawnPeople(world,self,profiles,origin=self){
  if(!clearance(world,self.body,self).ok||profiles.length>6)return null;
  const xs=world.vertices.map(p=>p.xMm),zs=world.vertices.map(p=>p.zMm);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const step=Math.max(100,Math.ceil(Math.sqrt((maxX-minX)*(maxZ-minZ)/20000)));
  const points=[];
  for(let z=minZ;z<=maxZ;z+=step)for(let x=minX;x<=maxX;x+=step)points.push({xMm:x,zMm:z});
  points.sort((a,b)=>Math.hypot(a.xMm-origin.xMm,a.zMm-origin.zMm)-Math.hypot(b.xMm-origin.xMm,b.zMm-origin.zMm));
  const result=[];
  for(const profile of profiles){
    const point=points.find(p=>clearance(world,profile.body,p).ok&&[self,...result].every(q=>Math.hypot(q.xMm-p.xMm,q.zMm-p.zMm)>=(q.body.widthMm+profile.body.widthMm)/2+40));
    if(!point)return null;
    result.push({...profile,...point,body:{...profile.body}});
  }
  return result;
}
