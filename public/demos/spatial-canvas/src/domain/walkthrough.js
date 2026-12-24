import {cornerSections,sofaSleepSurface} from './furniture-catalog.js';
// All persistent geometry uses integer mm. Camera and exploratory avatar state are transient.
import {doorFrames,doorLeaf} from './door-swing.js';
import { occupiedComponents, pointInPolygon, floorCovering, openFurniture, seatHeight } from './geometry.js';

export const WALK_BODY_PRESETS=Object.freeze([
 {id:'large',label:'大',widthMm:540,heightMm:1850,eyeMm:1710},
 {id:'medium',label:'中',widthMm:480,heightMm:1680,eyeMm:1540},
 {id:'small',label:'小',widthMm:420,heightMm:1500,eyeMm:1370}
]);
export const bodyPreset=id=>bodyConfig(WALK_BODY_PRESETS.find(v=>v.id===id)||WALK_BODY_PRESETS[1]);
// Body controls use cm. Width is the collision model's horizontal diameter,
 // not a measured waist circumference. Eye height follows height automatically.
export function bodyFromSliders(heightCm,widthCm){
 const h=Math.max(120,Math.min(210,Math.round(Number(heightCm)||168)))*10,w=Math.max(25,Math.min(90,Math.round(Number(widthCm)||48)))*10;
 const preset=WALK_BODY_PRESETS.find(p=>p.heightMm===h);
 return bodyConfig({heightMm:h,widthMm:w,eyeMm:preset?.eyeMm??Math.round(h*.92/10)*10});
}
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
  const {xMm,zMm}=position,r=person.widthMm/2,v=world.vertices,base=person.baseMm||0,top=base+person.heightMm;
  if(!Number.isFinite(xMm)||!Number.isFinite(zMm)||v.length<3||!pointInPolygon(position,v))return {ok:false,reason:'室外',clearanceMm:0};
  if(Number.isFinite(world.ceilingMm)&&top>world.ceilingMm)return {ok:false,reason:'天井',clearanceMm:0};
  let closest=Infinity;
  for(let i=0;i<v.length;i++)closest=Math.min(closest,distanceSegment(position,v[i],v[(i+1)%v.length]));
  if(closest+0.001<r)return {ok:false,reason:'壁',clearanceMm:Math.round(closest)};
  for(const b of world.obstacles){
    if(b.yMm>=top||b.yMm+b.heightMm<=base)continue;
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
// Door swings ignore people; an actor intersected by a moved leaf may walk out,
 // but cannot enter an intersecting leaf again once clear.
export function escapeDoorWorld(world,person,position){
 const overlapping=world.obstacles.filter(b=>b.kind==='door'&&!clearance({...world,obstacles:[b]},person,position).ok);
 return overlapping.length?{...world,obstacles:world.obstacles.filter(b=>!overlapping.includes(b))}:world;
}
export function walkStep(world, person, start, dx, dz) {
  // Other obstacles and wall/ceiling constraints remain authoritative.
  let activeWorld=escapeDoorWorld(world,person,start);
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.max(15,Math.min(50,person.widthMm/8))));
  let position={xMm:start.xMm,zMm:start.zMm}, result=clearance(activeWorld,person,position);
  if(!result.ok)return {position,blocked:result.reason,clearanceMm:result.clearanceMm};
  for(let i=1;i<=count;i++){
    const next={xMm:Math.round(start.xMm+dx*i/count),zMm:Math.round(start.zMm+dz*i/count)};
    const candidate=clearance(activeWorld,person,next);
    if(!candidate.ok)return {position,blocked:candidate.reason,clearanceMm:result.clearanceMm};
    position=next;result=candidate;activeWorld=escapeDoorWorld(world,person,position);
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
export function poseOption(world,layout,body,avatar,requested=null){
  if(!clearance(world,body,avatar).ok)return null;
  const options=[];
  for(const slot of layout.slots||[]){
    const d=slot.dimensions||{};
    if(!['chair','sofa','armchair','bed','loftBed'].includes(slot.type)||![d.widthMm,d.depthMm,d.heightMm].every(n=>Number.isFinite(n)&&n>0)||slot.pose.yMm!==0)continue;
    const chair=['chair','sofa','armchair'].includes(slot.type),soft=slot.type!=='chair'&&chair,loft=slot.type==='loftBed',a=(slot.pose.yawMilliDeg||0)*Math.PI/180000;
    if(chair&&((!soft&&!openFurniture(slot))||d.widthMm*(soft?.74:1)<body.widthMm*.9||d.depthMm*(soft?.76:1)<body.widthMm*.65||d.heightMm>1200))continue;
    if(!chair&&(Math.max(d.widthMm,d.depthMm)<body.heightMm||Math.min(d.widthMm,d.depthMm)<body.widthMm||(!loft&&d.heightMm>900)))continue;
    if(requested==='sofa-bed'&&slot.type!=='sofa')continue;
    const sofaBed=requested==='sofa-bed',surface=sofaBed?sofaSleepSurface(slot):null;
    if(sofaBed&&(!surface||surface.widthMm<body.heightMm||surface.depthMm<body.widthMm))continue;
    const main=cornerSections(slot)[0],ret=cornerSections(slot)[1];
    const seatX=main?(ret.x<0?ret.widthMm/2:-ret.widthMm/2):0,seatZ=main?main.z+main.depthMm*.07:d.depthMm*.07;
    const pad=body.widthMm/2+30;
    // Soft seating is approached from the open front; the loft ladder is on local -X.
    const approaches=loft?[[-d.widthMm/2-pad,0]]:soft?[[seatX,main?main.z+main.depthMm/2+pad:d.depthMm/2+pad]]:chair?[[0,d.depthMm/2+pad],[d.widthMm/2+pad,0],[-d.widthMm/2-pad,0]]:[[d.widthMm/2+pad,0],[-d.widthMm/2-pad,0],[0,d.depthMm/2+pad],[0,-d.depthMm/2-pad]];
    const deck=loft?occupiedComponents(slot).find(c=>c.id===slot.id+':deck'):null;
    if(loft&&(!deck||d.widthMm<d.depthMm))continue; // ladder is at the short end of the standard model
    for(const [x,z] of approaches){
      const approach=offset(slot,x,z),dist=distance(avatar,approach);
      if(dist>650||!clearance(world,body,approach).ok)continue;
      if(walkStep(world,body,avatar,approach.xMm-avatar.xMm,approach.zMm-avatar.zMm).blocked)continue;
      const supportY=sofaBed?surface.supportY:chair?(soft?Math.round(d.heightMm*.56):seatHeight(slot)):loft?deck.yMm+deck.dimensions.heightMm:d.heightMm;
      const eyeMm=supportY+(chair&&!sofaBed?Math.round(body.eyeMm*.60):150),heightMm=chair&&!sofaBed?eyeMm+100:supportY+250;
      if(Number.isFinite(world.ceilingMm)&&heightMm>world.ceilingMm)continue;
      const other={...world,obstacles:world.obstacles.filter(b=>b.id!==slot.id)};
      const yaw=sofaBed?a+Math.PI/2:chair?a:(d.depthMm>=d.widthMm?a:a+Math.PI/2),center=sofaBed?{xMm:Math.round(surface.xMm),zMm:Math.round(surface.zMm)}:offset(slot,soft?seatX:0,soft?seatZ:0);
      const extent=chair&&!sofaBed?0:Math.max(0,(body.heightMm-body.widthMm)/2);
      const probe=loft||sofaBed?{widthMm:body.widthMm,baseMm:supportY,heightMm:250}:{widthMm:body.widthMm,heightMm};
      if(!clearance(other,probe,center).ok||((!chair||sofaBed)&&[-1,1].some(sign=>walkStep(other,probe,center,Math.sin(yaw)*extent*sign,Math.cos(yaw)*extent*sign).blocked)))continue;
      // Check the approach and the elevated transfer independently of furniture below the deck.
      if(loft){
        const ladderTop=offset(slot,-d.widthMm/2+Math.min(70,Math.round(Math.min(d.widthMm,d.depthMm)*.08)),0);
        if(!clearance(other,{widthMm:body.widthMm,heightMm:supportY+250},approach).ok||
          walkStep(other,probe,ladderTop,center.xMm-ladderTop.xMm,center.zMm-ladderTop.zMm).blocked||
          walkStep(other,probe,approach,ladderTop.xMm-approach.xMm,ladderTop.zMm-approach.zMm).blocked)continue;
      }
      options.push({kind:chair&&!sofaBed?'sit':'bed',label:sofaBed?'ソファで寝る':loft?'はしごを登る':chair?'座る':'ベッドで寝る',slotId:slot.id,center,approach,eyeMm,supportY,yaw,pitch:chair&&!sofaBed?-.12:.90,dist,...(sofaBed?{sofa:true}:{}),...(loft?{loft:true,ladderYaw:a+Math.PI/2}: {})});
    }
  }
  if(options.length)return options.sort((a,b)=>a.dist-b.dist)[0];
  if(requested)return null;
  const short={widthMm:body.widthMm,heightMm:300},extent=Math.max(0,(body.heightMm-body.widthMm)/2);
  if(clearance(world,short,avatar).ok&&[-1,1].every(sign=>!walkStep(world,short,avatar,Math.sin(avatar.yaw)*extent*sign,Math.cos(avatar.yaw)*extent*sign).blocked))
    return {kind:'floor',label:'床に寝転ぶ',center:{xMm:avatar.xMm,zMm:avatar.zMm},approach:{xMm:avatar.xMm,zMm:avatar.zMm},eyeMm:150,supportY:0,yaw:avatar.yaw,pitch:1.12};
  return null;
}
// A camera is a small 3D point, not a standing person. Check the actual
// height of its boom, then shorten/raise it without switching the view mode.
export function thirdPersonCamera(world,body,avatar,pose=null){
  const ceiling=world.ceilingMm||2300,yaw=avatar.yaw,base=pose?.supportY||0;
  const targetY=pose?.kind==='bed'||pose?.kind==='floor'?base+180:pose?.kind==='sit'?base+body.heightMm*.26:base+body.heightMm*.52;
  const radius=65, maxEye=ceiling-radius;
  const aim={xMm:avatar.xMm,zMm:avatar.zMm};
  const free=(x,z,y,ignoreSupport=false)=>y>radius&&y<=maxEye&&clearance({...world,obstacles:ignoreSupport?world.obstacles.filter(b=>b.id!==pose?.slotId):world.obstacles},{widthMm:radius*2,baseMm:y-radius,heightMm:radius*2},{xMm:x,zMm:z}).ok;
  const model=(x,z,eye)=>({xMm:Math.round(x),zMm:Math.round(z),eyeMm:Math.round(eye),yaw:Math.atan2(avatar.xMm-x,avatar.zMm-z),pitch:Math.atan2(targetY-eye,Math.hypot(avatar.xMm-x,avatar.zMm-z)),thirdPerson:true});
  const elevated=Math.min(maxEye,Math.max((pose?.eyeMm??body.eyeMm)+500,targetY+600));
  // Keep the rear axis when possible: a shorter, higher camera still matches
  // movement controls. Try side offsets only if the wall is immediately behind.
  for(const [length,angle] of [[1550,0],[1250,0],[950,0],[680,0],[480,0],[300,0],[180,0],[300,.60],[300,-.60],[180,.80],[180,-.80],[100,0],[65,0]]){
    for(const eye of [elevated,maxEye]){
      const x=aim.xMm-Math.sin(yaw+angle)*length,z=aim.zMm-Math.cos(yaw+angle)*length;
      if(!free(x,z,eye))continue;
      let clear=true;
      for(let t=.16;t<1;t+=.12)if(!free(aim.xMm+(x-aim.xMm)*t,aim.zMm+(z-aim.zMm)*t,targetY+(eye-targetY)*t,true)){clear=false;break;}
      if(clear)return model(x,z,eye);
    }
  }
  // Last resort: a near-overhead shot, still rendering the character. The
  // validity of walking and furniture placement does not depend on the camera.
  for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI])for(const length of [100,65,20]){
    const x=aim.xMm-Math.sin(yaw+angle)*length,z=aim.zMm-Math.cos(yaw+angle)*length;
    if(free(x,z,maxEye))return model(x,z,maxEye);
  }
  // Very low ceiling or an actor tucked under a loft: view from above the
  // roofless scene instead of invisibly reverting to first person.
  return {...model(aim.xMm-Math.sin(yaw)*350,aim.zMm-Math.cos(yaw)*350,ceiling+650),cutawayTarget:{...aim,yMm:targetY}};
}
