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
  if (vertices.some((p) => !Number.isFinite(p.xMm) || !Number.isFinite(p.zMm))) errors.push('頂点座標は整数mmで入力してください');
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
  for (const opening of openings) {
    const wall = plan.walls?.find((item) => item.id === opening.wallId);
    const a = vertices.find((p) => p.id === wall?.startVertexId), b = vertices.find((p) => p.id === wall?.endVertexId);
    if (!wall || !a || !b || !Number.isFinite(opening.widthMm) || opening.widthMm <= 0 || opening.offsetMm < 0 || opening.offsetMm + opening.widthMm > Math.hypot(b.xMm - a.xMm, b.zMm - a.zMm) + EPSILON_MM) errors.push(`開口 ${opening.id} が壁の範囲外です`);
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
  if (reversed && priorWalls.length) for (const opening of copy.openings || []) {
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

export function occupiedComponents(slot) {
  const d = slot.dimensions || {};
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
    const components = occupiedComponents(slot);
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
    const aParts = occupiedComponents(a), bParts = occupiedComponents(b);
    const collision = aParts.some((ac) => bParts.some((bc) => {
      const verticalOverlap = ac.yMm < bc.yMm + bc.dimensions.heightMm - EPSILON_MM && bc.yMm < ac.yMm + ac.dimensions.heightMm - EPSILON_MM;
      return verticalOverlap && polygonsOverlap(footprintCorners({ ...ac.slot, dimensions: ac.dimensions, pose: { ...ac.slot.pose, yMm: ac.yMm } }), footprintCorners({ ...bc.slot, dimensions: bc.dimensions, pose: { ...bc.slot.pose, yMm: bc.yMm } }));
    }));
    if (collision) issue('FURNITURE_COLLISION', 'BLOCK', `${a.id},${b.id}`, `${a.type} と ${b.type} が重なっています`);
  }
  return issues;
}
