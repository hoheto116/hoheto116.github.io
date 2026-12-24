// All persistent geometry uses integer mm. Camera and exploratory avatar state are transient.
import {doorFrames,doorLeaf} from './door-swing.js';
import { occupiedComponents, pointInPolygon, floorCovering, openFurniture, seatHeight } from './geometry.js';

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
export function walkWorld(plan, layout, doorAngles=null) {
  const obstacles=[]; let assumed=!Number.isFinite(plan?.ceilingMm);
  for(const slot of layout?.slots||[]){
    if(floorCovering(slot))continue;
    if(openFurniture(slot))assumed=true;
    for(const component of occupiedComponents(slot)){
      const d=component.dimensions||{},pose=component.slot.pose;
      if(![d.widthMm,d.depthMm,d.heightMm].every(n=>Number.isFinite(n)&&n>0))assumed=true;
      obstacles.push({id:slot.id,xMm:pose.xMm,zMm:pose.zMm,yMm:Number.isFinite(component.yMm)?component.yMm:0,
        widthMm:d.widthMm>0?d.widthMm:400,depthMm:d.depthMm>0?d.depthMm:400,heightMm:d.heightMm>0?d.heightMm:500,
        yaw:((pose.yawMilliDeg||0)/1000)*Math.PI/180});
    }
  }
  if(doorAngles)for(const frame of doorFrames(plan)){
    const leaf=doorLeaf(frame,doorAngles[frame.id]||0);
    obstacles.push({id:'door:'+frame.id,kind:'door',...leaf.pose,...leaf.dimensions,yaw:leaf.pose.yawMilliDeg*Math.PI/180000});assumed=true;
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
    if(d+0.001<r)return {ok:false,reason:b.kind==='door'?'ドア':'家具',clearanceMm:Math.round(d)};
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

// T24: relative translation around the fore/aft axes; held lateral input turns in place.
export const FPS_PAD_MOVE_ANGLE = 55 * Math.PI / 180;
export const FPS_PAD_TURN_RATE = 120 * Math.PI / 180;
export function fpsPadStep(yaw,input,seconds,rightSign=1){
  const {forward,right}=input;
  if(![yaw,forward,right,seconds].every(Number.isFinite)||seconds<0)return {yaw,forward:0,right:0};
  const magnitude=Math.hypot(forward,right);
  if(!magnitude)return {yaw,forward:0,right:0};
  const scale=Math.max(1,magnitude);
  const angle=Math.atan2(Math.abs(right),Math.abs(forward));
  if(angle<=FPS_PAD_MOVE_ANGLE)return {yaw,forward:forward/scale,right:right/scale};
  return {yaw:yaw+right/scale*FPS_PAD_TURN_RATE*seconds*(rightSign===-1?-1:1),forward:0,right:0};
}
const distance=(a,b)=>Math.hypot(a.xMm-b.xMm,a.zMm-b.zMm);
const offset=(slot,x,z)=>{const a=(slot.pose.yawMilliDeg||0)*Math.PI/180000;return {xMm:Math.round(slot.pose.xMm+x*Math.cos(a)+z*Math.sin(a)),zMm:Math.round(slot.pose.zMm-x*Math.sin(a)+z*Math.cos(a))};};
// Pose is a transient preview, not a physical climbing or transfer model.
// Furniture action needs a reachable standing approach and sufficient support.
export function poseOption(world,layout,body,avatar){
  if(!clearance(world,body,avatar).ok)return null;
  const options=[];
  for(const slot of layout.slots||[]){
    const d=slot.dimensions||{};
    if(!['chair','bed'].includes(slot.type)||![d.widthMm,d.depthMm,d.heightMm].every(n=>Number.isFinite(n)&&n>0)||slot.pose.yMm!==0)continue;
    const chair=slot.type==='chair',a=(slot.pose.yawMilliDeg||0)*Math.PI/180000;
    if(chair&&(!openFurniture(slot)||d.widthMm<body.widthMm*.7||d.depthMm<body.widthMm*.65))continue;
    if(!chair&&(Math.max(d.widthMm,d.depthMm)<body.heightMm||Math.min(d.widthMm,d.depthMm)<body.widthMm||d.heightMm>900))continue;
    const approaches=chair?[[0,d.depthMm/2+body.widthMm/2+30],[d.widthMm/2+body.widthMm/2+30,0],[-d.widthMm/2-body.widthMm/2-30,0]]:[[d.widthMm/2+body.widthMm/2+30,0],[-d.widthMm/2-body.widthMm/2-30,0],[0,d.depthMm/2+body.widthMm/2+30],[0,-d.depthMm/2-body.widthMm/2-30]];
    for(const [x,z] of approaches){
      const approach=offset(slot,x,z),dist=distance(avatar,approach);
      if(dist>650||!clearance(world,body,approach).ok)continue;
      const path=walkStep(world,body,avatar,approach.xMm-avatar.xMm,approach.zMm-avatar.zMm);
      if(path.blocked)continue;
      const supportY=chair?seatHeight(slot):d.heightMm, eyeMm=supportY+(chair?Math.round(body.eyeMm*.60):150),heightMm=chair?eyeMm+100:supportY+250;
      if(Number.isFinite(world.ceilingMm)&&heightMm>world.ceilingMm)continue;
      const other={...world,obstacles:world.obstacles.filter(b=>b.id!==slot.id)};
      // Body clearance at and along support (conservative vertical check).
      const yaw=chair?a:(d.depthMm>=d.widthMm?a:a+Math.PI/2),center=offset(slot,0,0);
      const extent=chair?0:Math.max(0,(body.heightMm-body.widthMm)/2);
      const probe={widthMm:body.widthMm,heightMm};
      if(chair?!clearance(other,probe,center).ok:!clearance(other,probe,center).ok||[-1,1].some(sign=>walkStep(other,probe,center,Math.sin(yaw)*extent*sign,Math.cos(yaw)*extent*sign).blocked))continue;
      options.push({kind:chair?'sit':'bed',label:chair?'座る':'ベッドで寝る',slotId:slot.id,center,approach,eyeMm,supportY,yaw,pitch:chair?-.12:.90,dist});
    }
  }
  if(options.length)return options.sort((a,b)=>a.dist-b.dist)[0];
  const short={widthMm:body.widthMm,heightMm:300},extent=Math.max(0,(body.heightMm-body.widthMm)/2);
  if(clearance(world,short,avatar).ok&&[-1,1].every(sign=>!walkStep(world,short,avatar,Math.sin(avatar.yaw)*extent*sign,Math.cos(avatar.yaw)*extent*sign).blocked))
    return {kind:'floor',label:'床に寝転ぶ',center:{xMm:avatar.xMm,zMm:avatar.zMm},approach:{xMm:avatar.xMm,zMm:avatar.zMm},eyeMm:150,supportY:0,yaw:avatar.yaw,pitch:1.12};
  return null;
}
// Camera boom stays inside walkable space. Near a wall use a shorter, raised
// offset; if there is no room for the boom, fall back to the eye camera.
export function thirdPersonCamera(world,body,avatar,pose=null){
  const height=pose?pose.eyeMm:body.eyeMm, ceiling=world.ceilingMm||2300;
  const yaw=avatar.yaw,eye=Math.min(ceiling-80,height+500);
  const probe={widthMm:140,heightMm:eye};
  const center=pose&&pose.kind!=='floor'?pose.approach:avatar;
  for(const length of [1550,1250,950,680,480]){
    const target={xMm:Math.round(center.xMm-Math.sin(yaw)*length),zMm:Math.round(center.zMm-Math.cos(yaw)*length)};
    if(!clearance(world,probe,target).ok||walkStep(world,probe,center,target.xMm-center.xMm,target.zMm-center.zMm).blocked)continue;
    const dx=avatar.xMm-target.xMm,dz=avatar.zMm-target.zMm;
    return {...target,eyeMm:eye,yaw:Math.atan2(dx,dz),pitch:Math.atan2(Math.max(250,height*.66)-eye,Math.hypot(dx,dz)),thirdPerson:true};
  }
  return {...avatar,eyeMm:height,thirdPerson:false};
}
