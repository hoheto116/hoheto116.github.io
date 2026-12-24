// Exploratory inward hinged-door proxy. Positions are integer millimetres;
// thickness and sampled swing clearance are assumptions, never a fit guarantee.
import {footprintCorners,occupiedComponents,pointInPolygon,polygonsOverlap,segmentsIntersect,signedArea} from './geometry.js';
export const DOOR_THICKNESS_MM=35;
const rad=deg=>deg*Math.PI/180;
const valid=v=>Number.isFinite(v);
export function doorFrame(plan,opening){
 if(opening?.kind!=='hingedDoor'||opening.swing!=='inward'||!['start','end'].includes(opening.hinge))return null;
 const wall=plan.walls?.find(w=>w.id===opening.wallId),vertices=plan.vertices||[];
 const a=vertices.find(v=>v.id===wall?.startVertexId),b=vertices.find(v=>v.id===wall?.endVertexId);
 if(!a||!b||![opening.offsetMm,opening.widthMm,opening.bottomMm,opening.topMm,opening.swingMilliDeg].every(valid))return null;
 const len=Math.hypot(b.xMm-a.xMm,b.zMm-a.zMm);
 if(len<=0||opening.offsetMm<0||opening.widthMm<=0||opening.offsetMm+opening.widthMm>len+.001||opening.topMm<=opening.bottomMm||opening.bottomMm<0||opening.swingMilliDeg<=0)return null;
 const ux=(b.xMm-a.xMm)/len,uz=(b.zMm-a.zMm)/len,hinge=opening.hinge==='start'?1:-1;
 const i=vertices.findIndex(v=>v.id===a.id),follows=vertices[(i+1)%vertices.length]?.id===b.id;
 const inward=(signedArea(vertices)>=0?1:-1)*(follows?1:-1);
 const off=opening.offsetMm+(hinge===1?0:opening.widthMm);
 return {id:opening.id,wallId:wall.id,hinge:{xMm:Math.round(a.xMm+ux*off),zMm:Math.round(a.zMm+uz*off)},u:{x:ux*hinge,z:uz*hinge},n:{x:-uz*inward,z:ux*inward},widthMm:opening.widthMm,bottomMm:opening.bottomMm,heightMm:opening.topMm-opening.bottomMm,maxAngle:Math.min(180,opening.swingMilliDeg/1000)};
}
export function doorFrames(plan){return (plan?.openings||[]).map(o=>doorFrame(plan,o)).filter(Boolean);}
export function doorLeaf(frame,angle=0,extraDepth=0){
 const a=rad(Math.max(0,Math.min(frame.maxAngle,angle))),x=frame.u.x*Math.cos(a)+frame.n.x*Math.sin(a),z=frame.u.z*Math.cos(a)+frame.n.z*Math.sin(a),w=frame.widthMm;
 const pose={xMm:Math.round(frame.hinge.xMm+x*w/2),zMm:Math.round(frame.hinge.zMm+z*w/2),yMm:frame.bottomMm,yawMilliDeg:Math.round(-Math.atan2(z,x)*180000/Math.PI)};
 const dimensions={widthMm:w,depthMm:DOOR_THICKNESS_MM+extraDepth,heightMm:frame.heightMm};
 return {id:frame.id,pose,dimensions,tip:{xMm:Math.round(frame.hinge.xMm+x*w),zMm:Math.round(frame.hinge.zMm+z*w)}};
}
function collidesPerson(leaf,p){
 const body=p.body;if(!body||leaf.pose.yMm>=body.heightMm)return false;
 const a=leaf.pose.yawMilliDeg*Math.PI/180000,c=Math.cos(a),s=Math.sin(a),dx=p.xMm-leaf.pose.xMm,dz=p.zMm-leaf.pose.zMm;
 return Math.hypot(Math.max(Math.abs(dx*c-dz*s)-leaf.dimensions.widthMm/2,0),Math.max(Math.abs(dx*s+dz*c)-leaf.dimensions.depthMm/2,0))<body.widthMm/2;
}
export function doorSweep(plan,layout,frame,from,target,{people=[],angles={}}={}){
 const start=Math.max(0,Math.min(frame.maxAngle,from)),end=Math.max(0,Math.min(frame.maxAngle,target));
 const parts=[];
 for(const slot of layout?.slots||[]){
  for(const c of occupiedComponents(slot)){
   if(![c.dimensions?.widthMm,c.dimensions?.depthMm,c.dimensions?.heightMm].every(n=>valid(n)&&n>0)||!valid(c.yMm))return {angle:start,reason:'寸法未確定'};
   parts.push({pose:{...c.slot.pose,yMm:c.yMm},dimensions:c.dimensions,reason:'家具'});
  }
 }
 for(const other of doorFrames(plan))if(other.id!==frame.id)parts.push({...doorLeaf(other,angles[other.id]||0),reason:'別のドア'});
 const vertices=plan.vertices;
 const blocked=angle=>{
  // A one-degree sampling interval, conservatively expanded sideways by the
  // largest leaf-tip travel per step to reduce tunnelling through thin objects.
  const leaf=doorLeaf(frame,angle,2*frame.widthMm*Math.sin(rad(1))+2),foot=footprintCorners(leaf);
  if(!pointInPolygon(leaf.tip,vertices))return '壁';
  for(const wall of plan.walls||[]){
   if(wall.id===frame.wallId)continue;
   const a=vertices.find(v=>v.id===wall.startVertexId),b=vertices.find(v=>v.id===wall.endVertexId);
   if(a&&b&&segmentsIntersect(frame.hinge,leaf.tip,a,b)&&Math.hypot(frame.hinge.xMm-a.xMm,frame.hinge.zMm-a.zMm)>1&&Math.hypot(frame.hinge.xMm-b.xMm,frame.hinge.zMm-b.zMm)>1)return '壁';
  }
  for(const part of parts)if(leaf.pose.yMm<part.pose.yMm+part.dimensions.heightMm&&part.pose.yMm<leaf.pose.yMm+leaf.dimensions.heightMm&&polygonsOverlap(foot,footprintCorners(part)))return part.reason;
  if(people.some(p=>collidesPerson(leaf,p)))return '人物';
  return null;
 };
 const count=Math.ceil(Math.abs(end-start));let angle=start;
 for(let i=1;i<=count;i++){
  const candidate=start+(end-start)*i/count,reason=blocked(candidate);
  if(reason)return {angle,reason};
  angle=candidate;
 }
 return {angle,reason:null};
}
