// Portable, offline snapshot. Import is an explicit replacement, never an implicit merge.
import {migrateWorkspace} from './migrations.js';
import {furnitureCatalog,furnitureVariants} from './furniture-catalog.js';
import {validateFloorPlan} from './geometry.js';

export const MAX_BACKUP_BYTES=8*1024*1024;
const FORMAT='spatial-canvas-backup', VERSION=1;
const fail=()=>{throw new Error('バックアップのデータ形式が正しくありません。');};
const require=(ok)=>{if(!ok)fail();};
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const list=(v,max)=>Array.isArray(v)&&v.length<=max;
const str=(v,max=500)=>typeof v==='string'&&v.length<=max;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v);
const optionalId=v=>v==null||v===''||id(v);
const integer=(v,min=-1e7,max=1e7)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const finite=(v,min=-1e7,max=1e7)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const money=v=>v==null||integer(v,0,Number.MAX_SAFE_INTEGER);
const dim=v=>v===null||integer(v,1);
const unique=(a,key)=>a.every(record)&&new Set(a.map(v=>v[key])).size===a.length;
const date=v=>typeof v==='string'&&v.length<=40&&/^\d{4}-\d\d-\d\d(?:T[\d:.]+Z)?$/.test(v)&&Number.isFinite(Date.parse(v));
const arrayIds=v=>list(v,2000)&&v.every(id)&&new Set(v).size===v.length;
const supportedTypes=new Set(furnitureCatalog.map(v=>v.type));
function dimensions(d){require(record(d)&&['widthMm','depthMm','heightMm'].every(k=>dim(d[k])));}
function plan(b){
 require(list(b.vertices,200)&&b.vertices.length>=3&&b.vertices.every(v=>record(v)&&id(v.id)&&integer(v.xMm)&&integer(v.zMm))&&unique(b.vertices,'id'));
 require(list(b.walls,200)&&b.walls.length===b.vertices.length&&b.walls.every(v=>record(v)&&id(v.id)&&id(v.startVertexId)&&id(v.endVertexId))&&unique(b.walls,'id'));
 require(b.walls.every(w=>b.vertices.some(v=>v.id===w.startVertexId)&&b.vertices.some(v=>v.id===w.endVertexId)));
 require(b.ceilingMm==null||integer(b.ceilingMm,1));
 require(b.measurementSource==null||['assumed','measured'].includes(b.measurementSource));
 for(const [items,kinds] of [[b.openings??[],['hingedDoor','window']],[b.outlets??[],['outlet']]]){
  require(list(items,200)&&unique(items,'id'));
  for(const v of items)require(record(v)&&id(v.id)&&id(v.wallId)&&kinds.includes(v.kind)&&finite(v.offsetMm,0)&&finite(v.widthMm,0.001)&&finite(v.bottomMm,0)&&finite(v.topMm,0)&&v.topMm>=v.bottomMm&&
    (v.hinge==null||['start','end'].includes(v.hinge))&&(v.swing==null||['inward','outward'].includes(v.swing))&&(v.swingMilliDeg==null||integer(v.swingMilliDeg,0,360000)));
 }
 require(validateFloorPlan(b).valid);
}
function layout(b){
 require(id(b.floorPlanRevisionId)&&list(b.slots,500)&&unique(b.slots,'id'));
 for(const s of b.slots){
  require(record(s)&&id(s.id)&&supportedTypes.has(s.type)&&(s.modelKey===s.type||furnitureVariants(s.type).some(v=>v.key===s.modelKey)));
  require(record(s.pose)&&['xMm','yMm','zMm','yawMilliDeg'].every(k=>integer(s.pose[k])));
  dimensions(s.dimensions);require(record(s.appearance)&&/^#[0-9a-fA-F]{6}$/.test(s.appearance.color)&&['wood','fabric','metal','other','plastic','glass'].includes(s.appearance.material));
  require(s.limits==null||record(s.limits)&&Object.values(s.limits).every(dim));
  require(s.dimensionSource==null||['assumed','product','measured','manual'].includes(s.dimensionSource));
  require(optionalId(s.supportSlotId));
 }
}
function product(b){
 dimensions(b.dimensions);require(b.sourceUrl==null||str(b.sourceUrl,8192)&&/^https?:\/\//i.test(b.sourceUrl));
 require(b.price==null||record(b.price)&&money(b.price.amountMinor)&&b.price.currency==='JPY'&&(b.price.checkedAt==null||date(b.price.checkedAt)));
 require(b.source==null||str(b.source,80));
}
function myset(b){
 require(id(b.layoutRevisionId)&&['strict','proposal'].includes(b.mode)&&money(b.budgetMinor)&&list(b.tags,100)&&b.tags.every(v=>str(v,200))&&list(b.choices,500)&&unique(b.choices,'slotId'));
 for(const c of b.choices)require(record(c)&&id(c.slotId)&&['planned','owned','undecided'].includes(c.ownership)&&optionalId(c.selectedProductRevisionId)&&arrayIds(c.candidateProductRevisionIds));
}
const classifiers={floorPlans:plan,layouts:layout,products:product,mySets:myset};
function bodyKind(b){return 'vertices' in b?'floorPlans':'slots' in b?'layouts':'choices' in b?'mySets':'dimensions' in b?'products':null;}
function doc(d,kind,projectId){
 require(record(d)&&id(d.documentId)&&id(d.revisionId)&&integer(d.version,1,Number.MAX_SAFE_INTEGER)&&optionalId(d.parentRevisionId)&&optionalId(d.forkedFromRevisionId)&&
  (d.projectId==null||d.projectId===projectId)&&record(d.body)&&d.body.schemaVersion===1&&str(d.body.name));
 const check=classifiers[kind||bodyKind(d.body)];require(typeof check==='function');check(d.body);
}
function workspace(raw){
 const w=migrateWorkspace(raw);
 require(record(w.project)&&id(w.project.id)&&str(w.project.name)&&record(w.selection));
 for(const k of Object.keys(classifiers)){
  require(list(w[k],2000)&&unique(w[k],'documentId'));
  for(const d of w[k])doc(d,k,w.project.id);
 }
 require(w.floorPlans.length>0&&list(w.revisions,5000));
 for(const d of w.revisions)doc(d,null,w.project.id);
 const all=[...w.floorPlans,...w.layouts,...w.products,...w.mySets,...w.revisions];
 require(unique(all,'revisionId'));
 const revisions=new Map(all.map(d=>[d.revisionId,bodyKind(d.body)]));
 for(const d of all){
  const b=d.body;
  if(bodyKind(b)==='layouts')require(revisions.get(b.floorPlanRevisionId)==='floorPlans');
  if(bodyKind(b)==='mySets'){
   require(revisions.get(b.layoutRevisionId)==='layouts');
   for(const c of b.choices){
    require(c.candidateProductRevisionIds.every(v=>revisions.get(v)==='products'));
    require(!c.selectedProductRevisionId||revisions.get(c.selectedProductRevisionId)==='products');
   }
  }
 }
 require(list(w.confirmations,5000)&&w.confirmations.every(c=>record(c)&&id(c.revisionId)&&date(c.confirmedAt)&&integer(c.validatorVersion,1)&&list(c.acceptedWarnings,5000)&&c.acceptedWarnings.every(v=>str(v,500))));
 for(const k of ['floorPlanId','layoutId','slotId','mySetId'])require(optionalId(w.selection[k]));
 require(!w.selection.floorPlanId||w.floorPlans.some(d=>d.documentId===w.selection.floorPlanId));
 return w;
}
function checkedJson(text){
 if(typeof text!=='string'||text.length>MAX_BACKUP_BYTES||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw new Error('バックアップは8 MB以下のJSONファイルを選んでください。');
 try{return JSON.parse(text,(key,value)=>{if(['__proto__','prototype','constructor'].includes(key))fail();return value;});}
 catch{throw new Error('JSONファイルを読み込めません。Spatial Canvasのバックアップを選んでください。');}
}
export function parseBackup(text){
 const b=checkedJson(text);
 if(!record(b)||b.format!==FORMAT)throw new Error('Spatial Canvasのバックアップファイルではありません。');
 if(b.backupVersion!==VERSION)throw new Error('このバックアップのバージョンには対応していません。');
 require(date(b.exportedAt));return {exportedAt:b.exportedAt,workspace:workspace(b.workspace)};
}
export function createBackup(state,exportedAt=new Date().toISOString()){
 const data=JSON.stringify({format:FORMAT,backupVersion:VERSION,exportedAt,workspace:state},null,2);
 parseBackup(data);return data;
}
export function backupSummary(w){
 return {name:w.project.name,plans:w.floorPlans.length,layouts:w.layouts.length,furniture:w.layouts.reduce((n,l)=>n+l.body.slots.length,0),products:w.products.length,sets:w.mySets.length};
}
