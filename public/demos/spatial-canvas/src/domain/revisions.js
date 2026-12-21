export function prepareRevisionedWorkspace(workspace, lastSaved, makeId = (prefix) => `${prefix}-${crypto.randomUUID()}`, timestamp = new Date().toISOString()) {
  const next = structuredClone(workspace);
  const archived = new Map((next.revisions || []).map((doc) => [doc.revisionId, doc]));
  for (const doc of lastSaved?.revisions || []) archived.set(doc.revisionId, doc);
  // REQ-05 / T05: Undo snapshots can predate a saved confirmation.
  if (next.confirmations || lastSaved?.confirmations) {
    const confirmations = new Map((next.confirmations || []).map((record) => [record.revisionId, record]));
    for (const record of lastSaved?.confirmations || []) confirmations.set(record.revisionId, record);
    next.confirmations = [...confirmations.values()];
  }
  const priorFloorPlans = new Map((lastSaved?.floorPlans || []).map((doc) => [doc.documentId, doc]));
  const versionDocuments = (kind) => {
    const oldDocs = new Map((lastSaved?.[kind] || []).map((doc) => [doc.documentId, doc]));
    const revisionPrefixes = { floorPlans: 'fpr', layouts: 'lr', products: 'pr', mySets: 'sr' };
    next[kind] = (next[kind] || []).map((doc) => {
      const previous = oldDocs.get(doc.documentId) || archived.get(doc.revisionId);
      if (!previous) return { ...doc, updatedAt: timestamp };
      oldDocs.delete(doc.documentId);
      if (JSON.stringify(previous.body) === JSON.stringify(doc.body)) {
        archived.delete(previous.revisionId);
        return previous;
      }
      archived.set(previous.revisionId, previous);
      return { ...doc, revisionId: makeId(revisionPrefixes[kind] || 'rev'), version: previous.version + 1, parentRevisionId: previous.revisionId, updatedAt: timestamp };
    });
    for (const doc of oldDocs.values()) archived.set(doc.revisionId, doc);
  };
  versionDocuments('floorPlans');
  for (const plan of next.floorPlans) {
    const previous = priorFloorPlans.get(plan.documentId);
    if (!previous || previous.revisionId === plan.revisionId) continue;
    const geometry = (body) => JSON.stringify({ vertices: body.vertices, walls: body.walls, ceilingMm: body.ceilingMm, measurementSource: body.measurementSource, openings: body.openings });
    if (geometry(previous.body) !== geometry(plan.body)) continue;
    for (const layout of next.layouts) if (layout.body.floorPlanRevisionId === previous.revisionId) layout.body.floorPlanRevisionId = plan.revisionId;
  }
  versionDocuments('layouts');
  versionDocuments('products');
  versionDocuments('mySets');
  next.revisions = [...archived.values()];
  const selectedPlan = next.floorPlans.find((item) => item.documentId === next.selection.floorPlanId);
  const selectedLayout = next.layouts.find((item) => item.documentId === next.selection.layoutId);
  if (!selectedPlan || !selectedLayout || selectedLayout.body.floorPlanRevisionId !== selectedPlan.revisionId) { next.selection.layoutId = ''; next.selection.slotId = null; }
  next.project.updatedAt = timestamp;
  return next;
}
