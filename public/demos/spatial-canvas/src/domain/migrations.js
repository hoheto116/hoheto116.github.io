export const WORKSPACE_SCHEMA_VERSION = 2;

export function migrateWorkspace(workspace) {
  if (!workspace || typeof workspace !== 'object') throw new Error('保存データを読み込めません');
  const next = structuredClone(workspace);
  if (next.schemaVersion === 1) {
    next.products ||= [];
    next.mySets ||= [];
    next.revisions ||= [];
    next.confirmations ||= [];
    next.selection ||= {};
    next.selection.mySetId ||= '';
    next.schemaVersion = WORKSPACE_SCHEMA_VERSION;
  }
  if (next.schemaVersion !== WORKSPACE_SCHEMA_VERSION) {
    throw new Error(`未対応の保存データです (schemaVersion ${next.schemaVersion})`);
  }
  next.products ||= [];
  next.mySets ||= [];
  next.revisions ||= [];
  next.confirmations ||= [];
  next.selection ||= {};
  next.selection.mySetId ||= '';
  return next;
}
