// Shared spatial model uses millimetres; Three.js uses metres.
const finite=(v,name)=>{if(!Number.isFinite(v))throw new TypeError(name+' must be finite');return v;};
export function scenePoint(xMm,yMm,zMm){return {x:finite(xMm,'x')/1000,y:finite(yMm,'y')/1000,z:finite(zMm,'z')/1000};}
export function modelPoint(x,y,z){return {xMm:finite(x,'x')*1000,yMm:finite(y,'y')*1000,zMm:finite(z,'z')*1000};}
export function sceneYaw(yawMilliDeg){return finite(yawMilliDeg,'yaw')*Math.PI/180000;}
export function sceneCamera(camera){const position=scenePoint(camera.xMm,camera.eyeMm,camera.zMm),yaw=finite(camera.yaw,'yaw'),pitch=finite(camera.pitch??0,'pitch');return {position,target:{x:position.x+Math.sin(yaw)*Math.cos(pitch),y:position.y+Math.sin(pitch),z:position.z+Math.cos(yaw)*Math.cos(pitch)}};}
