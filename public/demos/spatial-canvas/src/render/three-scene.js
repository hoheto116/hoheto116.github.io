import {doorFrames,doorLeaf} from '../domain/door-swing.js';
import {buildSceneModel} from './scene-model.js';

// Visual proxies only: the original occupiedComponents remain authoritative
// for collision, product dimensions and the placement editor.
export function furnitureVisualParts(f){
 const {x:w,y:h,z:d}=f.size,parts=[];
 const add=(name,x,y,z,width,height,depth,finish='body',shape='box')=>parts.push({name,x,y,z,width,height,depth,finish,shape});
 const cornerMain=f.componentId.endsWith(':corner-main'),cornerReturn=f.componentId.endsWith(':corner-return');
 const whole=f.componentId===f.slotId||cornerMain||cornerReturn;
 const slab=(name,y,height,finish='body')=>add(name,0,y,0,w,height,d,finish);
 const legs=(top,thickness,finish='frame')=>{
  const leg=Math.min(.06,w*.13,d*.13),height=top-thickness;
  for(const x of [-1,1])for(const z of [-1,1])add('leg',x*(w*.43-leg/2),-h/2+height/2,z*(d*.43-leg/2),leg,height,leg,finish);
 };
 const front=(name,x,y,width,height,finish='body')=>add(name,x,y,d*.47,width,height,d*.04,finish);
 if(['desk','diningTable','lowTable'].includes(f.type)&&whole){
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
 }else if(cornerReturn&&f.type==='sofa'){
  const feet=h*.09,base=h*.24,cushion=h*.23;
  legs(feet,0);
  add('chaise base',0,-h/2+feet+base/2,0,w*.96,base,d,'frame');
  add('chaise cushion',0,-h/2+feet+base+cushion/2,0,w*.93,cushion,d*.98,'cushion');
 }else if(whole&&['sofa','armchair'].includes(f.type)){
  // Cushion seams, arms and back; visual only (the whole footprint remains occupied).
  const arm=Math.min(.12,w*.13),back=d*.19,base=h*.24,feet=h*.09,cushion=h*.23;
  legs(feet,0);
  add('base',0,-h/2+feet+base/2,0,w*.94,base,d*.94,'frame');
  add('back',0,h*.06,-d/2+back/2,w,h*.88,back,'body');
  for(const side of [-1,1])if(!cornerMain||side!==(f.modelKey?.endsWith(':left')?-1:1))add('arm',side*(w/2-arm/2),-h*.045,d*.025,arm,h*.66,d*.9,'body');
  const seats=f.type==='sofa'?({two:2,three:3,four:4}[f.modelKey?.split(':')[1]]||Math.max(2,Math.min(4,Math.round(w/.72)))):1,span=w-2*arm;
  for(let i=0;i<seats;i++)add('seat cushion',(i-(seats-1)/2)*span/seats,-h/2+feet+base+cushion/2,d*.07,span/seats*.97,cushion,d*.76,'cushion');
 }else if(whole&&f.type==='bookshelf'){
  const side=Math.min(.035,w*.10),board=Math.min(.035,h*.09),rows=Math.max(2,Math.min(5,Math.floor(h/.34)));
  for(const x of [-1,1])add('side',x*(w/2-side/2),0,0,side,h,d,'frame');
  add('back',0,0,-d*.47,w-2*side,h,d*.06,'frame');
  for(let i=0;i<=rows;i++)add('shelf',0,-h/2+board/2+i*(h-board)/rows,0,w-2*side,board,d,'body');
  for(let i=0;i<rows;i++){
   const space=(h-board)/rows,bookWidth=(w-2*side)*.11;
   for(let j=0;j<4;j++){
    const bookHeight=space*(.55+(i+j)%3*.1);
    add('book',-w/2+side+bookWidth*(.85+j*1.3),-h/2+board+i*space+bookHeight/2,d*.08,bookWidth,bookHeight,d*.58,['book-green','book-cream','book-rust'][(i+j)%3]);
   }
  }
 }else if(whole&&['cabinet','tvStand','wardrobe','dresser','refrigerator'].includes(f.type)){
  const isFridge=f.type==='refrigerator',drawers=f.type==='dresser',tv=f.type==='tvStand';
  add('case',0,0,-d*.025,w,h,d*.95,'body');
  if(drawers){
   for(let row=0;row<4;row++){const y=h*(.375-row*.25);front('drawer',0,y,w*.96,h*.23,'panel');add('handle',0,y,d*.493,w*.25,h*.035,d*.012,'hardware');}
  }else if(isFridge){
   front('freezer',0,h*.32,w*.95,h*.32,'panel');front('door',0,-h*.175,w*.95,h*.64,'panel');
   add('handle',w*.34,h*.27,d*.493,w*.035,h*.15,d*.012,'hardware');add('handle',w*.34,-h*.035,d*.493,w*.035,h*.25,d*.012,'hardware');
  }else{
   for(const side of [-1,1]){
    front('door',side*w*.25,0,w*.475,h*.94,'panel');
    add('handle',side*w*.062,h*.025,d*.493,w*.025,h*.18,d*.012,'hardware');
   }
   if(tv)slab('edge',h*.47,h*.06,'frame');
  }
 }else if(whole&&f.type==='washingMachine'){
  add('case',0,0,-d*.03,w,h,d*.94);
  front('controls',0,h*.35,w*.94,h*.20,'panel');
  const diameter=Math.min(w*.68,h*.57);
  add('drum ring',0,-h*.09,d*.472,diameter,diameter,d*.055,'hardware','cylinderZ');
  add('door glass',0,-h*.09,d*.496,diameter*.78,diameter*.78,d*.008,'glass','cylinderZ');
  for(let i=0;i<3;i++)add('control',w*(.18+i*.10),h*.35,d*.493,w*.055,h*.045,d*.012,'hardware');
 }else if(whole&&f.type==='floorLamp'){
  const base=h*.045,pole=Math.min(w,d)*.10,shade=h*.25;
  add('base',0,-h/2+base/2,0,w,base,d,'frame','cylinderY');
  add('pole',0,-shade/2+base/2,0,pole,h-shade-base,pole,'hardware','cylinderY');
  add('shade',0,h/2-shade/2,0,w,shade,d,'pillow','cylinderY');
 }else if(whole&&f.type==='television'){
  add('stand',0,-h*.46,0,w*.68,h*.08,d,'hardware');
  add('stem',0,-h*.33,0,w*.09,h*.18,d*.12,'frame');
  add('screen housing',0,h*.11,0,w,h*.78,d*.14,'frame');
  add('screen',0,h*.11,d*.074,w*.96,h*.73,d*.008,'glass');
 }else if(whole&&f.type==='arrivalBag'){
  add('bag body',0,-h*.04,0,w,h*.92,d,'body');
  add('front pocket',0,-h*.19,d*.44,w*.8,h*.38,d*.14,'panel');
  add('handle',0,h*.46,0,w*.34,h*.08,d*.22,'hardware');
 }else if(whole&&f.type==='rug'){
  slab('woven base',0,h);
  const edge=Math.min(w,d)*.024;
  for(const x of [-1,1])add('border',x*(w/2-edge/2),h*.40,0,edge,h*.20,d,'panel');
  for(const z of [-1,1])add('border',0,h*.40,z*(d/2-edge/2),w,h*.20,edge,'panel');
 }else if(f.type==='loftBed'&&f.componentId.endsWith(':ladder')){
  const rail=Math.min(.055,w*.45,d*.12),rung=Math.min(.045,h*.085),steps=Math.max(3,Math.round(h/.25));
  for(const side of [-1,1])add('ladder rail',0,0,side*(d/2-rail/2),w*.85,h,rail,'frame');
  for(let i=1;i<=steps;i++)add('ladder rung',0,-h/2+i*h/(steps+1),0,w*.75,rung,d-rail,'frame');
 }else if(f.type==='loftBed'&&f.componentId.endsWith(':deck')){
  add('deck',0,-h*.15,0,w,h*.7,d,'frame');
  add('mattress',0,h*.30,0,w*.94,h*.2,d*.94,'mattress');
  add('pillow',-w*.34,h*.45,0,w*.22,h*.1,d*.65,'pillow');
 }else add(f.componentId===f.slotId?'body':f.componentId.split(':')[1],0,0,0,w,h,d,f.componentId.includes(':leg:')?'frame':'body');
 return parts;
}
// Inject Three.js so domain tests and the SVG fallback need no WebGL dependency.
export function createThreeRoom(THREE,plan,layout,colorFor=()=>0xa87954,doorAngles={}){
 const model=buildSceneModel(plan,layout),group=new THREE.Group();
 const surface=(points,color)=>{const g=new THREE.BufferGeometry();const vertices=[];for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]])vertices.push(p.x,p.y,p.z);g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));};
 for(const f of model.floors){const mesh=surface(f,0xd7dace);mesh.receiveShadow=true;group.add(mesh);}
 for(const w of model.walls){const mesh=surface(w,0xe4dfd2);mesh.receiveShadow=true;group.add(mesh);}
 for(const f of model.fixtures){
  const pane=surface(f.points,f.kind==='window'?0xa9cbd6:0xfaf7ee);group.add(pane);
  const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(f.points.map(v=>new THREE.Vector3(v.x,v.y,v.z))),new THREE.LineBasicMaterial({color:f.kind==='window'?0x557582:0x77776e}));group.add(line);
  if(f.kind==='window'){const mid=(a,b)=>new THREE.Vector3((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([mid(f.points[0],f.points[1]),mid(f.points[2],f.points[3])]),new THREE.LineBasicMaterial({color:0x557582})));} 
 }
 for(const f of model.furniture){
  const color=new THREE.Color(colorFor(f.type,f.appearance)),c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  for(const p of furnitureVisualParts(f)){
   const finish=({mattress:0xf5f0e5,pillow:0xfffbf3,hardware:0x555b56,glass:0x263a42,'book-green':0x82978a,'book-cream':0xc7bba0,'book-rust':0x986b55})[p.finish];
   const tint=finish!==undefined?new THREE.Color(finish):color.clone().multiplyScalar(p.finish==='frame'?.64:p.finish==='panel'?.9:p.finish==='cushion'?1.09:1);
   const material=f.appearance?.material,metal=p.finish==='hardware'||(material==='metal'&&['body','panel','frame'].includes(p.finish));
   const roughness=p.finish==='glass'?.27:metal?.48:material==='fabric'?.96:material==='wood'?.78:.82;
   let geometry;
   if(p.shape==='cylinderY'){
    geometry=new THREE.CylinderGeometry(.5,.5,p.height,20);geometry.scale(p.width,1,p.depth);
   }else if(p.shape==='cylinderZ'){
    geometry=new THREE.CylinderGeometry(.5,.5,p.depth,24);geometry.rotateX(Math.PI/2);geometry.scale(p.width,p.height,1);
   }else geometry=new THREE.BoxGeometry(p.width,p.height,p.depth);
   const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:tint,roughness,metalness:metal?.38:0}));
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
