import {createThreePerson} from './three-person.js';
import {createThreeRoom} from './three-scene.js';
import {webglCamera,pointerNdc} from './scene-coordinates.js';
import {issuesForSlot} from '../domain/geometry.js';
// Explicit lifecycle; caller retains SVG until a WebGL viewport is ready.
export function createThreeViewport(THREE,host,{onSelect=()=>{},onMove=()=>{},onRotate=()=>{},onPreview=()=>[],mode=()=> 'orbit',onUnavailable=()=>{}}={}){
 const mobile=globalThis.matchMedia?.('(pointer: coarse), (max-width: 720px)')?.matches??false;
 const renderer=new THREE.WebGLRenderer({antialias:!mobile});renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,mobile?1.5:2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xb7c0bd);
 const modelRoot=new THREE.Group();modelRoot.scale.z=-1;scene.add(modelRoot);
 const camera=new THREE.PerspectiveCamera(65,1,.065,150);
 scene.add(new THREE.HemisphereLight(0xffffff,0x777768,1.5));
 const light=new THREE.DirectionalLight(0xfff4df,1.7);light.position.set(2,5,1);light.castShadow=true;const shadowSize=mobile?512:1024;light.shadow.mapSize.set(shadowSize,shadowSize);light.shadow.normalBias=.015;scene.add(light,light.target);
 const actors=new Map();let actor=null,room=null,disposed=false,lost=false,drag=null,suppressClick=false,selectedId=null,overheadPlan=null;
 const focus=new THREE.Vector3(),occlusionRay=new THREE.Raycaster(),faded=new Set();
 // Only the emergency near-overhead rear camera fades the objects directly
 // blocking the character. Normal camera modes and placement retain solids.
 const cutaway=target=>{
  const next=new Set();
  if(target&&room){
   const point=new THREE.Vector3(target.xMm/1000,target.yMm/1000,-target.zMm/1000),dir=point.clone().sub(camera.position),len=dir.length();
   if(len>.08){modelRoot.updateMatrixWorld(true);occlusionRay.set(camera.position,dir.normalize());occlusionRay.far=len-.04;for(const hit of occlusionRay.intersectObjects(room.group.children,true)){if(hit.object.material)next.add(hit.object);}}
  }
  for(const mesh of faded)if(!next.has(mesh)){mesh.material.transparent=false;mesh.material.opacity=1;mesh.material.depthWrite=true;mesh.material.needsUpdate=true;}
  for(const mesh of next)if(!faded.has(mesh)){mesh.material.transparent=true;mesh.material.opacity=.20;mesh.material.depthWrite=false;mesh.material.needsUpdate=true;}
  faded.clear();for(const mesh of next)faded.add(mesh);
 };
 const draw=()=>{if(!disposed&&!lost)renderer.render(scene,camera);};
 const frameOverhead=plan=>{const xs=plan.vertices.map(p=>p.xMm/1000),zs=plan.vertices.map(p=>-p.zMm/1000),x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2,w=Math.max(1,Math.max(...xs)-Math.min(...xs)),d=Math.max(1,Math.max(...zs)-Math.min(...zs)),tan=Math.tan(camera.fov*Math.PI/360),height=(plan.ceilingMm??2300)/1000+Math.max(w/(2*tan*camera.aspect),d/(2*tan))*1.14;camera.position.set(x,height,z);camera.up.set(0,0,-1);camera.scale.set(1,1,1);camera.lookAt(x,0,z);};

 const resize=()=>{if(disposed)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();if(overheadPlan)frameOverhead(overheadPlan);draw();};
 const observer=new ResizeObserver(resize);
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
 const select=e=>{if(suppressClick){suppressClick=false;return;}selectedId=pickSlot(e.clientX,e.clientY);onSelect(selectedId);};
 const canvas=renderer.domElement;canvas.style.touchAction='none';canvas.tabIndex=0;canvas.setAttribute('aria-label',host.classList.contains('experimental-three-walk')?'3D目線表示':'試験3D家具編集');if(host.classList.contains('experimental-three-walk'))canvas.tabIndex=-1;
 const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 const cast=e=>{const ndc=pointerNdc(canvas.getBoundingClientRect(),e.clientX,e.clientY);if(!ndc)return false;pointer.set(ndc.x,ndc.y);camera.updateMatrixWorld(true);ray.near=camera.near;ray.far=camera.far;ray.setFromCamera(pointer,camera);return true;};
 // First visible surface wins. Don't select a furniture item hidden behind a wall,
 // another object or a person. The emergency cutaway's translucent meshes are skipped.
 const pickSlot=(clientX,clientY)=>{
  if(!room||lost||disposed||!cast({clientX,clientY}))return null;
  modelRoot.updateMatrixWorld(true);for(const a of actors.values())a.group.updateMatrixWorld(true);
  const objects=[...room.group.children,...[...actors.values()].map(a=>a.group),...(actor?[actor.group]:[])];
  const hit=ray.intersectObjects(objects,true).find(h=>!faded.has(h.object));
  return hit?.object.userData.slotId??null;
 };
 const setSelectedSlot=id=>{
  if(!room||disposed||lost)return;
  for(const o of room.group.children)if(o.userData.slotId)o.material.emissive?.setHex(o.userData.slotId===id?0x345b50:0x000000);
  draw();
 };
 const down=e=>{if(e.button!==0||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};if(mode()==='select'&&room&&cast(e)){const hit=ray.intersectObjects(room.group.children,true)[0];const point=ray.ray.intersectPlane(floor,new THREE.Vector3());if(hit?.object.userData.slotId&&point){drag.slotId=hit.object.userData.slotId;drag.start=point;drag.end=point.clone();drag.meshes=room.group.children.filter(o=>o.userData.slotId===drag.slotId).map(o=>({o,x:o.position.x,z:o.position.z}));}}suppressClick=false;canvas.setPointerCapture(e.pointerId);};
 const move=e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;if(drag.slotId){if(!cast(e))return;const p=ray.ray.intersectPlane(floor,new THREE.Vector3());if(p){drag.end=p;for(const m of drag.meshes){m.o.position.x=m.x+p.x-drag.start.x;m.o.position.z=m.z-p.z+drag.start.z;}const issues=onPreview(drag.slotId,Math.round((p.x-drag.start.x)*1000),Math.round((drag.start.z-p.z)*1000));for(const m of drag.meshes){m.o.material.emissive?.setHex(issues.some(i=>i.severity==='BLOCK')?0x702020:issues.some(i=>i.severity==='UNKNOWN')?0x604000:0x000000);}draw();}return;}if(mode()!=='orbit')return;const offset=camera.position.clone().sub(focus),sphere=new THREE.Spherical().setFromVector3(offset);sphere.theta-=dx*.008;sphere.phi=Math.max(.12,Math.min(Math.PI*.48,sphere.phi+dy*.008));camera.position.copy(focus).add(new THREE.Vector3().setFromSpherical(sphere));camera.lookAt(focus);draw();};
 const up=e=>{if(drag?.id!==e.pointerId)return;const done=drag;suppressClick=done.moved;drag=null;for(const m of done.meshes??[]){m.o.position.x=m.x;m.o.position.z=m.z;m.o.material.emissive?.setHex(0x000000);}draw();if(e.type==='pointerup'&&done.moved&&done.slotId){onMove(done.slotId,Math.round((done.end.x-done.start.x)*1000),Math.round((done.start.z-done.end.z)*1000));}};
 const wheel=e=>{e.preventDefault();const offset=camera.position.clone().sub(focus),distance=offset.length();if(distance<.001)return;offset.setLength(Math.max(.5,Math.min(120,distance*Math.exp(Math.max(-100,Math.min(100,e.deltaY))*.005))));camera.position.copy(focus).add(offset);camera.lookAt(focus);draw();};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);canvas.addEventListener('wheel',wheel,{passive:false});
 const contextLost=e=>{e.preventDefault();lost=true;onUnavailable('webgl-context-lost');};
 renderer.domElement.addEventListener('click',select);renderer.domElement.addEventListener('webglcontextlost',contextLost);host.append(renderer.domElement);observer.observe(host);resize();
 return {pickSlot,setSelectedSlot,floorPosition(clientX,clientY){const r=canvas.getBoundingClientRect();if(lost||disposed||!r.width||!r.height||clientX<r.left||clientX>r.right||clientY<r.top||clientY>r.bottom)return null;if(!cast({clientX,clientY}))return null;const p=ray.ray.intersectPlane(floor,new THREE.Vector3());return p?{xMm:Math.round(p.x*1000),zMm:Math.round(-p.z*1000)}:null;},setRoom(plan,layout,colorFor,doorAngles){const next=createThreeRoom(THREE,plan,layout,colorFor,doorAngles);if(room){cutaway(null);modelRoot.remove(room.group);room.dispose();}room=next;modelRoot.add(room.group);modelRoot.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(room.group);if(!bounds.isEmpty())bounds.getCenter(focus);draw();return room.unknown;},setDoors(angles,redraw=true){room?.setDoors(angles);if(redraw)draw();},setOverhead(plan,redraw=true){cutaway(null);overheadPlan=plan;frameOverhead(plan);if(redraw)draw();},setCamera(model,redraw=true){overheadPlan=null;canvas.style.transform="";camera.scale.set(1,1,1);camera.up.set(0,1,0);const c=webglCamera(model);camera.up.set(c.up.x,c.up.y,c.up.z);camera.position.set(c.position.x,c.position.y,c.position.z);camera.lookAt(c.target.x,c.target.y,c.target.z);cutaway(model.cutawayTarget);if(redraw)draw();},setActors(models){const ids=new Set(models.map(m=>String(m.id)));for(const [id,a] of actors){if(!ids.has(id)){modelRoot.remove(a.group);a.dispose();actors.delete(id);}}for(const m of models){const id=String(m.id),key=m.body.heightMm+':'+m.body.widthMm;let a=actors.get(id);if(a&&a.key!==key){modelRoot.remove(a.group);a.dispose();actors.delete(id);a=null;}if(!a){a=createThreePerson(THREE,m.body);a.key=key;actors.set(id,a);modelRoot.add(a.group);}a.update(m);}draw();},setActor(model){if(!model){if(actor){modelRoot.remove(actor.group);actor.dispose();actor=null;}}else{const key=model.body.heightMm+':'+model.body.widthMm;if(actor&&actor.key!==key){modelRoot.remove(actor.group);actor.dispose();actor=null;}if(!actor){actor=createThreePerson(THREE,model.body);actor.key=key;modelRoot.add(actor.group);}actor.update(model);}draw();},rotateSelected(id,delta){if(id&&Number.isFinite(delta))onRotate(id,delta);},markIssues(issues){if(!room)return;for(const o of room.group.children){if(!o.userData.slotId)continue;const own=issuesForSlot(issues,o.userData.slotId);o.material.emissive?.setHex(own.some(i=>i.severity==='BLOCK')?0x702020:own.some(i=>i.severity==='UNKNOWN')?0x604000:0x000000);}draw();},getCamera(){return {position:camera.position.toArray(),quaternion:camera.quaternion.toArray()};},restoreCamera(saved){camera.position.fromArray(saved.position);camera.quaternion.fromArray(saved.quaternion);draw();},resize,dispose(){if(disposed)return;disposed=true;observer.disconnect();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('wheel',wheel);renderer.domElement.removeEventListener('click',select);renderer.domElement.removeEventListener('webglcontextlost',contextLost);room?.dispose();actor?.dispose();for(const a of actors.values())a.dispose();actors.clear();renderer.dispose();if(!lost)renderer.forceContextLoss?.();renderer.domElement.remove();}};
}
