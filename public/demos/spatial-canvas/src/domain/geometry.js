import {cornerSections} from './furniture-catalog.js';
export const EPSILON_MM = 0.001;

const cross = (a, b, c) => (b.xMm - a.xMm) * (c.zMm - a.zMm) - (b.zMm - a.zMm) * (c.xMm - a.xMm);
const onSegment = (a, b, p, epsilon = EPSILON_MM) => Math.abs(cross(a, b, p)) <= epsilon && p.xMm >= Math.min(a.xMm, b.xMm) - epsilon && p.xMm <= Math.max(a.xMm, b.xMm) + epsilon && p.zMm >= Math.min(a.zMm, b.zMm) - epsilon && p.zMm <= Math.max(a.zMm, b.zMm) + epsilon;

export function segmentsIntersect(a, b, c, d, epsilon = EPSILON_MM) {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) && ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) return true;
  return onSegment(a, b, c, epsilon) || onSegment(a, b, d, epsilon) || onSegment(c, d, a, epsilon) || onSegment(c, d, b, epsilon);
}

export function signedArea(vertices) {
  return vertices.reduce((sum, p, i) => {
    const q = vertices[(i + 1) % vertices.length];
    return sum + p.xMm * q.zMm - q.xMm * p.zMm;
  }, 0) / 2;
}

export function validateFloorPlan(plan) {
  const errors = [];
  const vertices = plan?.vertices || [];
  if (vertices.length < 3) errors.push('輪郭には3点以上必要です');
  if (vertices.some((p) => !Number.isInteger(p.xMm) || !Number.isInteger(p.zMm))) errors.push('頂点座標は整数mmで入力してください');
  if (new Set(vertices.map((p) => p.id)).size !== vertices.length) errors.push('頂点IDが重複しています');
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    if (a && b && Math.hypot(a.xMm - b.xMm, a.zMm - b.zMm) <= EPSILON_MM) errors.push(`辺${i + 1}の長さがゼロです`);
  }
  if (vertices.length >= 3 && vertices.every((p) => Number.isFinite(p.xMm) && Number.isFinite(p.zMm))) {
    if (Math.abs(signedArea(vertices)) <= EPSILON_MM) errors.push('輪郭の面積がゼロです');
    for (let i = 0; i < vertices.length; i++) {
      for (let j = i + 1; j < vertices.length; j++) {
        if (j === i || j === (i + 1) % vertices.length || i === (j + 1) % vertices.length) continue;
        if (segmentsIntersect(vertices[i], vertices[(i + 1) % vertices.length], vertices[j], vertices[(j + 1) % vertices.length])) errors.push(`辺${i + 1}と辺${j + 1}が交差しています`);
      }
    }
  }
  const openings = plan?.openings || [];
  for (const opening of [...openings,...(plan.outlets||[])]) {
    const wall = plan.walls?.find((item) => item.id === opening.wallId);
    const a = vertices.find((p) => p.id === wall?.startVertexId), b = vertices.find((p) => p.id === wall?.endVertexId);
    if (!wall || !a || !b || !Number.isFinite(opening.widthMm) || opening.widthMm <= 0 || !Number.isFinite(opening.offsetMm) || opening.offsetMm < 0 || opening.offsetMm + opening.widthMm > Math.hypot(b.xMm - a.xMm, b.zMm - a.zMm) + EPSILON_MM) errors.push(`開口 ${opening.id} が壁の範囲外です`);
    if (Number.isFinite(plan.ceilingMm) && Number.isFinite(opening.topMm) && opening.topMm > plan.ceilingMm) errors.push(`開口 ${opening.id} が天井高を超えています`);
  }
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    const a = openings[i], b = openings[j];
    if (a.wallId === b.wallId && a.offsetMm < b.offsetMm + b.widthMm - EPSILON_MM && b.offsetMm < a.offsetMm + a.widthMm - EPSILON_MM) errors.push(`開口 ${a.id} と ${b.id} が重複しています`);
  }
  return { valid: errors.length === 0, errors };
}

