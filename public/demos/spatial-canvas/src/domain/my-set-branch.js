// KAN-175 / REQ-02, REQ-04 / T02, T04
export function branchMySet(sourceSet, sourceLayout, layoutBody, label, makeId, timestamp) {
  const layout = {
    documentId: makeId('layout'),
    revisionId: makeId('lr'),
    version: 1,
    parentRevisionId: null,
    forkedFromRevisionId: sourceLayout.revisionId,
    projectId: sourceLayout.projectId,
    createdAt: timestamp,
    body: { ...structuredClone(layoutBody), name: `${sourceLayout.body.name}（${label}）` },
  };
  const mySet = {
    documentId: makeId('myset'),
    revisionId: makeId('sr'),
    version: 1,
    parentRevisionId: null,
    forkedFromRevisionId: sourceSet.revisionId,
    projectId: sourceSet.projectId,
    createdAt: timestamp,
    body: {
      ...structuredClone(sourceSet.body),
      name: `${sourceSet.body.name}（${label}）`,
      layoutRevisionId: layout.revisionId,
    },
  };
  return { layout, mySet };
}
