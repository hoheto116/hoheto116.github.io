import {clearance,bodyConfig} from './walkthrough.js';
import {destinationTick} from './destination-behavior.js';
import {wanderTick} from './person-behavior.js';

// Local-only session; callers supply the current walkWorld snapshot.
export function createHousehold(world, members, seed=42){
  if(!Array.isArray(members)||members.length<1||members.length>3||!Number.isInteger(seed))throw new Error('Invalid household');
  const people=[];
  const xs=world.vertices.map(p=>p.xMm),zs=world.vertices.map(p=>p.zMm);
  if(xs.length<3||![...xs,...zs].every(Number.isFinite))throw new Error('Invalid room');
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const spacing=Math.max(100,Math.ceil(Math.max(maxX-minX,maxZ-minZ)/100));
  for(const [i,m] of members.entries()){
    const body=bodyConfig(m.body),id=String(i+1);
    let found=null;
    for(let z=minZ;z<=maxZ&&!found;z+=spacing)for(let x=minX;x<=maxX;x+=spacing){
      const p={xMm:x,zMm:z};
      if(clearance(world,body,p).ok&&people.every(q=>Math.hypot(q.xMm-x,q.zMm-z)>=(q.body.widthMm+body.widthMm)/2)){found=p;break;}
    }
    if(!found)throw new Error('人物を配置できる空間が不足しています');
    people.push({...found,id,body,controller:i===0?'manual':'auto',speedMmPerTick:m.speedMmPerTick??60});
  }
  return {people,state:{seed,tick:0,headings:{}},metrics:people.map(p=>({id:p.id,distanceMm:0,blockedTicks:0,personBlockedTicks:0})),cells:{}};
}
export function advanceHousehold(world,session,manualIntents={},goals=null){
  const next=goals===null?wanderTick(world,session.people,session.state,manualIntents):destinationTick(world,session.people,goals,session.routes??{},manualIntents);
  if(goals!==null){const headings={...session.state.headings};for(const [i,p] of next.people.entries()){const old=session.people[i],dx=p.xMm-old.xMm,dz=p.zMm-old.zMm;if(Math.hypot(dx,dz)>.001)headings[p.id]=Math.atan2(dz,dx);}next.state={...session.state,tick:session.state.tick+1,headings};}
  const cells={...session.cells},conflictCells={...session.conflictCells};
  const metrics=next.people.map((p,i)=>{
    const previous=session.people[i],m=session.metrics[i];
    const key=Math.floor(p.xMm/500)+','+Math.floor(p.zMm/500);
    if(Object.hasOwn(cells,key)||Object.keys(cells).length<4096)cells[key]=(cells[key]??0)+1;
    if(p.blocked==='person'&&(Object.hasOwn(conflictCells,key)||Object.keys(conflictCells).length<4096))conflictCells[key]=(conflictCells[key]??0)+1;
    return {...m,distanceMm:m.distanceMm+Math.hypot(p.xMm-previous.xMm,p.zMm-previous.zMm),blockedTicks:m.blockedTicks+Number(!!p.blocked),personBlockedTicks:m.personBlockedTicks+Number(p.blocked==='person')};
  });
  return {...next,metrics,cells,conflictCells};
}
