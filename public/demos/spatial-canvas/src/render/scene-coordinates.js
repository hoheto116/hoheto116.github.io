// Shared spatial model uses millimetres; Three.js uses metres.
const finite=(v,name)=>{if(!Number.isFinite(v))throw new TypeError(name+' must be finite');return v;};
export function scenePoint(xMm,yMm,zMm){return {x:finite(xMm,'x')/1000,y:finite(yMm,'y')/1000,z:finite(zMm,'z')/1000};}
export function modelPoint(x,y,z){return {xMm:finite(x,'x')*1000,yMm:finite(y,'y')*1000,zMm:finite(z,'z')*1000};}
export function sceneYaw(yawMilliDeg){return finite(yawMilliDeg,'yaw')*Math.PI/180000;}
export function sceneCamera(camera){const position=scenePoint(camera.xMm,camera.eyeMm,camera.zMm),yaw=finite(camera.yaw,'yaw'),pitch=finite(camera.pitch??0,'pitch');return {position,target:{x:position.x+Math.sin(yaw)*Math.cos(pitch),y:position.y+Math.sin(pitch),z:position.z+Math.cos(yaw)*Math.cos(pitch)}};}

// Convert CSS screen coordinates to the camera ray, with an optional explicit mirror for callers outside the viewport.
export function pointerNdc(rect,x,y,mirrored=false){
 if(!rect||![rect.left,rect.top,rect.width,rect.height,x,y].every(Number.isFinite)||rect.width<=0||rect.height<=0||x<rect.left||x>rect.left+rect.width||y<rect.top||y>rect.top+rect.height)return null;
 return {x:((x-rect.left)/rect.width*2-1)*(mirrored?-1:1),y:1-(y-rect.top)/rect.height*2};
}

// Model +Z is north on the plan. Reflect the entire Three scene at its root,
// including room, doors and actors, not individual pieces or screen pixels.
export function webglPoint(xMm,yMm,zMm){const p=scenePoint(xMm,yMm,zMm);return {...p,z:-p.z};}
export function webglCamera(camera){
 const {position,target}=sceneCamera(camera),direction=camera.direction,up=camera.up??{x:0,y:1,z:0};
 return {position:{...position,z:-position.z},target:direction?{x:position.x+direction.x,y:position.y+direction.y,z:-position.z-direction.z}:{...target,z:-target.z},up:{...up,z:-up.z}};
}
