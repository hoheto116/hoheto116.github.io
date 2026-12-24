import {occupiedComponents,windowAndOutletFaces} from '../domain/geometry.js';
import {triangulateRoom,roomWallFaces} from './walkthrough-3d.js';
import {scenePoint,sceneYaw} from './scene-coordinates.js';
// Renderer-neutral descriptors; unknown dimensions are not silently fabricated.
export function buildSceneModel(plan,layout){
 const ceiling=plan.ceilingMm??2300;
 const floors=triangulateRoom(plan.vertices).map(t=>t.map(v=>scenePoint(v.xMm,0,v.zMm)));
 const walls=roomWallFaces(plan,ceiling).map(f=>f.map(v=>scenePoint(v.x,v.y,v.z)));
 const furniture=[],unknown=[];
 for(const slot of layout.slots??[])for(const c of occupiedComponents(slot)){
  const d=c.dimensions??{},p=c.slot.pose;
  if(![d.widthMm,d.depthMm,d.heightMm].every(v=>Number.isFinite(v)&&v>0)){unknown.push({slotId:slot.id,componentId:c.id});continue;}
  furniture.push({slotId:slot.id,componentId:c.id,type:slot.type,modelKey:slot.modelKey,appearance:slot.appearance,position:scenePoint(p.xMm,(c.yMm??0)+d.heightMm/2,p.zMm),size:scenePoint(d.widthMm,d.heightMm,d.depthMm),yaw:sceneYaw(p.yawMilliDeg??0)});
 }
 return {floors,walls,furniture,unknown,fixtures:windowAndOutletFaces(plan).map(f=>({...f,points:f.points.map(v=>scenePoint(v.x,v.y,v.z))}))};
}