export function normalizeFloorPlan(plan) {
  const copy = structuredClone(plan);
  const reversed = signedArea(copy.vertices) < 0;
  const priorWalls = copy.walls || [];
  if (reversed) copy.vertices.reverse();
  copy.walls = copy.vertices.map((vertex, i) => {
    const next = copy.vertices[(i + 1) % copy.vertices.length];
    const same = priorWalls.find((wall) => wall.startVertexId === vertex.id && wall.endVertexId === next.id);
    const opposite = priorWalls.find((wall) => wall.startVertexId === next.id && wall.endVertexId === vertex.id);
    const previous = same || opposite;
    return { id: previous?.id || `w${i}`, startVertexId: vertex.id, endVertexId: next.id };
  });
  if (reversed && priorWalls.length) for (const opening of [...(copy.openings||[]),...(copy.outlets||[])]) {
    const previous = priorWalls.find((wall) => wall.id === opening.wallId);
    if (!previous) continue;
    const replacement = copy.walls.find((wall) => wall.startVertexId === previous.endVertexId && wall.endVertexId === previous.startVertexId);
    if (!replacement) continue;
    const a = copy.vertices.find((point) => point.id === replacement.startVertexId), b = copy.vertices.find((point) => point.id === replacement.endVertexId);
    const length = Math.hypot(b.xMm - a.xMm, b.zMm - a.zMm);
    opening.offsetMm = length - opening.offsetMm - opening.widthMm;
    if (opening.hinge === 'start') opening.hinge = 'end'; else if (opening.hinge === 'end') opening.hinge = 'start';
    opening.wallId = replacement.id;
  }
  return copy;
}

export function pointInPolygon(point, vertices) {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[j], b = vertices[i];
    if (onSegment(a, b, point)) return true;
    const crosses = (a.zMm > point.zMm) !== (b.zMm > point.zMm) && point.xMm < ((b.xMm - a.xMm) * (point.zMm - a.zMm)) / (b.zMm - a.zMm) + a.xMm;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function footprintCorners(slot) {
  const dims = slot.dimensions || {};
  const width = dims.widthMm || 0, depth = dims.depthMm || 0;
  const angle = ((slot.pose?.yawMilliDeg || 0) / 1000) * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]].map(([x, z]) => ({ xMm: slot.pose.xMm + x * c + z * s, zMm: slot.pose.zMm - x * s + z * c }));
}

