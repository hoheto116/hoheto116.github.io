import {doorFrames,doorLeaf} from '../domain/door-swing.js';
import {buildSceneModel} from './scene-model.js';

// Visual proxies only: the original occupiedComponents remain authoritative
// for collision, product dimensions and the placement editor.
export function furnitureVisualParts(f){
 const {x:w,y:h,z:d}=f.size,parts=[];
 const add=(name,x,y,z,width,height,depth,finish='body')=>parts.push({name,x,y,z,width,height,depth,finish});
 if(f.type==='desk'&&f.componentId===f.slotId){
  const slab=Math.min(.045,h*.12),leg=Math.min(.06,w*.13,d*.13),inset=leg/2+Math.min(.025,w*.04,d*.04);
  add('top',0,h/2-slab/2,0,w,slab,d);
  for(const x of [-1,1])for(const z of [-1,1])add('leg',x*(w/2-inset),-slab/2,z*(d/2-inset),leg,h-slab,leg,'frame');
 }else if(f.type==='bed'&&f.componentId===f.slotId){
  // Head at the negative end of the longest axis. The mattress, bedding and
  // pillow share the declared top height, never extend the collision envelope.
  const longZ=d>=w,long=longZ?d:w,wide=longZ?w:d;
  const part=(name,x,y,z,width,height,depth,finish)=>longZ?add(name,x,y,z,width,height,depth,finish):add(name,z,y,x,depth,height,width,finish);
  const foot=h*.18,base=h*.30,mattress=h*.36,linen=h-foot-base-mattress;
  const leg=Math.min(.075,wide*.12,long*.12);
  for(const x of [-1,1])for(const z of [-1,1])part('foot',x*(wide*.42-leg/2),-h/2+foot/2,z*(long*.44-leg/2),leg,foot,leg,'frame');
  part('base',0,-h/2+foot+base/2,0,wide,base,long,'frame');
  part('mattress',0,-h/2+foot+base+mattress/2,0,wide*.97,mattress,long*.98,'mattress');
  part('duvet',0,h/2-linen/2,long*.12,wide*.96,linen,long*.73,'body');
  const pillows=wide>=1.15?2:1;
  for(let i=0;i<pillows;i++)part('pillow',(i-(pillows-1)/2)*wide*.44,h/2-linen/2,-long*.35,wide*(pillows===2?.4:.66),linen,long*.21,'pillow');
 }else add(f.componentId===f.slotId?'body':f.componentId.split(':')[1],0,0,0,w,h,d,f.componentId.includes(':leg:')?'frame':'body');
 return parts;
}
// Inject Three.js so domain tests and the SVG fallback need no WebGL dependency.
export function createThreeRoom(THREE,plan,layout,colorFor=()=>0xa87954,doorAngles={}){
 const model=buildSceneModel(plan,layout),group=new THREE.Group();
 const surface=(points,color)=>{const g=new THREE.BufferGeometry();const vertices=[];for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]])vertices.push(p.x,p.y,p.z);g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));};
 for(const f of model.floors){const mesh=surface(f,0xd7dace);mesh.receiveShadow=true;group.add(mesh);}
 for(const w of model.walls){const mesh=surface(w,0xe4dfd2);mesh.receiveShadow=true;group.add(mesh);}
 for(const f of model.furniture){
  const color=new THREE.Color(colorFor(f.type,f.appearance)),c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  for(const p of furnitureVisualParts(f)){
   const finish=p.finish==='frame'?color.clone().multiplyScalar(.56):p.finish==='mattress'?new THREE.Color(0xf5f0e5):p.finish==='pillow'?new THREE.Color(0xfffbf3):color.clone();
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(p.width,p.height,p.depth),new THREE.MeshStandardMaterial({color:finish,roughness:p.finish==='frame'?.72:.88}));
   mesh.position.set(f.position.x+p.x*c+p.z*s,f.position.y+p.y,f.position.z-p.x*s+p.z*c);
   mesh.rotation.y=f.yaw;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.slotId=f.slotId;mesh.userData.componentId=f.componentId;mesh.userData.visualPart=p.name;group.add(mesh);
  }
 }
 const doors=doorFrames(plan).map(frame=>{
  const leaf=doorLeaf(frame,0),d=leaf.dimensions;
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(d.widthMm/1000,d.heightMm/1000,d.depthMm/1000),new THREE.MeshStandardMaterial({color:0xad9276,roughness:.77}));
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.doorId=frame.id;
  group.add(mesh);return {frame,mesh};
 });
 const setDoors=angles=>{for(const {frame,mesh} of doors){const leaf=doorLeaf(frame,angles[frame.id]||0),p=leaf.pose;mesh.position.set(p.xMm/1000,(p.yMm+frame.heightMm/2)/1000,p.zMm/1000);mesh.rotation.y=p.yawMilliDeg*Math.PI/180000;}};
 setDoors(doorAngles);
 return {group,unknown:model.unknown,setDoors,dispose(){group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});group.clear();}};
}
