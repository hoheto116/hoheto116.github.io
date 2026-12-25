import {lyingRig} from '../domain/lying-motion.js';
import {gaitPose} from '../domain/gait-pose.js';
export function createThreePerson(THREE,body){
 const h=body.heightMm/1000,w=body.widthMm/1000;
 const group=new THREE.Group(),rig=new THREE.Group(),limbs=[];group.add(rig);
 const skin=new THREE.MeshStandardMaterial({color:0xc99b78}),shirt=new THREE.MeshStandardMaterial({color:0x526b85}),pants=new THREE.MeshStandardMaterial({color:0x35404a});
 const eyes=new THREE.MeshStandardMaterial({color:0x40352c});
 const mesh=(parent,g,m,x,y,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;};
 const joint=(parent,x,y)=>{const g=new THREE.Group();g.position.set(x,y,0);parent.add(g);return g;};
 mesh(rig,new THREE.BoxGeometry(w*.72,h*.29,w*.42),shirt,0,h*.64);
 mesh(rig,new THREE.SphereGeometry(h*.067,16,12),skin,0,h*.92);
 for(const side of [-1,1])mesh(rig,new THREE.SphereGeometry(h*.007,8,6),eyes,side*h*.019,h*.938,h*.061);
 for(const side of [-1,1]){
  const hip=joint(rig,side*w*.19,h*.48),knee=joint(hip,0,-h*.22);
  mesh(hip,new THREE.CylinderGeometry(w*.14,w*.12,h*.22,10),pants,0,-h*.11);
  mesh(knee,new THREE.CylinderGeometry(w*.11,w*.09,h*.22,10),pants,0,-h*.11);
  mesh(knee,new THREE.BoxGeometry(w*.22,h*.04,w*.43),pants,0,-h*.22,w*.09);
  const shoulder=joint(rig,side*w*.44,h*.76),elbow=joint(shoulder,0,-h*.15);
  mesh(shoulder,new THREE.CylinderGeometry(w*.09,w*.08,h*.15,10),shirt,0,-h*.075);
  mesh(elbow,new THREE.CylinderGeometry(w*.075,w*.06,h*.15,10),skin,0,-h*.075);
  limbs.push({hip,knee,shoulder,elbow});
 }
 let last=null,distance=0;
 return {group,update(model){const step=last?Math.hypot(model.xMm-last.xMm,model.zMm-last.zMm):0;distance+=step;last={xMm:model.xMm,zMm:model.zMm};const climbing=model.pose?.kind==='climb',lying=model.pose&&model.pose.kind!=='sit'&&!climbing,sitting=model.pose?.kind==='sit';group.position.set(model.xMm/1000,(model.pose?.supportY||0)/1000+(lying?lyingRig(body,model.pose).height/1000:sitting?-h*.48:0),model.zMm/1000);rig.position.set(0,lying?-h*.5:0,0);rig.scale.set(1,climbing?model.pose.visualScale||1:1,1);group.rotation.set(0,model.pose?.yaw??model.yaw??0,0);if(lying){group.rotateX(-Math.PI/2);group.rotateY(model.pose.roll||0);}const pose=gaitPose(body.heightMm,distance,step>0&&!model.pose);if(sitting)for(const p of pose){p.hip=-Math.PI/2;p.knee=Math.PI/2;}if(climbing)pose.forEach((p,i)=>{const phase=Math.sin((model.pose.climbPhase||0)*Math.PI+i*Math.PI);p.hip=-.45-.3*phase;p.knee=.65+.3*phase;p.shoulder=-2.15+.45*phase;p.elbow=-.65;});limbs.forEach((l,i)=>{for(const k of ['hip','knee','shoulder','elbow'])l[k].rotation.x=pose[i][k];});},dispose(){group.traverse(o=>o.geometry?.dispose());skin.dispose();shirt.dispose();pants.dispose();eyes.dispose();}};
}
