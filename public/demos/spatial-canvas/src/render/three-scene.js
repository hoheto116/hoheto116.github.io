import {buildSceneModel} from './scene-model.js';
// Inject Three.js so domain tests and the SVG fallback need no WebGL dependency.
export function createThreeRoom(THREE,plan,layout,colorFor=()=>0xa87954){
 const model=buildSceneModel(plan,layout),group=new THREE.Group();
 const surface=(points,color)=>{const g=new THREE.BufferGeometry();const vertices=[];for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]])vertices.push(p.x,p.y,p.z);g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));};
 for(const f of model.floors){const mesh=surface(f,0xd7dace);mesh.receiveShadow=true;group.add(mesh);}
 for(const w of model.walls){const mesh=surface(w,0xe4dfd2);mesh.receiveShadow=true;group.add(mesh);}
 for(const f of model.furniture){const mesh=new THREE.Mesh(new THREE.BoxGeometry(f.size.x,f.size.y,f.size.z),new THREE.MeshStandardMaterial({color:colorFor(f.type,f.appearance),roughness:.85}));mesh.position.set(f.position.x,f.position.y,f.position.z);mesh.rotation.y=f.yaw;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.slotId=f.slotId;mesh.userData.componentId=f.componentId;group.add(mesh);}
 return {group,unknown:model.unknown,dispose(){group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});group.clear();}};
}
