// Dependency-free, small-room perspective preview. Near-plane clipping prevents
// projection singularities; painter sorting is suitable for simple abstract boxes,
// not a general-purpose occlusion/ray-tracing engine.
import { occupiedComponents, signedArea } from '../domain/geometry.js';

const V=(x,y,z)=>({x,y,z});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function cameraCoordinates(point, camera) {
  const x=point.x-camera.xMm,z=point.z-camera.zMm,y=point.y-camera.eyeMm;
  const s=Math.sin(camera.yaw),c=Math.cos(camera.yaw),p=Math.sin(camera.pitch||0),q=Math.cos(camera.pitch||0);
  const forward=x*s+z*c;
  return {x:x*c-z*s,y:y*q-forward*p,z:forward*q+y*p};
}
export function clipNear(vertices, near=65) {
  const result=[];
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i],b=vertices[(i+1)%vertices.length],inside=a.z>=near,next=b.z>=near;
    if(inside)result.push(a);
    if(inside!==next){const t=(near-a.z)/(b.z-a.z);result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:near});}
  }
  return result;
}
export function projectPerspective(point, focal=455) {
  return {x:425+focal*point.x/point.z,y:290-focal*point.y/point.z};
}
const cross=(a,b,c)=>(b.xMm-a.xMm)*(c.zMm-a.zMm)-(b.zMm-a.zMm)*(c.xMm-a.xMm);
function inTriangle(p,a,b,c){return cross(a,b,p)>=-0.0001&&cross(b,c,p)>=-0.0001&&cross(c,a,p)>=-0.0001;}
export function triangulateRoom(vertices) {
  const points=signedArea(vertices)>0?[...vertices]:[...vertices].reverse(),triangles=[];
  let guard=points.length*points.length;
  while(points.length>3&&guard-->0){
    const i=points.findIndex((b,j)=>{
      const a=points[(j+points.length-1)%points.length],c=points[(j+1)%points.length];
      return cross(a,b,c)>0.0001&&!points.some(p=>p!==a&&p!==b&&p!==c&&inTriangle(p,a,b,c));
    });
    if(i<0)break;
    triangles.push([points[(i+points.length-1)%points.length],points[i],points[(i+1)%points.length]]);points.splice(i,1);
  }
  if(points.length===3)triangles.push(points);
  // No incorrect fan fill for malformed or self-intersecting concave geometry.
  return triangles.length===vertices.length-2?triangles:[];
}
function shade(hex,factor){
  if(!/^#[0-9a-fA-F]{6}$/.test(hex))hex='#a87954';
  return '#'+[1,3,5].map(i=>Math.round(clamp(parseInt(hex.slice(i,i+2),16)*factor,0,255)).toString(16).padStart(2,'0')).join('');
}
export function componentBox(component){
  const d=component.dimensions||{},p=component.slot.pose;
  const w=d.widthMm>0?d.widthMm:400,dep=d.depthMm>0?d.depthMm:400,h=d.heightMm>0?d.heightMm:500,y=component.yMm||0;
  const a=((p.yawMilliDeg||0)/1000)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const bottom=[[-w/2,-dep/2],[w/2,-dep/2],[w/2,dep/2],[-w/2,dep/2]].map(([x,z])=>V(p.xMm+x*c+z*s,y,p.zMm-x*s+z*c));
  return {bottom,top:bottom.map(v=>V(v.x,v.y+h,v.z))};
}
export function roomWallFaces(plan,ceiling){
  const faces=[],vs=plan.vertices;
  for(let i=0;i<vs.length;i++){
    const a=vs[i],b=vs[(i+1)%vs.length],length=Math.hypot(b.xMm-a.xMm,b.zMm-a.zMm);if(length<=0)continue;
    const wall=plan.walls?.[i],at=(d,y)=>V(a.xMm+(b.xMm-a.xMm)*d/length,y,a.zMm+(b.zMm-a.zMm)*d/length);
    const add=(start,end,lo,hi)=>{if(end>start&&hi>lo)faces.push([at(start,lo),at(end,lo),at(end,hi),at(start,hi)]);};
    const openings=(plan.openings||[]).filter(x=>x.wallId===wall?.id).map(x=>({start:clamp(x.offsetMm,0,length),end:clamp(x.offsetMm+x.widthMm,0,length),lo:clamp(x.bottomMm||0,0,ceiling),hi:clamp(x.topMm||0,0,ceiling)})).sort((a,b)=>a.start-b.start);
    let cursor=0;
    for(const o of openings){add(cursor,o.start,0,ceiling);add(o.start,o.end,0,o.lo);add(o.start,o.end,o.hi,ceiling);cursor=Math.max(cursor,o.end);}
    add(cursor,length,0,ceiling);
  }
  return faces;
}
export function perspectiveMarkup(plan,layout,person,colorFor,focal=455){
  const ceiling=plan.ceilingMm||2300,faces=[];
  const vs=plan.vertices, orientation=Math.sign(signedArea(vs)),convex=vs.every((v,i)=>cross(v,vs[(i+1)%vs.length],vs[(i+2)%vs.length])*orientation>=-0.0001);
  const add=(points,fill,kind='wall')=>{const clip=clipNear(points.map(v=>cameraCoordinates(v,person)));if(clip.length<3)return;const ps=clip.map(p=>projectPerspective(p,focal));faces.push({depth:clip.reduce((n,p)=>n+p.z,0)/clip.length,fill,kind,points:ps.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')});};
  const triangles=triangulateRoom(plan.vertices);
  for(const t of triangles){add(t.map(v=>V(v.xMm,0,v.zMm)),'#d7dace','floor');add(t.map(v=>V(v.xMm,ceiling,v.zMm)),'#e9e8df','ceiling');}
  for(const face of roomWallFaces(plan,ceiling)){
    const a=face[0],b=face[1],angle=Math.atan2(b.z-a.z,b.x-a.x);
    add(face,Math.abs(Math.cos(angle))>.65?'#e4dfd2':'#d6d9cd','wall');
  }
  for(const slot of layout.slots||[])for(const component of occupiedComponents(slot)){
    const {bottom,top}=componentBox(component),color=colorFor(slot.type,slot.appearance);
    // Each box face is shown only from its outward side. This avoids a far face
    // being painted over the nearer face when polygons cross the near plane.
    if(person.eyeMm>top[0].y)add(top,shade(color,1.14),'furniture');
    if(person.eyeMm<bottom[0].y)add(bottom,shade(color,.7),'furniture');
    for(let i=0;i<4;i++){
      const next=(i+1)%4,a=bottom[i],b=bottom[next];
      const outward=(b.z-a.z)*(person.xMm-a.x)-(b.x-a.x)*(person.zMm-a.z);
      if(outward>0)add([a,b,top[next],top[i]],shade(color,i%2===0?.86:.72),'furniture');
    }
  }
  // Floor and ceiling are planar surfaces; draw behind room-facing objects.
  // Sort remaining faces back-to-front. Near-clipped polygons remain bounded by viewport.
  // In a convex room every object inside the room is in front of the boundary
  // wall along any viewing ray. For concave rooms keep depth ordering of walls
  // and furniture; this remains an approximate painter, not a depth buffer.
  const layer=f=>f.kind==='floor'||f.kind==='ceiling'?0:convex&&f.kind==='wall'?1:2;
  const order=faces.sort((a,b)=>layer(a)-layer(b)||b.depth-a.depth);
  const art=order.map(f=>`<polygon class="walk-face walk-${f.kind}" points="${f.points}" fill="${f.fill}" stroke="${f.kind==='furniture'?'#ffffff66':f.kind==='wall'?'#bfc3b8':f.fill}" stroke-width="0.7"/>`).join('');
  return `<svg class="room-canvas walkthrough-svg" viewBox="0 0 850 580" preserveAspectRatio="xMidYMid slice" role="img" aria-label="人物目線の簡易3Dウォークスルー"><rect width="850" height="580" fill="#b7c0bd"/>${art}<g stroke="#fff" opacity=".8"><path d="M417 290h16 M425 282v16"/></g></svg>`;
}
