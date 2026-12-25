import {sofaSleepSurface} from './furniture-catalog.js';
import {clearance} from './walkthrough.js';
// Conservative horizontal body footprint; no comfort score.
export function lyingStep(slot,body,position,dx,dz,others=[]){
 const surface=sofaSleepSurface(slot),d=surface||slot?.dimensions,p=surface?{...slot.pose,xMm:surface.xMm,zMm:surface.zMm}:slot?.pose;
 if(!d||!p||![d.widthMm,d.depthMm,body.widthMm,body.heightMm,position.xMm,position.zMm,dx,dz,p.xMm,p.zMm].every(Number.isFinite))return {position,blocked:'寸法不明'};
 const a=(p.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(a),s=Math.sin(a),longZ=d.depthMm>=d.widthMm;
 const halfX=(longZ?body.widthMm:body.heightMm)/2,halfZ=(longZ?body.heightMm:body.widthMm)/2;
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/25));let last=position;
 for(let i=1;i<=n;i++){
  const next={xMm:position.xMm+dx*i/n,zMm:position.zMm+dz*i/n};
  const x=next.xMm-p.xMm,z=next.zMm-p.zMm,lx=x*c-z*s,lz=x*s+z*c;
  if(Math.abs(lx)+halfX>d.widthMm/2||Math.abs(lz)+halfZ>d.depthMm/2)return {position:last,blocked:surface?'ソファ端':'ベッド端'};
  if(others.some(o=>{const x=next.xMm-o.xMm,z=next.zMm-o.zMm;return Math.abs(x*c-z*s)<halfX+o.halfX&&Math.abs(x*s+z*c)<halfZ+o.halfZ;}))return {position:last,blocked:'人物'};
  last=next;
 }
 return {position:last,blocked:null};
}

export function floorLyingStep(world,body,position,yaw,dx,dz){const extent=Math.max(0,(body.heightMm-body.widthMm)/2),probe={widthMm:body.widthMm,heightMm:300},n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/25));let last=position;for(let i=1;i<=n;i++){const next={xMm:position.xMm+dx*i/n,zMm:position.zMm+dz*i/n};const count=Math.max(1,Math.ceil(extent/Math.max(25,body.widthMm/4)));for(let j=-count;j<=count;j++){const t=extent*j/count;const check=clearance(world,probe,{xMm:next.xMm+Math.sin(yaw)*t,zMm:next.zMm+Math.cos(yaw)*t});if(!check.ok)return {position:last,blocked:check.reason};}last=next;}return {position:last,blocked:null};}

// A roll is lateral to the body's fixed longitudinal axis, not the look camera.
// +right is the body/plan right axis; +Z points toward the feet in the neutral pose.
export function rollVector(yaw,right,elapsedMs){
 if(![yaw,right,elapsedMs].every(Number.isFinite)||elapsedMs<=0)return {xMm:0,zMm:0};
 const distance=250*Math.max(-1,Math.min(1,right))*elapsedMs/1000;
 return {xMm:Math.round(Math.cos(yaw)*distance)||0,zMm:Math.round(-Math.sin(yaw)*distance)||0};
}

// Plan view promises screen-right/left where the body's transverse axis has a
// horizontal component. In perspective, always use the fixed body axis.
export function rollInput(yaw,right,overhead=false){
 return overhead&&Math.cos(yaw)<-1e-8?-right:right;
}
export const DEFAULT_LOOK_PITCH=-9*Math.PI/180;
export function isLyingPose(pose){return pose?.kind==='bed'||pose?.kind==='floor';}

// Shared body rig transform: the neutral head is at -longitudinal, face up.
// Roll about the body long axis, not camera yaw. Keep the body above support.
// Conservative envelope for arms/torso/shoes plus the spherical head.
export function lyingRig(body,pose){
 const h=body.heightMm,w=body.widthMm,roll=pose.roll||0,c=Math.cos(roll),s=Math.sin(roll),yaw=pose.yaw;
 const height=Math.max(h*.067,w*.55*Math.abs(s)+w*(c>=0?.21:.31)*Math.abs(c));
 const point=(x,y,z)=>{
  const lateral=x*c+z*s,forward=-(y-h*.5);
  return {xMm:lateral*Math.cos(yaw)+forward*Math.sin(yaw),yMm:height-x*s+z*c,zMm:-lateral*Math.sin(yaw)+forward*Math.cos(yaw)};
 };
 const vector=(x,y,z)=>{
  const lateral=x*c+y*s;
  return {x:lateral*Math.cos(yaw)+z*Math.sin(yaw),y:-x*s+y*c,z:-lateral*Math.sin(yaw)+z*Math.cos(yaw)};
 };
 // Anchor eyes on the face of the same spherical head drawn by Three.
 const eye=point(0,h*.92+h*.018,h*.061);
 return {height,eye,vector};
}
export function firstPersonCamera(body,avatar,pose){
 if(!isLyingPose(pose))return {...avatar,eyeMm:pose?.eyeMm??body.eyeMm};
 const rig=lyingRig(body,pose),yaw=avatar.yaw-pose.yaw,pitch=avatar.pitch;
 const s=Math.sin(yaw),c=Math.cos(yaw),p=Math.sin(pitch),q=Math.cos(pitch);
 return {...avatar,xMm:avatar.xMm+rig.eye.xMm,zMm:avatar.zMm+rig.eye.zMm,eyeMm:(pose.supportY||0)+rig.eye.yMm,
  direction:rig.vector(s*q,p,c*q),up:rig.vector(-s*p,q,-c*p)};
}