const measured = d => [d?.widthMm,d?.depthMm,d?.heightMm].every(n=>Number.isFinite(n)&&n>0);
export function floorCovering(slot) {
  return slot.type==='rug' && measured(slot.dimensions) && slot.dimensions.heightMm<=25 && Math.abs(slot.pose.yMm)<=EPSILON_MM;
}
// Abstract four-legged models only. Product dimensions alone do not prove the
// geometry of an apron, pedestal, armrests or legs.
export function openFurniture(slot) {
  const d=slot.dimensions;
  if(cornerSections(slot).length||!measured(d)||slot.dimensionSource==='product'||Math.abs(slot.pose.yMm)>EPSILON_MM)return false;
  return slot.type==='desk'&&d.widthMm>=600&&d.depthMm>=400&&d.heightMm>=500&&d.heightMm<=1100
    ||slot.type==='chair'&&d.widthMm>=350&&d.depthMm>=350&&d.heightMm>=600&&d.heightMm<=1200;
}
export function seatHeight(slot){return Math.round(slot.dimensions.heightMm*.52);}
function furnitureParts(slot){
  const d=slot.dimensions, a=(slot.pose.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(a),s=Math.sin(a),parts=[];
  const add=(id,x,z,y,w,dep,h)=>parts.push({id:slot.id+':'+id,slot:{...slot,pose:{...slot.pose,xMm:slot.pose.xMm+x*c+z*s,zMm:slot.pose.zMm-x*s+z*c}},yMm:slot.pose.yMm+y,dimensions:{widthMm:w,depthMm:dep,heightMm:h}});
  const leg=Math.min(65,Math.round(Math.min(d.widthMm,d.depthMm)*.10)), top=slot.type==='desk'?d.heightMm:seatHeight(slot);
  const slab=Math.min(45,Math.round(top*.07)), inset=leg/2+12;
  for(const x of [-1,1])for(const z of [-1,1])add('leg:'+x+':'+z,x*(d.widthMm/2-inset),z*(d.depthMm/2-inset),0,leg,leg,top-slab);
  add('surface',0,0,top-slab,d.widthMm,d.depthMm,slab);
  if(slot.type==='chair')add('back',0,-d.depthMm/2+leg/2,top,d.widthMm,leg,d.heightMm-top);
  return parts;
}
export function occupiedComponents(slot) {
  const d = slot.dimensions || {};
  const sections=cornerSections(slot);
  if(sections.length){
    const a=(slot.pose.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(a),s=Math.sin(a);
    return sections.map(({id,x,z,...dimensions})=>({id:slot.id+':'+id,slot:{...slot,pose:{...slot.pose,xMm:slot.pose.xMm+x*c+z*s,zMm:slot.pose.zMm-x*s+z*c}},yMm:slot.pose.yMm,dimensions}));
  }
  if(openFurniture(slot))return furnitureParts(slot);
  if (slot.type !== 'loftBed' || ![d.widthMm, d.depthMm, d.heightMm].every((n) => Number.isFinite(n) && n > 0)) {
    return [{ id: slot.id, slot, yMm: slot.pose.yMm, dimensions: d }];
  }
  const post = Math.min(70, Math.round(Math.min(d.widthMm, d.depthMm) * 0.08));
  const level = Math.max(post * 2, Math.round(d.heightMm * 0.66));
  const deckHeight = Math.min(120, Math.round(d.heightMm * 0.08));
  const angle = ((slot.pose.yawMilliDeg || 0) / 1000) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const worldOffset = (x, z) => ({ xMm: slot.pose.xMm + x * c + z * s, zMm: slot.pose.zMm - x * s + z * c });
  const components = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const offset = worldOffset(x * (d.widthMm / 2 - post / 2), z * (d.depthMm / 2 - post / 2)); components.push({ id: `${slot.id}:post:${x}:${z}`, slot: { ...slot, pose: { ...slot.pose, ...offset } }, yMm: slot.pose.yMm, dimensions: { widthMm: post, depthMm: post, heightMm: d.heightMm } }); }
  components.push({ id: `${slot.id}:deck`, slot, yMm: slot.pose.yMm + level, dimensions: { widthMm: d.widthMm, depthMm: d.depthMm, heightMm: deckHeight } });
  const ladderWidth = Math.min(180, d.widthMm * 0.16);
  const ladderCenter = worldOffset(-d.widthMm / 2 + post + ladderWidth / 2, 0);
  components.push({ id: `${slot.id}:ladder`, slot: { ...slot, pose: { ...slot.pose, ...ladderCenter } }, yMm: slot.pose.yMm, dimensions: { widthMm: ladderWidth, depthMm: d.depthMm * 0.82, heightMm: level } });
  return components;
}

function projectionAxes(poly) {
  return poly.map((point, index) => {
    const next = poly[(index + 1) % poly.length];
    const dx = next.xMm - point.xMm, dz = next.zMm - point.zMm;
    const length = Math.hypot(dx, dz) || 1;
    return { x: -dz / length, z: dx / length };
  });
}
function projections(poly, axis) {
  const values = poly.map((p) => p.xMm * axis.x + p.zMm * axis.z);
  return [Math.min(...values), Math.max(...values)];
}
export function polygonsOverlap(a, b) {
  for (const axis of [...projectionAxes(a), ...projectionAxes(b)]) {
    const [amin, amax] = projections(a, axis), [bmin, bmax] = projections(b, axis);
    if (amax <= bmin + EPSILON_MM || bmax <= amin + EPSILON_MM) return false;
  }
  return true;
}

function openingOverlapsFootprint(opening, wall, vertices, slot, footprint) {
  const a = vertices.find((p) => p.id === wall.startVertexId), b = vertices.find((p) => p.id === wall.endVertexId);
  if (!a || !b) return false;
  const length = Math.hypot(b.xMm - a.xMm, b.zMm - a.zMm);
  const ux = (b.xMm - a.xMm) / length, uz = (b.zMm - a.zMm) / length;
  const start = { xMm: a.xMm + ux * opening.offsetMm, zMm: a.zMm + uz * opening.offsetMm };
  const end = { xMm: start.xMm + ux * opening.widthMm, zMm: start.zMm + uz * opening.widthMm };
  const vertical = slot.pose.yMm < (opening.topMm ?? Number.POSITIVE_INFINITY) - EPSILON_MM && slot.pose.yMm + (slot.dimensions.heightMm || 0) > (opening.bottomMm ?? 0) + EPSILON_MM;
  const edgeCross = footprint.some((p, i) => segmentsIntersect(p, footprint[(i + 1) % footprint.length], start, end));
  return vertical && (edgeCross || footprint.some((p) => onSegment(start, end, p)) || pointInPolygon(start, footprint) || pointInPolygon(end, footprint));
}

export function validateLayout(plan, layout) {
  const issues = [];
  const issue = (code, severity, slotId, message) => issues.push({ id: `${code}:${slotId}`, code, severity, targetId: slotId, message });
  const slots = layout?.slots || [];
  for (const slot of slots) {
    const d = slot.dimensions || {};
    if (![d.widthMm, d.depthMm, d.heightMm].every((n) => Number.isFinite(n) && n > 0)) {
      issue('DIMENSION_UNKNOWN', 'UNKNOWN', slot.id, '寸法が未確定のため、適合を判定できません');
      continue;
    }
    const components = openFurniture(slot)?[{id:slot.id,slot,yMm:slot.pose.yMm,dimensions:d}]:occupiedComponents(slot);
    for (const component of components) {
      const footprint = footprintCorners({ ...component.slot, dimensions: component.dimensions, pose: { ...component.slot.pose, yMm: component.yMm } });
      for (let i = 0; i < footprint.length; i++) {
        const a = footprint[i], b = footprint[(i + 1) % footprint.length];
        if (!pointInPolygon(a, plan.vertices) || plan.vertices.some((p, j) => segmentsIntersect(a, b, p, plan.vertices[(j + 1) % plan.vertices.length]) && !onSegment(p, plan.vertices[(j + 1) % plan.vertices.length], a) && !onSegment(p, plan.vertices[(j + 1) % plan.vertices.length], b))) {
          issue('OUTSIDE_ROOM', 'BLOCK', slot.id, '家具が間取りの外にはみ出しています'); break;
        }
      }
      for (const opening of plan.openings || []) {
        const wall = plan.walls.find((item) => item.id === opening.wallId);
        if (wall && openingOverlapsFootprint(opening, wall, plan.vertices, { ...component.slot, dimensions: component.dimensions, pose: { ...component.slot.pose, yMm: component.yMm } }, footprint)) issue('OPENING_BLOCKED', 'BLOCK', slot.id, `開口 ${opening.id} が家具で塞がれています`);
      }
    }
    if (slot.pose.yMm < -EPSILON_MM) issue('OUTSIDE_ROOM', 'BLOCK', slot.id, '家具が床より下にあります');
    if (plan.ceilingMm == null) issue('CEILING_UNKNOWN', 'UNKNOWN', slot.id, '天井高が未入力です');
    else if (slot.pose.yMm + d.heightMm > plan.ceilingMm + EPSILON_MM) issue('CEILING', 'BLOCK', slot.id, '家具が天井高を超えています');
    for (const [key, limit] of Object.entries(slot.limits || {})) if (limit != null && d[key] > limit + EPSILON_MM) issue('SLOT_LIMIT', 'WARN', slot.id, '入力した寸法がスロットの上限を超えています');
  }
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const a = slots[i], b = slots[j], da = a.dimensions || {}, db = b.dimensions || {};
    if (![da.widthMm, da.depthMm, da.heightMm, db.widthMm, db.depthMm, db.heightMm].every((n) => Number.isFinite(n) && n > 0)) continue;
    const pair=[a.type,b.type].sort().join(',');
    const boundsOverlap=polygonsOverlap(footprintCorners(a),footprintCorners(b));
    if(boundsOverlap && ((floorCovering(a)&&b.type!=='rug'&&b.pose.yMm===0)||(floorCovering(b)&&a.type!=='rug'&&a.pose.yMm===0))){
      issue('FLOOR_COVERING','WARN',a.id+','+b.id,'薄いマットを床置き家具の下に敷く想定です。実物の段差・安定性は未確認');
      continue;
    }
    const deskChair=pair==='chair,desk'&&openFurniture(a)&&openFurniture(b);
    const parts=slot=>deskChair||slot.type==='loftBed'||cornerSections(slot).length?occupiedComponents(slot):[{slot,yMm:slot.pose.yMm,dimensions:slot.dimensions}];
    const aParts = parts(a), bParts = parts(b);
    const collision = aParts.some((ac) => bParts.some((bc) => {
      const verticalOverlap = ac.yMm < bc.yMm + bc.dimensions.heightMm - EPSILON_MM && bc.yMm < ac.yMm + ac.dimensions.heightMm - EPSILON_MM;
      return verticalOverlap && polygonsOverlap(footprintCorners({ ...ac.slot, dimensions: ac.dimensions, pose: { ...ac.slot.pose, yMm: ac.yMm } }), footprintCorners({ ...bc.slot, dimensions: bc.dimensions, pose: { ...bc.slot.pose, yMm: bc.yMm } }));
    }));
    if (collision) issue('FURNITURE_COLLISION', 'BLOCK', `${a.id},${b.id}`, `${a.type} と ${b.type} が重なっています`);
    else if(deskChair&&boundsOverlap)issue('ABSTRACT_CLEARANCE','WARN',a.id+','+b.id,'抽象モデルの脚・座面・天板では収納可能。実物の構造は未確認');
  }
  return issues;
}

