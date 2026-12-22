// All persistent geometry uses integer mm. Camera and exploratory avatar state are transient.
import { occupiedComponents, pointInPolygon } from './geometry.js';

export const DEFAULT_BODY = Object.freeze({ widthMm: 500, heightMm: 1700, eyeMm: 1550 });
export const DEFAULT_ORBIT = Object.freeze({ yaw: Math.PI / 4, pitch: Math.PI / 6 });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export function normalizeCamera(yaw, pitch) {
  return { yaw: ((yaw % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI), pitch: clamp(pitch, Math.PI/18, Math.PI*4/9) };
}
export function projectOrbit(x, y, z, camera = DEFAULT_ORBIT) {
  const s=Math.sin(camera.yaw), c=Math.cos(camera.yaw), p=Math.sin(camera.pitch), q=Math.cos(camera.pitch);
  return {x:c*x-s*z, y:(s*x+c*z)*p-y*q, depth:(s*x+c*z)*q+y*p};
}
export function invertOrbitFloor(x, y, camera = DEFAULT_ORBIT) {
  const s=Math.sin(camera.yaw),c=Math.cos(camera.yaw),along=y/Math.sin(camera.pitch);
  return {xMm:c*x+s*along,zMm:-s*x+c*along};
}
export function distanceSegment(point,a,b) {
  const dx=b.xMm-a.xMm,dz=b.zMm-a.zMm,l=dx*dx+dz*dz;
  const t=l?clamp(((point.xMm-a.xMm)*dx+(point.zMm-a.zMm)*dz)/l,0,1):0;
  return Math.hypot(point.xMm-a.xMm-t*dx,point.zMm-a.zMm-t*dz);
}
export function bodyConfig(value={}) {
  const valid=(v,fallback,min,max)=>Number.isFinite(+v)?clamp(Math.round(+v),min,max):fallback;
  const heightMm=valid(value.heightMm,DEFAULT_BODY.heightMm,900,2300);
  return {widthMm:valid(value.widthMm,DEFAULT_BODY.widthMm,250,1200),heightMm,eyeMm:valid(value.eyeMm,Math.min(DEFAULT_BODY.eyeMm,heightMm-70),500,heightMm-50)};
}
// Unmeasured dimensions are represented by the same visual-only boxes as the editor;
// they prevent a claim that the simulation has verified clearance.
export function walkWorld(plan, layout) {
  const obstacles=[]; let assumed=!Number.isFinite(plan?.ceilingMm);
  for(const slot of layout?.slots||[]){
    for(const component of occupiedComponents(slot)){
      const d=component.dimensions||{},pose=component.slot.pose;
      if(![d.widthMm,d.depthMm,d.heightMm].every(n=>Number.isFinite(n)&&n>0))assumed=true;
      obstacles.push({id:slot.id,xMm:pose.xMm,zMm:pose.zMm,yMm:Number.isFinite(component.yMm)?component.yMm:0,
        widthMm:d.widthMm>0?d.widthMm:400,depthMm:d.depthMm>0?d.depthMm:400,heightMm:d.heightMm>0?d.heightMm:500,
        yaw:((pose.yawMilliDeg||0)/1000)*Math.PI/180});
    }
  }
  return {vertices:plan?.vertices||[],ceilingMm:plan?.ceilingMm,obstacles,assumed};
}
export function clearance(world, person, position) {
  const {xMm,zMm}=position,r=person.widthMm/2,v=world.vertices;
  if(!Number.isFinite(xMm)||!Number.isFinite(zMm)||v.length<3||!pointInPolygon(position,v))return {ok:false,reason:'室外',clearanceMm:0};
  if(Number.isFinite(world.ceilingMm)&&person.heightMm>world.ceilingMm)return {ok:false,reason:'天井',clearanceMm:0};
  let closest=Infinity;
  for(let i=0;i<v.length;i++)closest=Math.min(closest,distanceSegment(position,v[i],v[(i+1)%v.length]));
  if(closest+0.001<r)return {ok:false,reason:'壁',clearanceMm:Math.round(closest)};
  for(const b of world.obstacles){
    if(b.yMm>=person.heightMm||b.yMm+b.heightMm<=0)continue;
    const dx=xMm-b.xMm,dz=zMm-b.zMm,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    const localX=dx*c-dz*s,localZ=dx*s+dz*c;
    const d=Math.hypot(Math.max(Math.abs(localX)-b.widthMm/2,0),Math.max(Math.abs(localZ)-b.depthMm/2,0));
    closest=Math.min(closest,d);
    if(d+0.001<r)return {ok:false,reason:'家具',clearanceMm:Math.round(d)};
  }
  return {ok:true,reason:null,clearanceMm:Math.round(closest),assumed:world.assumed};
}
export function findWalkStart(world, person) {
  if(world.vertices.length<3)return null;
  const xs=world.vertices.map(p=>p.xMm),zs=world.vertices.map(p=>p.zMm);
  const center={xMm:Math.round((Math.min(...xs)+Math.max(...xs))/2),zMm:Math.round((Math.min(...zs)+Math.max(...zs))/2)};
  if(clearance(world,person,center).ok)return center;
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const step=Math.max(100,Math.min(250,Math.round(person.widthMm/3)));
  let best=null,bestDistance=Infinity;
  // Bounded scanning, including narrow concave rooms and no-valid-start cases.
  const stride=Math.max(step,Math.ceil(Math.max(maxX-minX,maxZ-minZ)/160));
  for(let x=minX+person.widthMm/2;x<=maxX-person.widthMm/2;x+=stride)for(let z=minZ+person.widthMm/2;z<=maxZ-person.widthMm/2;z+=stride){
    const p={xMm:Math.round(x),zMm:Math.round(z)},d=Math.hypot(p.xMm-center.xMm,p.zMm-center.zMm);
    if(d<bestDistance&&clearance(world,person,p).ok){best=p;bestDistance=d;}
  }
  return best;
}
export function walkStep(world, person, start, dx, dz) {
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.max(15,Math.min(50,person.widthMm/8))));
  let position={xMm:start.xMm,zMm:start.zMm}, result=clearance(world,person,position);
  if(!result.ok)return {position,blocked:result.reason,clearanceMm:result.clearanceMm};
  for(let i=1;i<=count;i++){
    const next={xMm:Math.round(start.xMm+dx*i/count),zMm:Math.round(start.zMm+dz*i/count)};
    const candidate=clearance(world,person,next);
    if(!candidate.ok)return {position,blocked:candidate.reason,clearanceMm:result.clearanceMm};
    position=next;result=candidate;
  }
  return {position,blocked:null,clearanceMm:result.clearanceMm};
}
export function walkVector(forward,right,yaw,step=120){
  const length=Math.max(1,Math.hypot(forward,right));
  return {xMm:Math.round((Math.sin(yaw)*forward+Math.cos(yaw)*right)*step/length),zMm:Math.round((Math.cos(yaw)*forward-Math.sin(yaw)*right)*step/length)};
}

// T20: analog magnitude is retained; diagonal full input never runs faster.
export function joystickVector(dx,dy,radius,deadZone=.12){
  if(![dx,dy,radius].every(Number.isFinite)||radius<=0)return {forward:0,right:0};
  const length=Math.hypot(dx,dy),ratio=Math.min(1,length/radius);
  if(ratio<=deadZone)return {forward:0,right:0};
  const magnitude=(ratio-deadZone)/(1-deadZone);
  return {forward:-dy/length*magnitude,right:dx/length*magnitude};
}
export function walkKeyVector(keys){
  const has=(...names)=>names.some(name=>keys.has(name))?1:0;
  return {forward:has('KeyW','ArrowUp')-has('KeyS','ArrowDown'),right:has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')};
}
