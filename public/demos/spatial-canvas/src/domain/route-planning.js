import {clearance,walkStep} from './walkthrough.js';
// Bounded deterministic grid A*: static furniture and walls, no network or AI.
export function findRoute(world,body,start,goal,{spacing=150,maxNodes=12000}={}){
 if(!Number.isFinite(spacing)||spacing<50||!Number.isInteger(maxNodes)||maxNodes<1||maxNodes>50000)throw new RangeError('Invalid route limits');
 const origin=clearance(world,body,start),destination=clearance(world,body,goal);
 if(!origin.ok)return {status:'blocked',reason:'invalid-start',detail:origin.reason,points:[]};
 if(!destination.ok)return {status:'blocked',reason:'invalid-goal',detail:destination.reason,points:[]};
 const clear=(a,b)=>{const r=walkStep(world,body,a,b.xMm-a.xMm,b.zMm-a.zMm);return !r.blocked&&Math.hypot(r.position.xMm-b.xMm,r.position.zMm-b.zMm)<1;};
 if(clear(start,goal))return {status:'found',points:[start,goal]};
 const key=(x,z)=>x+','+z,dist=(a,b)=>Math.hypot(a.xMm-b.xMm,a.zMm-b.zMm);
 const first={...start,g:0,f:dist(start,goal),parent:null},open=[first],best=new Map([[key(start.xMm,start.zMm),0]]);
 let expanded=0;
 while(open.length&&expanded<maxNodes){
  open.sort((a,b)=>b.f-a.f);const n=open.pop();if(n.g!==best.get(key(n.xMm,n.zMm)))continue;expanded++;
  if(dist(n,goal)<=spacing*1.5&&clear(n,goal)){const points=[goal];for(let p=n;p;p=p.parent)points.push({xMm:p.xMm,zMm:p.zMm});return {status:'found',points:points.reverse()};}
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
   const p={xMm:n.xMm+dx*spacing,zMm:n.zMm+dz*spacing},k=key(p.xMm,p.zMm),g=n.g+dist(n,p);
   if(g>=(best.get(k)??Infinity)||!clearance(world,body,p).ok||!clear(n,p))continue;
   best.set(k,g);open.push({...p,g,f:g+dist(p,goal),parent:n});
  }
 }
 return {status:open.length?'limit':'unreachable',reason:open.length?'search-budget-exhausted':'no-route-on-grid',expanded,spacing,points:[]};
}
