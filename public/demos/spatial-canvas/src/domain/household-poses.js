import {poseOption,clearance,walkStep} from './walkthrough.js';
import {lyingStep,floorLyingStep} from './lying-motion.js';
// Manual living mode: conservative body envelopes, independent of route automation.
function footprint(p){const yaw=p.pose?.yaw??p.yaw??0,lying=p.pose&&p.pose.kind!=='sit';return {x:p.xMm,z:p.zMm,u:[Math.cos(yaw),-Math.sin(yaw)],v:[Math.sin(yaw),Math.cos(yaw)],w:p.body.widthMm/2,l:(lying?p.body.heightMm:p.body.widthMm)/2};}
export function bodiesOverlap(a,b){const A=footprint(a),B=footprint(b),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],d=[B.x-A.x,B.z-A.z];return [A.u,A.v,B.u,B.v].every(axis=>Math.abs(dot(d,axis))<A.w*Math.abs(dot(A.u,axis))+A.l*Math.abs(dot(A.v,axis))+B.w*Math.abs(dot(B.u,axis))+B.l*Math.abs(dot(B.v,axis))-1e-7);}
function overlaps(p,others){return others.some(o=>bodiesOverlap(p,o));}
export function changeHouseholdPose(world,layout,people,id){
 const p=people.find(x=>x.id===id);if(!p)return {people,blocked:'人物なし'};
 const others=people.filter(x=>x.id!==id);let next;
 if(p.pose){const at=p.pose.kind==='floor'?p:p.pose.approach;if(!clearance(world,p.body,at).ok)return {people,blocked:'立つ場所なし'};next={...p,xMm:at.xMm,zMm:at.zMm,pose:null};}
 else{const pose=poseOption(world,layout,p.body,{...p,yaw:p.yaw||0});if(!pose)return {people,blocked:'姿勢変更不可'};next={...p,...pose.center,yaw:pose.yaw,pose};if(pose.kind==='bed'&&overlaps(next,others)){const slot=layout.slots.find(s=>s.id===pose.slotId),side=slot.dimensions.depthMm>=slot.dimensions.widthMm?slot.dimensions.widthMm:slot.dimensions.depthMm,limit=(side-p.body.widthMm)/2;for(let offset=25;offset<=limit;offset+=25){for(const sign of [-1,1]){const candidate={...next,xMm:pose.center.xMm+Math.cos(pose.yaw)*offset*sign,zMm:pose.center.zMm-Math.sin(pose.yaw)*offset*sign};if(!overlaps(candidate,others)&&!lyingStep(slot,p.body,candidate,0,0).blocked){next=candidate;break;}}if(!overlaps(next,others))break;}}}
 if(overlaps(next,others))return {people,blocked:'人物'};
 return {people:people.map(x=>x.id===id?next:x),blocked:null};
}
export function moveHouseholdPose(world,layout,people,id,dx,dz){
 const p=people.find(x=>x.id===id);if(!p)return {people,blocked:'人物なし'};
 const others=people.filter(x=>x.id!==id);let result;
 if(p.pose?.kind==='bed')result=lyingStep(layout.slots.find(s=>s.id===p.pose.slotId),p.body,p,dx,dz);
 else if(p.pose?.kind==='floor')result=floorLyingStep(world,p.body,p,p.pose.yaw,dx,dz);
 else if(p.pose)return {people,blocked:'着席中'};
 else result=walkStep(world,p.body,p,dx,dz);
 const next={...p,...result.position};
 const distance=Math.hypot(next.xMm-p.xMm,next.zMm-p.zMm),n=Math.max(1,Math.ceil(distance/25));for(let i=1;i<=n;i++){const probe={...next,xMm:p.xMm+(next.xMm-p.xMm)*i/n,zMm:p.zMm+(next.zMm-p.zMm)*i/n};if(overlaps(probe,others))return {people,blocked:'人物'};}
 if(p.pose){next.pose={...p.pose,roll:(p.pose.roll||0)+Math.sign(dx||dz)*Math.hypot(next.xMm-p.xMm,next.zMm-p.zMm)/p.body.widthMm*Math.PI};}else if(dx||dz)next.yaw=Math.atan2(dx,dz);
 return {people:people.map(x=>x.id===id?next:x),blocked:result.blocked};
}