// Slide an aligned abstract chair along the desk's front axis. The whole path
// (including other furnishings and room limits) must pass the same validator.
export function chairSlide(plan,layout,chairId,mode){
  const chair=layout.slots.find(s=>s.id===chairId);
  if(chair?.type!=='chair'||!openFurniture(chair)||!['tuck','pull'].includes(mode))return null;
  const desks=layout.slots.filter(s=>s.type==='desk'&&openFurniture(s)).sort((a,b)=>Math.hypot(a.pose.xMm-chair.pose.xMm,a.pose.zMm-chair.pose.zMm)-Math.hypot(b.pose.xMm-chair.pose.xMm,b.pose.zMm-chair.pose.zMm));
  for(const desk of desks){
    const yaw=(desk.pose.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=chair.pose.xMm-desk.pose.xMm,dz=chair.pose.zMm-desk.pose.zMm,x=dx*c-dz*s,z=dx*s+dz*c;
    const diff=((chair.pose.yawMilliDeg-desk.pose.yawMilliDeg)%360000+540000)%360000-180000;
    if(Math.abs(diff)>1||Math.abs(x)>Math.max(0,(desk.dimensions.widthMm-chair.dimensions.widthMm)/2-80)||z>=0||z<-(desk.dimensions.depthMm+chair.dimensions.depthMm+900))continue;
    const edge=(desk.dimensions.depthMm+chair.dimensions.depthMm)/2;
    const targetZ=mode==='tuck'?-edge+Math.min(chair.dimensions.depthMm*.60,desk.dimensions.depthMm*.55):-edge-160;
    if(mode==='tuck'&&z>=targetZ-2||mode==='pull'&&z<=targetZ+2)continue;
    const candidate=structuredClone(layout),target=candidate.slots.find(v=>v.id===chairId),steps=Math.ceil(Math.abs(targetZ-z)/15);
    let ok=true;
    for(let i=0;i<=steps;i++){
      const p=z+(targetZ-z)*i/steps;
      target.pose.xMm=Math.round(desk.pose.xMm+x*c+p*s);target.pose.zMm=Math.round(desk.pose.zMm-x*s+p*c);
      if(validateLayout(plan,candidate).some(v=>(v.severity==='BLOCK'||v.severity==='UNKNOWN')&&v.targetId.split(',').includes(chairId))){ok=false;break;}
    }
    if(ok)return {...target.pose};
  }
  return null;
}

// REQ-02 / T02: floor-plane selection handles use the same right-handed
// yaw and integer mm coordinates as footprintCorners and the 3D renderer.
export function canResizeFloorSlot(slot) {
  return slot?.dimensionSource !== 'product' &&
    [slot?.dimensions?.widthMm, slot?.dimensions?.depthMm].every(n=>Number.isInteger(n)&&n>0);
}

export function resizeFloorSlot(slot, handle, delta, preserveAspect=false) {
  if(!canResizeFloorSlot(slot)||![-1,0,1].includes(handle?.x)||![-1,0,1].includes(handle?.z)||
     (!handle.x&&!handle.z)||![delta?.xMm,delta?.zMm].every(Number.isFinite))return null;
  const {widthMm:w,depthMm:d}=slot.dimensions;
  const a=(slot.pose.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(a),s=Math.sin(a);
  const localX=delta.xMm*c-delta.zMm*s,localZ=delta.xMm*s+delta.zMm*c;
  const minW=Math.min(50,w),minD=Math.min(50,d);
  let width=w+handle.x*localX,depth=d+handle.z*localZ;
  if(preserveAspect&&handle.x&&handle.z){
    const rw=width/w,rd=depth/d;
    const factor=Math.max(minW/w,minD/d,Math.abs(rw-1)>=Math.abs(rd-1)?rw:rd);
    width=w*factor;depth=d*factor;
  }
  width=Math.max(minW,Math.round(width));depth=Math.max(minD,Math.round(depth));
  const offsetX=handle.x*(width-w)/2,offsetZ=handle.z*(depth-d)/2;
  const xMm=Math.round(slot.pose.xMm+offsetX*c+offsetZ*s),zMm=Math.round(slot.pose.zMm-offsetX*s+offsetZ*c);
  if(![width,depth,xMm,zMm].every(Number.isSafeInteger))return null;
  return {...slot,dimensions:{...slot.dimensions,widthMm:width,depthMm:depth},pose:{...slot.pose,xMm,zMm}};
}

export function rotateFloorSlot(slot, start, end, snapMilliDeg=1000) {
  if(!Number.isInteger(snapMilliDeg)||snapMilliDeg<=0||
     ![start?.xMm,start?.zMm,end?.xMm,end?.zMm,slot?.pose?.xMm,slot?.pose?.zMm].every(Number.isFinite))return null;
  const a={x:start.xMm-slot.pose.xMm,z:start.zMm-slot.pose.zMm};
  const b={x:end.xMm-slot.pose.xMm,z:end.zMm-slot.pose.zMm};
  if(Math.hypot(a.x,a.z)<1||Math.hypot(b.x,b.z)<1)return null;
  const delta=(Math.atan2(-b.z,b.x)-Math.atan2(-a.z,a.x))*180000/Math.PI;
  const next=Math.round(((slot.pose.yawMilliDeg||0)+delta)/snapMilliDeg)*snapMilliDeg;
  const yawMilliDeg=((next+180000)%360000+360000)%360000-180000;
  return {...slot,pose:{...slot.pose,yawMilliDeg}};
}

export function issuesForSlot(issues,slotId){
  return issues.filter(i=>i.targetId===slotId||String(i.targetId).split(',').includes(slotId));
}

// Wall-mounted fixtures share a stable wall ID and integer offset. Outlets are
// separate from openings, so they never create a gap in the wall.
export const fixtureLabels={hingedDoor:'ドア',window:'窓',outlet:'コンセント'};
export function wallSpan(plan,wallId){
 const wall=plan.walls?.find(w=>w.id===wallId),a=plan.vertices.find(v=>v.id===wall?.startVertexId),b=plan.vertices.find(v=>v.id===wall?.endVertexId);
 if(!a||!b)return null;const length=Math.hypot(b.xMm-a.xMm,b.zMm-a.zMm);if(!(length>0))return null;
 const ux=(b.xMm-a.xMm)/length,uz=(b.zMm-a.zMm)/length,sign=signedArea(plan.vertices)>=0?1:-1;
 return {wall,a,b,length,ux,uz,nx:-uz*sign,nz:ux*sign};
}
export function wallFixturePoint(plan,item,offset=item.offsetMm+(item.widthMm||0)/2){
 const w=wallSpan(plan,item.wallId);if(!w)return null;
 return {xMm:w.a.xMm+w.ux*offset,zMm:w.a.zMm+w.uz*offset};
}
export function wallFixtures(plan){return [...(plan.openings||[]),...(plan.outlets||[])];}
export function placeWallFixture(plan,kind,point,id,prior=null,maxDistance=450){
 if(!Object.hasOwn(fixtureLabels,kind))return null;
 const walls=(plan.walls||[]).map(w=>wallSpan(plan,w.id)).filter(Boolean).map(w=>{
  const along=(point.xMm-w.a.xMm)*w.ux+(point.zMm-w.a.zMm)*w.uz;
  const t=Math.max(0,Math.min(w.length,along));
  return {...w,t,distance:Math.hypot(point.xMm-w.a.xMm-w.ux*t,point.zMm-w.a.zMm-w.uz*t)};
 }).sort((a,b)=>a.distance-b.distance);
 const w=walls[0];if(!w||w.distance>maxDistance)return null;
 const ceiling=plan.ceilingMm??2500;
 const defaults=kind==='hingedDoor'?{widthMm:800,bottomMm:0,topMm:Math.min(2000,ceiling),hinge:'start',swing:'inward',swingMilliDeg:90000}:kind==='window'?{widthMm:1200,bottomMm:Math.min(850,Math.round(ceiling*.4)),topMm:Math.min(2000,ceiling)}:{widthMm:90,bottomMm:250,topMm:330};
 const item={...defaults,...prior,id,kind,wallId:w.wall.id};
 if(w.length<item.widthMm||item.topMm>ceiling||item.topMm<=item.bottomMm)return null;
 item.offsetMm=Math.round(Math.max(0,Math.min(w.length-item.widthMm,w.t-item.widthMm/2)));
 // Do not allow an overlapping opening or an outlet inside the vertical extent of an opening.
 const overlaps=wallFixtures(plan).some(o=>o.id!==id&&o.wallId===item.wallId&&
   item.offsetMm<o.offsetMm+o.widthMm&&o.offsetMm<item.offsetMm+item.widthMm&&
   (kind!=='outlet'&&o.kind!=='outlet'||(item.bottomMm<(o.topMm??ceiling)&&o.bottomMm<item.topMm)));
 return overlaps?null:item;
}
export function windowAndOutletFaces(plan){
 const result=[];
 for(const item of wallFixtures(plan)){
  if(!['window','outlet'].includes(item.kind))continue;
  const w=wallSpan(plan,item.wallId);if(!w)continue;
  const inset=item.kind==='outlet'?12:2;
  const at=(off,y)=>({x:w.a.xMm+w.ux*off+w.nx*inset,y,z:w.a.zMm+w.uz*off+w.nz*inset});
  result.push({kind:item.kind,id:item.id,points:[at(item.offsetMm,item.bottomMm),at(item.offsetMm+item.widthMm,item.bottomMm),at(item.offsetMm+item.widthMm,item.topMm),at(item.offsetMm,item.topMm)]});
 }
 return result;
}
