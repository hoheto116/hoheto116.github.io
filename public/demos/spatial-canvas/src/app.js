import {deployment} from './config/deployment.js';
import {furnitureCatalog, furnitureCategories, furnitureInCategory, furnitureVariants, furnitureLabel, variantForSlot, cornerSections, uniqueSwatches, tvStandFits, attachTelevision, syncTelevisionSupports} from './domain/furniture-catalog.js';
import {promotionLinks,safeExternalUrl,createPromotionDiagnostics} from './domain/promotion.js';
import {wanderTick} from './domain/person-behavior.js';
import {stepPeople,spawnPeople} from './domain/multi-person.js';
import {lyingStep,floorLyingStep,rollVector,rollInput,firstPersonCamera,DEFAULT_LOOK_PITCH, isLyingPose} from './domain/lying-motion.js';
import {doorFrames,doorLeaf,doorSweep} from './domain/door-swing.js';
import {createThreeViewport} from './render/three-viewport.js';
import {openHouseholdPanel} from './render/household-panel.js';
import { normalizeFloorPlan, occupiedComponents, validateFloorPlan, validateLayout, chairSlide, floorCovering, pointInPolygon, canResizeFloorSlot, resizeFloorSlot, rotateFloorSlot, issuesForSlot, fixtureLabels, wallFixtures, wallFixturePoint, placeWallFixture, windowAndOutletFaces } from './domain/geometry.js';
import { bodyConfig, bodyPreset, bodyFromSliders, WALK_BODY_PRESETS, clearance, DEFAULT_BODY, DEFAULT_ORBIT, findWalkStart, invertOrbitFloor, normalizeCamera, projectOrbit, walkStep, walkVector, walkWorld, joystickVector, walkKeyVector, fpsPadStep, poseOption, thirdPersonCamera } from './domain/walkthrough.js';
import { componentBox, perspectiveMarkup, roomWallFaces } from './render/walkthrough-3d.js';
import { walkMinimap } from './render/walk-minimap.js';
import { prepareRevisionedWorkspace } from './domain/revisions.js';
import { applyProductDimensions } from './domain/product-dimensions.js';
import { pageMySets, summarizeMySet } from './domain/my-set-summary.js';
import { branchMySet } from './domain/my-set-branch.js';
import { migrateWorkspace, WORKSPACE_SCHEMA_VERSION } from './domain/migrations.js';
import { createBackup, parseBackup, MAX_BACKUP_BYTES, backupSummary } from './domain/backup.js';
import { clearRecoveryDraft, loadRecoveryDraft, loadWorkspace, saveRecoveryDraft, saveWorkspace } from './storage/indexed-db.js';

const root = document.querySelector('#app');
const colors = { ink: '#263d3a', muted: '#75817a', line: '#e3e4dc', bg: '#f5f5ef', paper: '#fffefa', accent: '#d8835e' };
const catalog = furnitureCatalog;
let catalogCategory = 'basic';

const deep = (value) => structuredClone(value);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const uid = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 11)}`;
const fmt = (value) => Number(value).toLocaleString('ja-JP');
const prettyType = (type) => type==='arrivalBag'?'かばん':catalog.find((item) => item.type === type)?.label || type;
const normalizeAngle = (value) => ((Math.round(Number(value) / 1000) * 1000 + 180000) % 360000 + 360000) % 360000 - 180000;

let state;
let lastSaved = null;
let databaseAvailable = false;
let databaseError = '';
let view = '2d';
let simplifiedMode = false;
let history = [];
let future = [];
let drag = null;
let noticeTimer;
let recoveryActive = false;
let writePending = false;
// UI-only state: never written to the workspace schema or undo snapshots.
let activePanel = null;
let placementType = null, fixtureTool=null, selectedFixtureId=null;
let cancelFurnitureDrop = null, furnitureClipboard = null, cancelSelectionEdit = null;
let canvasMode = 'select';
let canvasZoom = 1;
let canvasPan = { x: 0, y: 0 };
let orbit = {...DEFAULT_ORBIT};
let focusView = false;
let avatar = null, walkPlacing = false, walkBlocked = null;
let walkSelectedId=null;
let walkPose=null, walkPerspective='fps';
// New walkthrough is the default on every device; explicit opt-out is for compatibility.
const enhancedWalk=()=>new URLSearchParams(location.search).get('experimentalThree')!=='0';
const rolling=()=>enhancedWalk()&&['bed','floor'].includes(walkPose?.kind);
const walkViewName=()=>view==='2d'?'上から':walkPerspective==='tps'?'後ろから':'一人称視点';
let walkWebglFailed=false,lastWalkViewName=null;
let doorAngles=Object.create(null),doorAnimation=null,poseAnimation=null;
// The perspective WebGL camera's right is -X when facing +Z; the SVG and overhead plan's right is +X.
let walkBody = bodyPreset('medium');
let walkTimer = null;
let arrivalBags=[],family=[],familyTimer=null,familyState={seed:42,tick:0,headings:{}};
function clearFamily(){clearInterval(familyTimer);familyTimer=null;family=[];arrivalBags=[];}
function familySelf(){return {...avatar,id:'self',body:walkBody,controller:'manual'};}
// REQ-19 / T19: temporary family members in the active walkthrough, not the saved layout.
function summonFamily(adults,children){
  if(!avatarForLayout()||walkPose||walkPlacing){announce('立った状態で家族を呼んでください',true);return false;}
  const bodies=[
    ...Array.from({length:adults},(_,i)=>({id:'adult-'+(i+1),body:bodyConfig({widthMm:450,heightMm:1650,eyeMm:1530}),controller:'auto',speedMmPerTick:55})),
    ...Array.from({length:children},(_,i)=>({id:'child-'+(i+1),body:bodyConfig({widthMm:320,heightMm:1100,eyeMm:1000}),controller:'auto',speedMmPerTick:70}))
  ];
  const frame=doorFrames(currentPlan().body)[0],origin=frame?{xMm:frame.hinge.xMm+frame.u.x*frame.widthMm/2+frame.n.x*500,zMm:frame.hinge.zMm+frame.u.z*frame.widthMm/2+frame.n.z*500}:avatar;
  const baseWorld=walkWorld(currentPlan().body,effectiveLayout(),doorAngles);
  const next=spawnPeople(baseWorld,familySelf(),bodies,origin);
  if(!next){announce('指定した人数を配置できる空間がありません。人数を減らしてください',true);return false;}
  clearFamily();family=next;
  // Drop one bag per arriving person near the entrance when floor space is free.
  const plan=currentPlan().body,base=effectiveLayout(),people=[familySelf(),...family];
  if(frame)for(let i=0;i<family.length;i++){
    const candidates=[];
    for(const side of [-1,1])for(const lateral of [230,530,830,1130])for(const depth of [190,460,730]){
      const along=side<0?-lateral:frame.widthMm+lateral;
      candidates.push({xMm:Math.round(frame.hinge.xMm+frame.u.x*along+frame.n.x*depth),zMm:Math.round(frame.hinge.zMm+frame.u.z*along+frame.n.z*depth)});
    }
    for(const point of candidates){
      const bag={id:'__arrival-bag-'+i,type:'arrivalBag',modelKey:'arrivalBag',pose:{...point,yMm:0,yawMilliDeg:Math.round(-Math.atan2(frame.u.z,frame.u.x)*180000/Math.PI)},dimensions:{widthMm:300,depthMm:240,heightMm:400},appearance:{color:i%2?'#a57b55':'#4d6773',material:'fabric'}};
      const layout={slots:[...base.slots,...arrivalBags,bag]};
      if(issuesForSlot(validateLayout(plan,layout),bag.id).some(v=>v.severity==='BLOCK'))continue;
      if(doorSweep(plan,layout,frame,0,frame.maxAngle).angle<frame.maxAngle)continue;
      const world=walkWorld(plan,layout,doorAngles);
      if(people.some(p=>!clearance(world,p.body,p).ok))continue;
      arrivalBags.push(bag);break;
    }
  }
  familyState={seed:42,tick:0,headings:{}};
  if(family.length)familyTimer=setInterval(()=>{
    if(canvasMode!=='walk'){clearFamily();return;}
    if(!experimentalViewport||walkPose||walkSettingsOpen||walkPlacing||doorAnimation||document.hidden||document.querySelector('dialog[open]'))return;
    try{const next=wanderTick(currentWalkWorld(),[familySelf(),...family],familyState);family=next.people.slice(1);familyState=next.state;updateExperimentalWalkCamera();}
    catch{clearFamily();render();announce('家族の移動を停止しました',true);}
  },150);
  return true;
}
function openFamilyDialog(){
  if(!experimentalViewport||poseAnimation){announce('3D表示の準備ができてから家族を呼んでください',true);return;}
  if(walkPose||walkPlacing){announce('立った状態で家族を呼んでください',true);return;}
  const dialog=document.createElement('dialog');dialog.className='room-dialog family-dialog';dialog.id='family-dialog';
  dialog.setAttribute('aria-labelledby','family-dialog-title');
  const count=(kind,fallback)=>family.length?family.filter(p=>p.id.startsWith(kind+'-')).length:fallback;
  const options=n=>[0,1,2,3].map(i=>`<option value="${i}" ${i===n?'selected':''}>${i}人</option>`).join('');
  dialog.innerHTML=`<div class="dialog-top"><h2 id="family-dialog-title">家族を呼ぶ</h2><button type="button" class="icon-button" id="family-close" aria-label="閉じる">×</button></div><p>入口付近から家族を呼び、置ける場所があれば荷物を置きます。</p><form id="family-form"><div class="family-counts"><label>大人<select name="adults" id="family-adults">${options(count('adult',1))}</select></label><label>子ども<select name="children" id="family-children">${options(count('child',1))}</select></label></div><p class="family-note">人数は自分以外。体格は想定値です。</p><p id="family-error" role="alert"></p><div class="dialog-actions"><button type="button" id="family-remove" class="button button-light" ${family.length?'':'disabled'}>全員退出</button><button type="submit" id="family-summon" class="button button-dark">部屋に呼ぶ</button></div></form>`;
  dialog.querySelector('#family-close').onclick=()=>dialog.close();
  dialog.querySelector('#family-remove').onclick=()=>{dialog.close();clearFamily();render();};
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();const data=new FormData(e.currentTarget),adults=Number(data.get('adults')),children=Number(data.get('children'));
    if(!summonFamily(adults,children)){dialog.querySelector('#family-error').textContent='人数を減らすか、空いた場所に移動してください。';return;}
    dialog.close();render();
  };
  dialog.addEventListener('close',()=>{dialog.remove();root.querySelector('#walk-household')?.focus({preventScroll:true});},{once:true});
  root.append(dialog);dialog.showModal();
}
const FPS_KEYS=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
const fpsKeys=new Set();
let fpsStick={forward:0,right:0}, fpsTimer=null, fpsLast=0, cancelFpsStick=null, lockedLook=null;
const FPS_SPEED=1200, FPS_TICK=40; // mm/s; deliberately bounded after a delayed frame
let walkReturn = null, walkSettingsOpen = false, cancelPersonDrop = null;
const W = 850, H = 580;
const toolTabs = [
  ['plans', '間取り・案', 'layout'], ['furniture', '家具', 'chair'],
  ['products', '商品', 'bag'], ['sets', 'マイセット', 'layers'],
];


async function seedState() {
  const [floorPlans, layouts, products, mySetSamples] = await Promise.all([
    fetch(new URL('../examples/floor-plans.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('合成サンプルを読み込めません'); return r.json(); }),
    fetch(new URL('../examples/abstract-layouts.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('合成サンプルを読み込めません'); return r.json(); }),
    fetch(new URL('../examples/product-candidates.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('合成商品候補を読み込めません'); return r.json(); }),
    fetch(new URL('../examples/my-sets.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('合成マイセットを読み込めません'); return r.json(); }),
  ]);
  const projectId = uid('project');
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    project: { id: projectId, name: 'ひと部屋の暮らし', createdAt: new Date().toISOString() },
    floorPlans: floorPlans.map((item) => ({ ...deep(item), projectId, body: deep(item.body) })),
    layouts: layouts.map((item) => ({ ...deep(item), projectId, body: deep(item.body) })),
    products: products.map((item) => ({ ...deep(item), projectId, body: deep(item.body) })),
    mySets: mySetSamples.map(({ revision }) => ({ ...deep(revision), projectId })),
    revisions: [], confirmations: [],
    selection: { floorPlanId: floorPlans[0].documentId, layoutId: layouts[0].documentId, slotId: null, mySetId: mySetSamples[0]?.revision.documentId || '' },
  };
}

function currentPlan() { return state.floorPlans.find((item) => item.documentId === state.selection.floorPlanId) || state.floorPlans[0]; }
function planDimensions(plan) {
  const xs = plan.body.vertices.map((p) => p.xMm), zs = plan.body.vertices.map((p) => p.zMm);
  return { widthMm: Math.max(...xs) - Math.min(...xs), depthMm: Math.max(...zs) - Math.min(...zs) };
}
function layoutsForPlan(plan = currentPlan()) { return state.layouts.filter((item) => item.body.floorPlanRevisionId === plan?.revisionId); }
function olderLayoutsForPlan(plan = currentPlan()) {
  const previousRevisions = new Set(state.revisions.filter((item) => item.documentId === plan?.documentId).map((item) => item.revisionId));
  return state.layouts.filter((item) => previousRevisions.has(item.body.floorPlanRevisionId));
}
function currentLayout() { return state.layouts.find((item) => item.documentId === state.selection.layoutId && item.body.floorPlanRevisionId === currentPlan()?.revisionId) || layoutsForPlan()[0]; }
function layoutByRevision(revisionId) { return state.layouts.find((item) => item.revisionId === revisionId) || state.revisions.find((item) => item.revisionId === revisionId && Array.isArray(item.body?.slots)) || null; }
function currentMySet() { const selected = state.mySets.find((item) => item.documentId === state.selection.mySetId); return selected?.body.layoutRevisionId === currentLayout()?.revisionId ? selected : state.mySets.find((item) => item.body.layoutRevisionId === currentLayout()?.revisionId) || null; }
function productByRevision(revisionId) { return state.products.find((item) => item.revisionId === revisionId) || state.revisions.find((item) => item.revisionId === revisionId) || null; }
function choiceFor(mySet, slotId) { return mySet?.body.choices.find((item) => item.slotId === slotId) || null; }
function effectiveLayout(layout = currentLayout(), mySet = currentMySet()) {
  if (!layout) return null;
  const result = deep(layout.body);
  for (const slot of result.slots) {
    const choice = choiceFor(mySet, slot.id), product = choice?.selectedProductRevisionId && productByRevision(choice.selectedProductRevisionId);
    if (!product) continue;
    slot.dimensionSource='product';
    for (const key of ['widthMm', 'depthMm', 'heightMm']) slot.dimensions[key] = product.body.dimensions[key];
  }
  return syncTelevisionSupports(result);
}
function walkLayout(){const layout=effectiveLayout();if(layout&&arrivalBags.length)layout.slots.push(...arrivalBags);return layout;}
function mySetSummary(mySet) {
  return summarizeMySet(mySet.body.choices, productByRevision);
}
function formatYen(amountMinor) { return amountMinor == null ? '不明' : `¥${fmt(amountMinor)}`; }
function selectedSlot() { return currentLayout()?.body.slots.find((slot) => slot.id === state.selection.slotId) || null; }
function selectedEffectiveSlot() { return effectiveLayout()?.slots.find(slot=>slot.id===state.selection.slotId) || null; }
function dirty() {
  const content = (value) => { if (!value) return null; const copy = deep(value); delete copy.selection; return copy; };
  return !lastSaved || JSON.stringify(content(state)) !== JSON.stringify(content(lastSaved));
}
function pushHistory() { history.push(deep(state)); if (history.length > 80) history.shift(); future = []; }
function commit(change) { pushHistory(); change(state); for(const l of state.layouts)syncTelevisionSupports(l.body); if (recoveryActive) saveRecoveryDraft(state); render(); }
function selectOnly(change) { change(state); render(); }
function announce(message, error = false, undoEdit = false, duration = 3600) {
  const live = document.querySelector('#live-message');
  if (!live) return;
  live.className = `toast ${error ? 'error' : ''}`;
  live.textContent = message;
  clearTimeout(noticeTimer);
  if(undoEdit&&history.length){
    const entry=history.at(-1),button=document.createElement('button');
    button.type='button';button.id='toast-undo';button.className='toast-undo';button.textContent='取り消す';
    button.setAttribute('aria-label','直前の編集を取り消す');
    button.onclick=()=>{if(history.at(-1)===entry)undo();else {live.textContent='';live.className='toast';}};
    live.classList.add('toast-action');live.append(button);
  }
  noticeTimer = setTimeout(() => { live.textContent = ''; live.className = 'toast'; }, undoEdit?8000:duration);
}

function currentIssues() {
  const plan = currentPlan(), layout = currentLayout();
  if (!plan || !layout) return [];
  const roomErrors = validateFloorPlan(plan.body);
  if (!roomErrors.valid) return roomErrors.errors.map((message, index) => ({ id: `ROOM_INVALID:${index}`, code: 'ROOM_INVALID', severity: 'BLOCK', targetId: plan.documentId, message }));
  const issues = validateLayout(plan.body, effectiveLayout(layout));
  const mySet = currentMySet();
  if (mySet?.body.budgetMinor != null && mySetSummary(mySet).knownSubtotalMinor > mySet.body.budgetMinor) {
    issues.push({ id: `BUDGET:${mySet.documentId}`, code: 'BUDGET', severity: 'WARN', targetId: mySet.documentId, message: '購入予定額の既知小計が予算を超えています' });
  }
  return issues;
}

function createFloorPlan(shape = 'rectangle', widthMm = 4600, depthMm = 3600, name = '新しい間取り') {
  const cut = Math.min(Math.round(widthMm * 0.34), Math.round(depthMm * 0.38));
  const points = shape === 'l'
    ? [[0, 0], [widthMm, 0], [widthMm, Math.round(depthMm * 0.61)], [Math.round(widthMm * 0.66), Math.round(depthMm * 0.61)], [Math.round(widthMm * 0.66), depthMm], [0, depthMm]]
    : [[0, 0], [widthMm, 0], [widthMm, depthMm], [0, depthMm]];
  const body = normalizeFloorPlan({ schemaVersion: 1, name, vertices: points.map(([xMm, zMm], i) => ({ id: `v${i}`, xMm, zMm })), walls: [], ceilingMm: 2500, measurementSource: 'assumed', openings: [] });
  const id = uid('fp'), revisionId = uid('fpr');
  const plan = { documentId: id, revisionId, version: 1, parentRevisionId: null, forkedFromRevisionId: null, projectId: state.project.id, createdAt: new Date().toISOString(), body };
  const layout = createLayoutDocument(plan, '最初の配置案');
  state.floorPlans.push(plan); state.layouts.push(layout);
  state.selection = { floorPlanId: id, layoutId: layout.documentId, slotId: null, mySetId: '' };
  return { plan, layout };
}

function createLayoutDocument(plan, name) {
  return { documentId: uid('layout'), revisionId: uid('lr'), version: 1, parentRevisionId: null, forkedFromRevisionId: null, projectId: state.project.id, createdAt: new Date().toISOString(), body: { schemaVersion: 1, name, floorPlanRevisionId: plan.revisionId, slots: [] } };
}

function addFurniture(type, position = null) {
  const item = catalog.find((entry) => entry.type === type);
  const layout = currentLayout(), plan = currentPlan();
  if (!item || !plan) return;
  commit((draft) => {
    let target = draft.layouts.find((entry) => entry.documentId === layout?.documentId);
    if (!target) {
      const activePlan = draft.floorPlans.find((entry) => entry.documentId === draft.selection.floorPlanId);
      target = createLayoutDocument(activePlan, '最初の配置案');
      draft.layouts.push(target); draft.selection.layoutId = target.documentId;
    }
    const xs = plan.body.vertices.map((p) => p.xMm), zs = plan.body.vertices.map((p) => p.zMm);
    const slot = { id: uid(type), type, modelKey: type, pose: { xMm: position?.xMm ?? Math.round((Math.min(...xs) + Math.max(...xs)) / 2), yMm: 0, zMm: position?.zMm ?? Math.round((Math.min(...zs) + Math.max(...zs)) / 2), yawMilliDeg: 0 }, dimensions: { widthMm: item.widthMm, depthMm: item.depthMm, heightMm: item.heightMm }, limits: {}, dimensionSource: 'assumed', appearance: { color: item.color, material: item.material } };
    target.body.slots.push(slot);
    if(type==='television'&&position){const preview=effectiveLayout(target);const placed=preview.slots.find(v=>v.id===slot.id);attachTelevision(preview,placed,position);if(placed.supportSlotId)slot.supportSlotId=placed.supportSlotId;}
    draft.selection.slotId = slot.id;
    const set=draft.mySets.find(v=>v.documentId===draft.selection.mySetId&&v.body.layoutRevisionId===target.revisionId)||draft.mySets.find(v=>v.body.layoutRevisionId===target.revisionId);
    if(set&&!choiceFor(set,slot.id)){set.body.choices.push({slotId:slot.id,ownership:'planned',selectedProductRevisionId:null,candidateProductRevisionIds:[]});draft.selection.mySetId=set.documentId;}
  });
  if(issuesForSlot(currentIssues(),state.selection.slotId).some(i=>i.severity==='BLOCK'))announce('家具が干渉しています',true,false,1200);
}

function addTelevisionOnStand(){
 const stand=selectedEffectiveSlot();if(stand?.type!=='tvStand')return;
 if(effectiveLayout().slots.some(v=>v.supportSlotId===stand.id)){announce('このテレビ台にはテレビがあります',true,false,1200);return;}
 const item=catalog.find(v=>v.type==='television'),dims={...item};
 if(!tvStandFits({type:'television',dimensions:dims},stand)){announce('テレビ台の幅・奥行きが不足しています',true,false,1800);return;}
 addFurniture('television',stand.pose);
 announce('テレビをテレビ台に置きました',false,true);
}
function roomGeometry(plan, widthMm, depthMm, shape) {
  const sourceName = plan.body.name;
  const points = shape === 'l'
    ? [[0, 0], [widthMm, 0], [widthMm, Math.round(depthMm * 0.61)], [Math.round(widthMm * 0.66), Math.round(depthMm * 0.61)], [Math.round(widthMm * 0.66), depthMm], [0, depthMm]]
    : [[0, 0], [widthMm, 0], [widthMm, depthMm], [0, depthMm]];
  return normalizeFloorPlan({ ...plan.body, name: sourceName, vertices: points.map(([xMm, zMm], i) => ({ id: `v${i}`, xMm, zMm })) });
}

async function initialize() {
  const recovery = loadRecoveryDraft();
  try {
    const loaded = await loadWorkspace();
    databaseAvailable = true;
    if (loaded?.schemaVersion === WORKSPACE_SCHEMA_VERSION) { state = migrateWorkspace(loaded); lastSaved = deep(state); }
    else { state = await seedState(); }
  } catch (error) {
    state = await seedState();
    databaseError = error.message;
  }
  if (recovery) { state = recovery; recoveryActive = true; }
  render();
}

async function save() {
  if (writePending) return;
  if (!databaseAvailable) {
    preserveFailedSave(databaseError || 'IndexedDBを利用できません');
    return;
  }
  const next = prepareRevisionedWorkspace(state, lastSaved, uid);
  writePending = true;
  try {
    await saveWorkspace(next);
    state = next; lastSaved = deep(next); recoveryActive = false; clearRecoveryDraft();
    render(); announce('この端末に保存しました');
  } catch (error) {
    preserveFailedSave(error.message);
  } finally { writePending = false; }
}

// Export is read-only: materialize an independent revision snapshot including
// current unsaved edits. Restoring replaces local storage only after validation
// and the IndexedDB transaction completes.
function downloadBackup(){
  const snapshot=prepareRevisionedWorkspace(state,lastSaved,uid);
  const data=createBackup(snapshot);
  const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='spatial-canvas-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function openBackupDialog(){
 if(writePending||document.querySelector('dialog[open]')){announce('保存処理が終わってから操作してください',true);return;}
 const dialog=document.createElement('dialog');dialog.className='room-dialog backup-dialog';dialog.setAttribute('aria-labelledby','backup-title');
 dialog.innerHTML=`<div class="dialog-top"><h2 id="backup-title">データ管理</h2><button type="button" class="icon-button" id="backup-close" aria-label="閉じる">×</button></div>
 <section class="backup-section"><h3>バックアップを保存</h3><p>現在の間取り、家具、商品候補、マイセットをまとめて保存します。未保存の編集も含まれます。</p><button type="button" id="backup-download" class="button button-dark button-full">バックアップをダウンロード</button></section>
 <section class="backup-section"><h3>バックアップから復元</h3><p>復元すると、このブラウザーの現在のデータが置き換わります。必要なデータは先にダウンロードしてください。</p><label for="backup-file" class="backup-file-label">バックアップファイル（.json、8 MB以下）</label><input type="file" id="backup-file" accept=".json,application/json" aria-describedby="backup-status">
 <div id="backup-preview" hidden><dl id="backup-summary"></dl><label class="backup-confirm"><input type="checkbox" id="backup-confirm">現在のデータを置き換えることを確認しました</label><button type="button" id="backup-restore" class="button button-dark button-full" disabled>置き換えて復元</button></div></section>
 <p id="backup-status" class="backup-status" role="status" aria-live="polite"></p><p class="backup-note">ファイルは外部に送信されません。バックアップには入力内容が含まれるため、安全な場所に保管してください。</p>`;
 const button=dialog.querySelector('#backup-restore'),fileInput=dialog.querySelector('#backup-file'),confirm=dialog.querySelector('#backup-confirm'),preview=dialog.querySelector('#backup-preview'),summary=dialog.querySelector('#backup-summary'),status=dialog.querySelector('#backup-status'),close=dialog.querySelector('#backup-close'),download=dialog.querySelector('#backup-download');
 let selected=null,reading=0,busy=false;
 const feedback=(message,error=false)=>{status.textContent=message;status.classList.toggle('error',error);};
 close.onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 download.onclick=()=>{try{downloadBackup();feedback('バックアップのダウンロードを開始しました。');}catch(error){feedback(error.message,true);}};
 confirm.onchange=()=>{button.disabled=!selected||!confirm.checked||busy;};
 fileInput.onchange=async()=>{
  const token=++reading;selected=null;confirm.checked=false;button.disabled=true;preview.hidden=true;
  const file=fileInput.files?.[0];if(!file){feedback('');return;}
  if(file.size>MAX_BACKUP_BYTES){feedback('8 MB以下のバックアップを選んでください。',true);return;}
  feedback('ファイルを確認しています…');
  try{
   const next=parseBackup(await file.text());
   if(token!==reading||!dialog.isConnected)return;
   selected=next.workspace;const info=backupSummary(selected);
   summary.replaceChildren();
   for(const [label,value] of [['プロジェクト',info.name],['間取り',info.plans+'件'],['配置案',info.layouts+'件'],['家具',info.furniture+'点'],['商品候補',info.products+'件'],['マイセット',info.sets+'件']]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;summary.append(dt,dd);}
   preview.hidden=false;feedback('内容を確認し、復元する場合はチェックを入れてください。');
  }catch(error){if(token===reading&&dialog.isConnected)feedback(error.message,true);}
 };
 button.onclick=async()=>{
  if(!selected||!confirm.checked||busy||writePending)return;
  // Keep the modal and all editor state intact if the local transaction fails.
  const next=deep(selected);const saved=deep(next);
  busy=true;writePending=true;button.disabled=true;download.disabled=true;fileInput.disabled=true;confirm.disabled=true;close.disabled=true;
  feedback('復元しています…');
  try{await saveWorkspace(next);}
  catch(error){feedback('復元できませんでした。現在のデータは変更していません。'+error.message,true);return;}
  finally{busy=false;writePending=false;button.disabled=!confirm.checked;download.disabled=false;fileInput.disabled=false;confirm.disabled=false;close.disabled=false;}
  state=next;lastSaved=saved;databaseAvailable=true;databaseError='';recoveryActive=false;clearRecoveryDraft();
  history=[];future=[];furnitureClipboard=null;activePanel=null;placementType=null;fixtureTool=null;selectedFixtureId=null;
  stopWalkHold();clearFamily();avatar=null;walkPose=null;walkSelectedId=null;view='2d';canvasMode='select';focusView=false;canvasZoom=1;canvasPan={x:0,y:0};
  dialog.close();render();announce('バックアップを復元しました');
 };
 dialog.addEventListener('close',()=>{++reading;dialog.remove();root.querySelector('#backup-open')?.focus({preventScroll:true});},{once:true});
 root.append(dialog);dialog.showModal();
}

// REQ-08 / T08: the fallback works even when opening IndexedDB failed.
function preserveFailedSave(reason) {
  recoveryActive = saveRecoveryDraft(state);
  render();
  announce(recoveryActive
    ? `保存に失敗しました。復旧用の草稿をこの端末に保持しました。${reason}`
    : `保存できませんでした。編集内容はこの画面に残っています。${reason}`, true);
}

function undo() {
  if (!history.length) return;
  future.push(deep(state)); state = history.pop(); if (recoveryActive) saveRecoveryDraft(state); render(); announce('ひとつ前の編集に戻しました');
}
function redo() {
  if (!future.length) return;
  history.push(deep(state)); state = future.pop(); if (recoveryActive) saveRecoveryDraft(state); render(); announce('編集をやり直しました');
}

function selectedViewOptions() {
  const plans = state.floorPlans.map((plan) => `<option value="${escapeHtml(plan.documentId)}" ${plan.documentId === currentPlan()?.documentId ? 'selected' : ''}>${escapeHtml(plan.body.name)}</option>`).join('');
  const layouts = layoutsForPlan().map((layout) => `<option value="${escapeHtml(layout.documentId)}" ${layout.documentId === currentLayout()?.documentId ? 'selected' : ''}>${escapeHtml(layout.body.name)}</option>`).join('');
  return { plans, layouts };
}

function colorFor(type, appearance) {
  const value = appearance?.color;
  return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : catalog.find((item) => item.type === type)?.color || '#a87954';
}

function roomSvgMarkup() {
  const plan = currentPlan(), baseLayout = currentLayout(), layout = baseLayout ? { ...baseLayout, body: canvasMode==='walk'?walkLayout():effectiveLayout(baseLayout) } : null;
  if (!plan || !layout) return '<p>間取りを追加してください</p>';
  const vertices = plan.body.vertices;
  const minX = Math.min(...vertices.map((p) => p.xMm)), maxX = Math.max(...vertices.map((p) => p.xMm));
  const minZ = Math.min(...vertices.map((p) => p.zMm)), maxZ = Math.max(...vertices.map((p) => p.zMm));
  const margin = Math.max(maxX - minX, maxZ - minZ) * 0.12 + 140;
  const usableW = 720, usableH = 500;
  const scale = Math.min(usableW / (maxX - minX + margin * 2), usableH / (maxZ - minZ + margin * 2));
  const x0 = (850 - (maxX - minX + margin * 2) * scale) / 2;
  const y0 = (580 - (maxZ - minZ + margin * 2) * scale) / 2;
  const pos = (x, z) => ({ x: x0 + margin * scale + (x - minX) * scale, y: 40 + y0 + (maxZ - z + margin) * scale });
  if (view === 'walk' && avatarForLayout()) {
    // Very wide, short displays slice the nominal SVG vertically. A wider
    // camera on landscape phones preserves enough floor/furniture to orient.
    const focal=matchMedia('(max-height: 500px) and (orientation: landscape)').matches?150:matchMedia('(max-width: 600px) and (orientation: portrait)').matches?280:455;
    const eye=firstPersonCamera(walkBody,avatar,walkPose);
    const camera=walkPerspective==='tps'?thirdPersonCamera(currentWalkWorld(),walkBody,avatar,walkPose):eye;
    return perspectiveMarkup(plan.body,layout.body,camera,colorFor,camera.thirdPerson?Math.min(focal,340):focal,camera.thirdPerson?{avatar:walkPose?{...avatar,yaw:walkPose.yaw}:avatar,body:walkBody,pose:walkPose}:null,[],walkSelectedId);
  }
  if (view === '3d') return room3dSvg(plan, layout);
  const polygon = vertices.map((p) => { const q = pos(p.xMm, p.zMm); return `${q.x},${q.y}`; }).join(' ');
  const grid = [];
  const step = scale * 500;
  if (!simplifiedMode && step > 8) for (let x = 0; x <= 850; x += step) grid.push(`<path d="M${x} 0V580" class="grid-line"/>`);
  const walls = vertices.map((p, i) => {
    const q = pos(p.xMm, p.zMm), next = pos(vertices[(i + 1) % vertices.length].xMm, vertices[(i + 1) % vertices.length].zMm);
    return `<line x1="${q.x}" y1="${q.y}" x2="${next.x}" y2="${next.y}" class="wall"/>`;
  }).join('');
  const furniture = [...layout.body.slots].sort((a,b)=>Number(floorCovering(b))-Number(floorCovering(a))||(a.pose.yMm||0)-(b.pose.yMm||0)).map((slot) => {
    const p = pos(slot.pose.xMm, slot.pose.zMm), d = slot.dimensions || {};
    const width = Math.max((d.widthMm || 500) * scale, 16), depth = Math.max((d.depthMm || 500) * scale, 14);
    const color = colorFor(slot.type, slot.appearance), selected = slot.id === (canvasMode==='walk'?walkSelectedId:state.selection.slotId);
    const sections=cornerSections(slot),main=sections[0];
    const shape=sections.length?sections.map(v=>`<rect x="${(v.x-v.widthMm/2)*scale}" y="${(-v.z-v.depthMm/2)*scale}" width="${v.widthMm*scale}" height="${v.depthMm*scale}" rx="3" fill="${color}"/>`).join(''):`<rect x="${-width/2}" y="${-depth/2}" width="${width}" height="${depth}" rx="4" fill="${color}"/>`;
    const labelY=main?-main.z*scale:0,frontY=main?labelY-main.depthMm*scale/2:-depth/2;
    const facing=['chair','armchair','sofa','desk','bookshelf','cabinet','wardrobe','dresser','refrigerator','washingMachine','television','tvStand'].includes(slot.type);
    const cue=facing?`<path class="furniture-facing" d="M-5 ${frontY+9}L0 ${frontY+3}L5 ${frontY+9}" fill="none"/><path class="furniture-back" d="M${-width*.30} ${main?labelY+main.depthMm*scale/2-3:depth/2-3}H${width*.30}"/>`:['bed','loftBed'].includes(slot.type)?(depth>=width?`<rect class="pillow-mark" x="${-width*.32}" y="${depth*.26}" width="${width*.64}" height="${depth*.17}" rx="3"/>`:`<rect class="pillow-mark" x="${-width*.43}" y="${-depth*.32}" width="${width*.17}" height="${depth*.64}" rx="3"/>`):'';
    return `<g class="furniture ${floorCovering(slot)?'floor-covering':''} ${selected ? 'selected' : ''}" data-slot="${escapeHtml(slot.id)}" tabindex="0" role="button" aria-label="${escapeHtml(furnitureLabel(slot))}を選択" transform="translate(${p.x} ${p.y}) rotate(${(slot.pose.yawMilliDeg || 0) / 1000})" data-x="${slot.pose.xMm}" data-z="${slot.pose.zMm}">${shape}${cue}${simplifiedMode?'':`<text x="0" y="${labelY+4}">${escapeHtml(prettyType(slot.type))}</text>`}</g>`;
  }).join('');
  const selected=canvasMode==='select'&&!placementType&&!fixtureTool&&!selectedFixtureId?layout.body.slots.find(s=>s.id===state.selection.slotId):null;
  const editFrame=selected?selectionFrameMarkup(selected,pos,scale):'';
  const openings=wallFixtures(plan.body).map(item=>{
    const a=wallFixturePoint(plan.body,item,item.offsetMm),b=wallFixturePoint(plan.body,item,item.offsetMm+item.widthMm);if(!a||!b)return '';
    const start=pos(a.xMm,a.zMm),end=pos(b.xMm,b.zMm),mid={x:(start.x+end.x)/2,y:(start.y+end.y)/2},label=fixtureLabels[item.kind]||'開口';
    const visual=item.kind==='outlet'?`<rect class="outlet-symbol" x="${mid.x-6}" y="${mid.y-8}" width="12" height="16" rx="2"/><path class="outlet-slots" d="M${mid.x-2} ${mid.y-3}v5m4 -5v5"/>`:`<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" class="opening ${item.kind==='window'?'window-opening':''}"/><line class="fixture-edge" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}"/>`;
    return `<g class="wall-fixture ${selectedFixtureId===item.id?'selected':''}" data-fixture="${escapeHtml(item.id)}" data-wall-id="${escapeHtml(item.wallId)}" role="button" tabindex="0" aria-label="${label}を選択"><line class="fixture-hit" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}"/><circle cx="${mid.x}" cy="${mid.y}" r="11" fill="transparent" class="fixture-hit-circle"/>${visual}</g>`;
  }).join('');
  const doors=doorFrames(plan.body).map(frame=>{
    const leaf=doorLeaf(frame,canvasMode==='walk'?(doorAngles[frame.id]||0):0),h=pos(frame.hinge.xMm,frame.hinge.zMm),t=pos(leaf.tip.xMm,leaf.tip.zMm);
    return `<g class="door-leaf-preview" pointer-events="none"><line class="door-leaf-line" x1="${h.x}" y1="${h.y}" x2="${t.x}" y2="${t.y}"/><circle cx="${h.x}" cy="${h.y}" r="2.5" fill="#8f7659"/></g>`;
  }).join('');
  const bounds=vertices.map(v=>pos(v.xMm,v.zMm));
  for(const slot of layout.body.slots){
    const q=pos(slot.pose.xMm,slot.pose.zMm),r=Math.hypot(slot.dimensions?.widthMm||500,slot.dimensions?.depthMm||500)*scale/2;
    bounds.push({x:q.x-r,y:q.y-r},{x:q.x+r,y:q.y+r});
  }
  const pad=canvasMode==='walk'?38:62, left=Math.min(...bounds.map(q=>q.x))-pad, right=Math.max(...bounds.map(q=>q.x))+pad,
    top=Math.min(...bounds.map(q=>q.y))-pad,bottom=Math.max(...bounds.map(q=>q.y))+pad;
  return `<svg class="room-canvas" data-plan-scale="${scale}" viewBox="${left} ${top} ${right-left} ${bottom-top}" role="application" aria-label="${canvasMode==='walk'?'2D動線確認・人物と家具の位置':'2D間取り編集・家具を選択して配置'}">${grid.join('')}<polygon points="${polygon}" class="floor-shape"/>${walls}${doors}${furniture}${openings}${editFrame}${canvasMode==='walk'?avatarSvg(pos,scale):''}<text x="${left+8}" y="${bottom-12}" class="canvas-scale">1マス = 500 mm</text></svg>`;
}

function project3d(x,y,z){return projectOrbit(x,y,z,orbit);}
function room3dSvg(plan, layout) {
  const vs=plan.body.vertices, ceiling=plan.body.ceilingMm||2300;
  const components=layout.body.slots.flatMap(slot=>occupiedComponents(slot).map(component=>({slot,component,...componentBox(component)})));
  const project=v=>project3d(v.x,v.y,v.z);
  const points=vs.flatMap(v=>[project3d(v.xMm,0,v.zMm),project3d(v.xMm,ceiling,v.zMm)]);
  for(const box of components)points.push(...box.bottom.map(project),...box.top.map(project));
  const minX=Math.min(...points.map(q=>q.x)),maxX=Math.max(...points.map(q=>q.x)),minY=Math.min(...points.map(q=>q.y)),maxY=Math.max(...points.map(q=>q.y));
  const scale=Math.min(790/(maxX-minX||1),525/(maxY-minY||1));
  const p=(x,y,z)=>{const q=project3d(x,y,z);return {x:425+(q.x-(minX+maxX)/2)*scale,y:285+(q.y-(minY+maxY)/2)*scale,depth:q.depth};};
  const mapped=v=>p(v.x,v.y,v.z);
  const poly=(points,cls,extra='')=>`<polygon class="${cls}" points="${points.map(q=>q.x+','+q.y).join(' ')}" ${extra}/>`;
  const avg=points=>points.reduce((n,q)=>n+q.depth,0)/points.length;
  const floor=poly(vs.map(v=>p(v.xMm,0,v.zMm)),'floor-shape');
  const walls=simplifiedMode?'':roomWallFaces(plan.body,ceiling).map(face=>face.map(mapped)).sort((a,b)=>avg(a)-avg(b)).map(face=>poly(face,'wall-3d')).join('');
  const fixtures=windowAndOutletFaces(plan.body).map(f=>poly(f.points.map(mapped),'wall-fixture-3d',`fill="${f.kind==='window'?'#a9cbd6':'#fffefa'}" stroke="#78958e"`)).join('');
  const boxes=components.map(box=>{
    const bottom=box.bottom.map(mapped),top=box.top.map(mapped),slot=box.slot,component=box.component;
    const id=escapeHtml(slot.id),selected=slot.id===state.selection.slotId?' selected':'',color=colorFor(slot.type,slot.appearance);
    const sides=[];
    if(!simplifiedMode)for(let i=0;i<4;i++){
      const j=(i+1)%4,a=box.bottom[i],b=box.bottom[j],normalX=b.z-a.z,normalZ=-(b.x-a.x);
      if(normalX*Math.sin(orbit.yaw)+normalZ*Math.cos(orbit.yaw)>0)sides.push({i,face:[bottom[i],bottom[j],top[j],top[i]]});
    }
    sides.sort((a,b)=>avg(a.face)-avg(b.face));
    const label=!simplifiedMode&&(component.id===slot.id||component.id===slot.id+':deck'||component.id===slot.id+':surface');
    return {depth:avg(bottom),markup:`<g class="box-3d furniture${floorCovering(slot)?' floor-covering':''}${selected}" data-slot="${id}" data-x="${slot.pose.xMm}" data-z="${slot.pose.zMm}" tabindex="0" role="button" aria-label="${escapeHtml(prettyType(slot.type))}を選択">${sides.map(x=>poly(x.face,x.i%2?'box-side-alt':'box-side',`fill="${color}"`)).join('')}${poly(top,'box-top',`fill="${color}"`)}${label?`<text x="${top.reduce((n,q)=>n+q.x,0)/4}" y="${top.reduce((n,q)=>n+q.y,0)/4}" class="box-label">${escapeHtml(prettyType(slot.type))}</text>`:''}</g>`};
  }).sort((a,b)=>a.depth-b.depth).map(x=>x.markup).join('');
  const person=avatarForLayout();
  const walkMark=person&&canvasMode==='walk'?avatarSvg((x,z)=>p(x,0,z),scale,true):'';
  return `<svg class="room-canvas isometric" viewBox="0 0 850 580" data-iso-scale="${scale}" data-iso-origin-x="${p(0,0,0).x}" data-iso-origin-y="${p(0,0,0).y}" data-orbit-yaw="${orbit.yaw}" data-orbit-pitch="${orbit.pitch}" role="application" aria-label="3D間取り編集。編集または回転モードで操作できます">${floor}${walls}${fixtures}${boxes}${walkMark}<text x="28" y="565" class="canvas-scale">立体表示 · ${canvasMode==='orbit'?'ドラッグで視点を回転':'家具を床面に沿って移動'}</text></svg>`;
}

function issueMarkup() {
  const issues = currentIssues();
  if (!issues.length) return '<div class="issue-empty"><span class="check-dot">✓</span><div><strong>配置を確認しました</strong><small>現在の間取りで大きな問題は見つかっていません</small></div></div>';
  const severities = { BLOCK: '要修正', UNKNOWN: '未確定', WARN: '確認' };
  const badge = { BLOCK: 'bad', UNKNOWN: 'unknown', WARN: 'warn' };
  return `<div class="issue-list">${issues.map((entry) => `<button class="issue-item" data-target="${escapeHtml(entry.targetId)}"><span class="issue-badge ${badge[entry.severity] || 'warn'}">${severities[entry.severity] || entry.severity}</span><span><strong>${escapeHtml(entry.code.replaceAll('_',' '))}</strong><small>${escapeHtml(entry.message)}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div>`;
}

function variantField(slot){
  const variants=furnitureVariants(slot.type);if(!variants.length)return '';
  const locked=slot.dimensionSource==='product',selected=variantForSlot(slot)?.key||slot.type;
  return `<label>タイプ<select name="variant" ${locked?'disabled':''}><option value="${slot.type}" ${selected===slot.type?'selected':''}>標準・自由寸法</option>${variants.map(v=>`<option value="${v.key}" ${selected===v.key?'selected':''}>${escapeHtml(v.label)}</option>`).join('')}</select></label>`;
}
function bindVariantField(form,slot){
  const select=form.elements.variant;if(!select)return;
  select.onchange=()=>{
    const variant=furnitureVariants(slot.type).find(v=>v.key===select.value);
    if(variant)for(const [key,value] of Object.entries(variant.dimensions))if(form.elements[key])form.elements[key].value=value;
  };
}
const FURNITURE_COLORS=[['オリジナル','#a87954'],['アイボリー','#e7e1d2'],['ライトグレー','#b9c1bf'],['チャコール','#5a6264'],['セージ','#7d918a'],['ブルー','#627f99'],['テラコッタ','#c48065'],['ウォルナット','#785a46']];
function variantPreview(slot,variant,maxDim){
 const dims=variant?.dimensions||furnitureCatalog.find(v=>v.type===slot.type)||slot.dimensions;
 const d={widthMm:dims.widthMm,depthMm:dims.depthMm,heightMm:dims.heightMm},scale=48/maxDim,w=d.widthMm*scale,h=d.depthMm*scale;
 const sections=cornerSections({...slot,modelKey:variant?.key||slot.type,dimensions:d});
 const art=sections.length?sections.map(v=>`<rect x="${32+(v.x-v.widthMm/2)*scale}" y="${25+(-v.z-v.depthMm/2)*scale}" width="${v.widthMm*scale}" height="${v.depthMm*scale}" rx="2"/>`).join(''):`<rect x="${32-w/2}" y="${25-h/2}" width="${w}" height="${h}" rx="2"/>`;
 const detail=slot.type==='bed'?`<rect class="variant-detail" x="${32-w*.32}" y="${25+h*.26}" width="${w*.64}" height="${h*.16}" rx="1.5"/>`:slot.type==='sofa'?`<path class="variant-detail" d="M${32-w*.38} ${25+h/2-3}H${32+w*.38}"/>`:'';
 return `<svg viewBox="0 0 64 50" class="variant-preview" aria-hidden="true">${art}${detail}</svg>`;
}
function furnitureTypeMarkup(slot){
 const variants=furnitureVariants(slot.type),locked=slot.dimensionSource==='product',selected=variantForSlot(slot)?.key||slot.type;
 if(!variants.length)return '';
 const base=furnitureCatalog.find(v=>v.type===slot.type),maxDim=Math.max(base.widthMm,base.depthMm,...variants.flatMap(v=>[v.dimensions.widthMm,v.dimensions.depthMm]));
 return `<fieldset class="furniture-types"><legend>タイプ</legend><div class="type-grid">${[{key:slot.type,label:'標準'},...variants].map(v=>`<label class="type-option"><input type="radio" name="variant" value="${v.key}" ${selected===v.key?'checked':''} ${locked?'disabled':''}><span>${variantPreview(slot,v,maxDim)}<small>${escapeHtml(v.label)}</small></span></label>`).join('')}</div></fieldset>`;
}
function selectedWalkSlot(){return walkSelectedId&&effectiveLayout()?.slots.find(s=>s.id===walkSelectedId)||null;}
function furnitureEditAllowed(){return !walkPose&&!poseAnimation&&!doorAnimation&&!walkPlacing;}
function furnitureEditError(candidate,walking){
 if(!walking)return '';
 if(!furnitureEditAllowed())return '立った状態で家具を編集してください。';
 const layout=walkLayout();layout.slots=layout.slots.map(v=>v.id===candidate.id?candidate:v);
 syncTelevisionSupports(layout);const world=walkWorld(currentPlan().body,layout,enhancedWalk()&&!walkWebglFailed?doorAngles:null);
 if(!clearance(world,walkBody,avatar).ok||family.some(p=>!clearance(world,p.body,p).ok))return '人物と重なります。少し離れてから変更してください。';
 return '';
}
function applyFurnitureEdit(candidate,walking,message='家具を変更しました'){
 const original=effectiveLayout().slots.find(v=>v.id===candidate.id);if(!original)return false;
 const locked=original.dimensionSource==='product';
 const edit=draft=>{const slot=draft.layouts.find(v=>v.documentId===draft.selection.layoutId)?.body.slots.find(v=>v.id===candidate.id);if(!slot)return;
  if(!locked){slot.dimensions=deep(candidate.dimensions);slot.modelKey=candidate.modelKey;}
  slot.pose.yawMilliDeg=candidate.pose.yawMilliDeg;slot.appearance=deep(candidate.appearance);
 };
 if(JSON.stringify(original)===JSON.stringify(candidate))return false;
 // Walk edits preserve the live WebGL scene, camera and avatar, rather than remounting the entire screen.
 if(walking){pushHistory();edit(state);syncTelevisionSupports(currentLayout().body);if(recoveryActive)saveRecoveryDraft(state);
  experimentalViewport?.setRoom(currentPlan().body,walkLayout(),colorFor,doorAngles);
  experimentalViewport?.setSelectedSlot(walkSelectedId);refreshScene();refreshWalkSelection();
 }else commit(edit);
 const issues=issuesForSlot(currentIssues(),candidate.id).filter(v=>v.severity==='BLOCK');
 announce(issues.length?message+' · 干渉があります':message,!!issues.length,true);return true;
}
function openFurnitureTypeDialog(walking=false){
 const slot=walking?selectedWalkSlot():selectedEffectiveSlot();if(!slot)return;
 if(walking&&!furnitureEditAllowed()){announce('立ってから家具を編集してください',true,false,1050);return;}
 stopWalkHold();releaseMouseLook();if(walking)walkSettingsOpen=true;
 const dialog=document.createElement('dialog');dialog.id=walking?'walk-furniture-dialog':'furniture-type-dialog';dialog.className='room-dialog furniture-edit-dialog';dialog.setAttribute('aria-labelledby','furniture-edit-title');
 const color=colorFor(slot.type,slot.appearance);
 const options=uniqueSwatches(furnitureCatalog.find(v=>v.type===slot.type)?.color||'#a87954',FURNITURE_COLORS.slice(1));
 dialog.innerHTML=`<div class="dialog-top"><h2 id="furniture-edit-title">${escapeHtml(prettyType(slot.type))}の設定</h2><button type="button" class="icon-button" id="close-furniture-edit" aria-label="閉じる">×</button></div><form id="${walking?'walk-furniture-form':'furniture-type-form'}" class="furniture-type-form">${furnitureTypeMarkup(slot)}<fieldset class="furniture-colors"><legend>色</legend><div class="swatch-grid">${options.map(([name,value])=>`<button class="furniture-swatch" type="button" data-color="${value}" style="--swatch:${value}" aria-label="${escapeHtml(name)}" aria-pressed="${value.toLowerCase()===color.toLowerCase()}"></button>`).join('')}<label class="custom-swatch" title="自由に色を選ぶ"><input type="color" name="color" value="${color}" aria-label="自由に色を選ぶ"><span aria-hidden="true">＋</span></label></div></fieldset>${slot.dimensionSource==='product'?'<small class="locked-dimensions-note">採用商品のタイプ・寸法は固定です。</small>':''}<p id="walk-edit-feedback" role="alert"></p><button class="button button-dark button-full" type="submit">適用</button>${!walking?'<button class="advanced-furniture-button" type="button" id="furniture-advanced">詳細な寸法・位置・素材</button>':''}</form>`;
 root.append(dialog);const form=dialog.querySelector('form'),picker=form.elements.color;
 function updatePalette(){for(const b of form.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',String(b.dataset.color.toLowerCase()===picker.value.toLowerCase()));}
 for(const b of form.querySelectorAll('[data-color]'))b.onclick=()=>{picker.value=b.dataset.color;updatePalette();};
 picker.addEventListener('input',updatePalette);
 dialog.querySelector('#close-furniture-edit').onclick=()=>dialog.close();
 dialog.querySelector('#furniture-advanced')?.addEventListener('click',()=>{dialog.close();openPanel('details');});
 form.onsubmit=e=>{
  e.preventDefault();const candidate=deep(slot),data=new FormData(form);
  const variant=data.get('variant'),current=variantForSlot(slot)?.key||slot.type;
  if(slot.dimensionSource!=='product'&&variant&&variant!==current){
   const v=furnitureVariants(slot.type).find(v=>v.key===variant),base=furnitureCatalog.find(v=>v.type===slot.type);
   candidate.modelKey=v?.key||slot.type;candidate.dimensions=v?deep(v.dimensions):{widthMm:base.widthMm,depthMm:base.depthMm,heightMm:base.heightMm};
  }
  candidate.appearance={...candidate.appearance,color:picker.value};
  const error=furnitureEditError(candidate,walking);if(error){form.querySelector('#walk-edit-feedback').textContent=error;return;}
  dialog.close();if(walking)walkSettingsOpen=false;applyFurnitureEdit(candidate,walking);
 };
 dialog.addEventListener('close',()=>{if(walking)walkSettingsOpen=false;dialog.remove();(walking?root.querySelector('#walk-furniture-edit'):root.querySelector('#quick-furniture-type'))?.focus({preventScroll:true});},{once:true});
 dialog.showModal();
}
function walkSelectionMarkup(){
 const slot=selectedWalkSlot();if(!slot)return '';
 const locked=slot.dimensionSource==='product',disabled=!furnitureEditAllowed(),resize=locked||disabled;
 const measure=(key,label)=>`<div class="walk-size-stepper"><button data-walk-adjust="${key}:-100" aria-label="${label}を10cm縮める" ${resize?'disabled':''}>−</button><span>${label}<strong>${Number.isFinite(slot.dimensions[key])?Math.round(slot.dimensions[key]/10)+'cm':'不明'}</strong></span><button data-walk-adjust="${key}:100" aria-label="${label}を10cm広げる" ${resize?'disabled':''}>＋</button></div>`;
 return `<div class="walk-furniture-tools" data-selected-slot="${escapeHtml(slot.id)}"><div class="walk-furniture-head"><strong>${escapeHtml(furnitureLabel(slot))}</strong><button id="walk-furniture-product" aria-label="${deployment.externalCommerce?'選択した家具の商品を探す':'選択した家具の購入候補を見る'}">${toolIcon('bag')}<span>商品</span></button><button id="walk-furniture-edit" aria-label="家具のタイプ・色を設定" ${disabled?'disabled':''}>${toolIcon('settings')}<span>タイプ・色</span></button><button id="walk-furniture-clear" aria-label="家具の選択を解除">${toolIcon('close')}</button></div><div class="walk-furniture-actions">${measure('widthMm','幅')}${measure('depthMm','奥行')}<button id="walk-furniture-rotate" aria-label="家具を15度回転" ${disabled?'disabled':''}>${toolIcon('rotate')}<span>15°</span></button></div></div>`;
}
function refreshWalkSelection(){
 const host=root.querySelector('#walk-furniture-selection');if(host){host.innerHTML=walkSelectionMarkup();host.hidden=!selectedWalkSlot();}
}
function selectWalkFurniture(id){
 if(walkPlacing||walkSettingsOpen||poseAnimation||doorAnimation)return;
 walkSelectedId=effectiveLayout()?.slots.some(s=>s.id===id)?id:null;
 experimentalViewport?.setSelectedSlot(walkSelectedId);
 if(!experimentalViewport)refreshScene();
 refreshWalkSelection();
}
function adjustWalkFurniture(key,delta){
 const slot=selectedWalkSlot();if(!slot)return;const candidate=deep(slot);
 if(key==='yaw')candidate.pose.yawMilliDeg=normalizeAngle((candidate.pose.yawMilliDeg||0)+delta);
 else if(slot.dimensionSource!=='product'&&['widthMm','depthMm'].includes(key)&&Number.isFinite(slot.dimensions[key])){
  // The dimensions are approximate. A fixed 10 cm step is easy to reverse.
  candidate.dimensions[key]=Math.max(100,Math.min(12000,slot.dimensions[key]+delta));
 }else return;
 const error=furnitureEditError(candidate,true);if(error){announce(error,true,false,1050);return;}
 applyFurnitureEdit(candidate,true);
}
function inspectorMarkup(forcePlan = false) {
  const slot = selectedSlot(), plan = currentPlan(), layout = currentLayout();
  if (slot && !forcePlan) {
    const effective=selectedEffectiveSlot()||slot, locked=effective.dimensionSource==='product', d = effective.dimensions || {};
    const sizeAttrs=locked?'readonly aria-readonly="true"':'required';
    return `<section class="inspector-section"><div class="section-heading"><div><span class="eyebrow">家具スロット</span><h2>${escapeHtml(furnitureLabel(slot))}</h2></div><button class="icon-button" id="delete-slot" aria-label="家具を削除" title="家具を削除">${toolIcon('trash')}</button></div><form id="slot-form" class="form-stack"><label>配置名<input name="layoutName" value="${escapeHtml(layout.body.name)}" maxlength="80"></label>${variantField(effective)}<div class="field-grid"><label>幅 <span>mm</span><input name="widthMm" type="number" min="1" step="1" value="${d.widthMm ?? ''}" ${sizeAttrs}></label><label>奥行き <span>mm</span><input name="depthMm" type="number" min="1" step="1" value="${d.depthMm ?? ''}" ${sizeAttrs}></label><label>高さ <span>mm</span><input name="heightMm" type="number" min="1" step="1" value="${d.heightMm ?? ''}" ${sizeAttrs}></label><label>回転 <span>度</span><input name="yawDeg" type="number" step="1" value="${(slot.pose.yawMilliDeg || 0) / 1000}"></label><label>X位置 <span>mm</span><input name="xMm" type="number" step="1" value="${slot.pose.xMm}"></label><label>Z位置 <span>mm</span><input name="zMm" type="number" step="1" value="${slot.pose.zMm}"></label></div><label class="color-row">色<input name="color" type="color" value="${colorFor(slot.type,slot.appearance)}"></label><label>素材<select name="material"><option value="wood" ${slot.appearance.material==='wood'?'selected':''}>木材</option><option value="fabric" ${slot.appearance.material==='fabric'?'selected':''}>布</option><option value="metal" ${slot.appearance.material==='metal'?'selected':''}>金属</option><option value="other" ${slot.appearance.material==='other'?'selected':''}>その他</option></select></label>${locked?'<p class="locked-dimensions-note">採用商品の実寸は固定です。商品候補を変更すると寸法が変わります。</p>':''}<button class="button button-dark button-full" type="submit">変更を適用</button></form>${slot.type==='chair'?'<div class="chair-slide-tools"><button class="button button-light" id="chair-tuck">机の下にしまう</button><button class="button button-light" id="chair-pull">椅子を引き出す</button><small>机の手前に向きを合わせ、脚・天板と移動経路に余裕がある場合に操作できます。抽象家具モデルのみ。</small></div>':''}<div class="micro-hint">キャンバスでドラッグ · 2Dではハンドルで回転・拡縮 · 矢印キーで移動 · Rキーで15°回転</div></section>`;
  }
  const vertexRows = plan.body.vertices.map((p,i) => `<div class="vertex-row"><span>点${i+1}</span><input aria-label="点${i+1} X mm" name="vx${i}" type="number" step="1" value="${p.xMm}"><input aria-label="点${i+1} Z mm" name="vz${i}" type="number" step="1" value="${p.zMm}"></div>`).join('');
  const older = olderLayoutsForPlan(plan);
  const oldLayoutMarkup = !layout && older.length ? `<div class="old-layouts"><strong>以前の間取りに配置案があります</strong><small>コピー後に新しい部屋に合うよう調整できます。</small>${older.map((item)=>`<button class="old-layout-button" data-migrate="${escapeHtml(item.documentId)}"><span>${escapeHtml(item.body.name)}</span><small>${item.body.slots.length} 点の家具をコピー</small><b>＋</b></button>`).join('')}</div>` : '';
  return `<section class="inspector-section"><div class="section-heading"><div><span class="eyebrow">間取り</span><h2>${escapeHtml(plan.body.name)}</h2></div><span class="mini-tag">${plan.body.measurementSource === 'assumed' ? '想定寸法' : '計測済み'}</span></div><form id="plan-form" class="form-stack"><label>間取り名<input name="name" value="${escapeHtml(plan.body.name)}" maxlength="80" required></label><label>天井高 <span>mm</span><input name="ceilingMm" type="number" min="1" step="1" value="${plan.body.ceilingMm ?? ''}"></label><div class="vertex-editor"><div class="vertex-header"><strong>部屋の輪郭</strong><span>X / Z · mm</span></div>${vertexRows}</div><button class="button button-dark button-full" type="submit">間取りを更新</button></form><div class="micro-hint">凹形も編集できます。点を時計回りに追加し、交差しない輪郭にしてください。</div></section>${oldLayoutMarkup}`;
}

function furnitureLibraryMarkup() {
  const categoryItems=furnitureInCategory(catalogCategory);
  return `<p class="panel-help">家具を床面へドラッグ。タップでも配置できます。</p><section class="inspector-section furniture-library"><div class="catalog-categories" role="group" aria-label="家具のカテゴリ">${furnitureCategories.map(category=>`<button type="button" data-catalog-category="${category.id}" aria-pressed="${category.id===catalogCategory}" class="${category.id===catalogCategory?'active':''}">${category.label}</button>`).join('')}</div><div class="catalog-grid">${categoryItems.map(item=>`<button class="catalog-item" data-add="${item.type}" title="${item.label}をドラッグまたはクリックで配置" style="--furniture-color:${item.color}"><span class="furniture-icon ${item.type}">${iconFor(item.type)}</span><span>${item.label}</span><small>${item.widthMm} × ${item.depthMm}</small></button>`).join('')}</div><p class="catalog-assumption">寸法は編集できる目安です。</p></section>`;
}

let setFilters = { tag: '', furnitureType: '', sort: 'priceAsc', page: 1 };
let productQuery = '';
const productSearchText = value => String(value??'').normalize('NFKC').toLocaleLowerCase('ja-JP').trim();

function makeMySet(layout, name = '新しいマイセット', mode = 'strict') {
  return {
    documentId: uid('myset'), revisionId: uid('sr'), version: 1, parentRevisionId: null, forkedFromRevisionId: null,
    projectId: state.project.id, createdAt: new Date().toISOString(),
    body: { schemaVersion: 1, name, layoutRevisionId: layout.revisionId, mode, tags: [], budgetMinor: null,
      choices: layout.body.slots.map((slot) => ({ slotId: slot.id, ownership: 'planned', selectedProductRevisionId: null, candidateProductRevisionIds: [] })) },
  };
}

function setForList() {
  const tag = setFilters.tag.trim().toLocaleLowerCase('ja-JP');
  return state.mySets.filter((set) => {
    const layout = layoutByRevision(set.body.layoutRevisionId);
    if (setFilters.furnitureType && !layout?.body.slots.some((slot) => slot.type === setFilters.furnitureType)) return false;
    if (tag && !set.body.tags.some((value) => value.toLocaleLowerCase('ja-JP').includes(tag))) return false;
    return true;
  }).map((set) => ({ set, summary: mySetSummary(set) }));
}

function confirmedAt(mySet) { return state.confirmations.find((item) => item.revisionId === mySet?.revisionId)?.confirmedAt || null; }

// Product candidates and purchase planning are separate views of the same data.
function purchaseFurnitureRows(layout,selected) {
 return (layout?.body.slots||[]).map(slot=>`<button class="purchase-furniture ${slot.id===selected?.id?'active':''}" data-purchase-slot="${escapeHtml(slot.id)}"><span>${escapeHtml(furnitureLabel(slot))}<small>${slot.dimensions.widthMm??'—'} × ${slot.dimensions.depthMm??'—'} mm</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="empty-list">家具を配置すると商品を探せます。</p>';
}
// A contextual referral is visually separate from editing. All links are ordinary,
 // user-initiated outbound navigation until a separately approved campaign is configured.
const diagnosticsEnabled=deployment.localDiagnostics&&new URLSearchParams(location.search).get('diagnostics')==='1';
const promotionDiagnostics=diagnosticsEnabled?createPromotionDiagnostics():null;
const promoObserver=diagnosticsEnabled&&typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>=.5&&document.visibilityState==='visible'){
  promotionDiagnostics.seen(entry.target.dataset.promotion);promoObserver.unobserve(entry.target);
 }
},{threshold:.5}):null;
function observePromotions(scope=root){
 if(!promoObserver)return;
 promoObserver.disconnect();
 for(const card of scope.querySelectorAll('[data-promotion]'))promoObserver.observe(card);
}
function countPromotionClick(e){
 const link=e.target.closest?.('a[data-promotion-provider]'),card=link?.closest('[data-promotion]');
 if(card&&(e.type==='click'||e.button===1))promotionDiagnostics.click(card.dataset.promotion,link.dataset.promotionProvider);
}
if(diagnosticsEnabled){
 root.addEventListener('click',countPromotionClick);
 root.addEventListener('auxclick',countPromotionClick);
}
function referralMarkup(placement,slot=null){
 if(!deployment.externalCommerce)return '';
 const links=promotionLinks(placement,slot);
 if(!links.length)return '';
 const property=placement==='plans'||placement==='new-plan';
 const title=property?'住まいを探す':prettyType(slot.type)+'を探す';
 return `<section class="shop-search-card ${property?'property-search-card':''}" data-promotion="${placement}" aria-label="${property?'不動産サイト':'ショップ検索'}"><div><small>外部サイト</small><strong>${escapeHtml(title)}</strong></div><div class="shop-search-links">${links.map(link=>`<a data-promotion-provider="${link.id}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="${escapeHtml(link.url)}">${escapeHtml(link.label)}で探す ↗</a>`).join('')}</div><small>${property?'気になる物件の間取り・寸法を確認して、配置案を作れます。':'家具の種類・おおよその幅で検索します。価格や適合は各サイトで確認してください。'}</small></section>`;
}
function shopSearchMarkup(slot){return slot?referralMarkup('products',effectiveLayout()?.slots.find(v=>v.id===slot.id)||slot):'';}
function openWalkProducts(){
 if(walkPlacing||walkSettingsOpen||poseAnimation||doorAnimation||document.querySelector('dialog[open]'))return;
 stopWalkHold();releaseMouseLook();walkSettingsOpen=true;
 const dialog=document.createElement('dialog');
 dialog.id='walk-products-dialog';dialog.className='room-dialog walk-products-dialog';dialog.setAttribute('aria-labelledby','walk-products-title');
 let selected=selectedWalkSlot()?.id||null;
 function show(){
  const layout=effectiveLayout(),slots=layout?.slots||[],slot=slots.find(v=>v.id===selected);
  const choice=choiceFor(currentMySet(),selected),products=choice?.candidateProductRevisionIds.map(productByRevision).filter(Boolean)||[];
  dialog.innerHTML=`<div class="dialog-top"><h2 id="walk-products-title">${deployment.externalCommerce?'家具・商品を探す':'購入候補'}</h2><button type="button" class="icon-button" id="close-walk-products" aria-label="閉じる">×</button></div>
  ${slot?`<div class="walk-product-context"><strong>${escapeHtml(furnitureLabel(slot))}</strong><small>${slot.dimensions.widthMm??'—'} × ${slot.dimensions.depthMm??'—'} mm</small><button type="button" id="walk-other-product" class="button button-light">別の家具</button></div>${referralMarkup('walk-products',slot)}
  ${products.length?`<section class="walk-purchase-candidates"><h3>購入候補</h3>${products.map(p=>{const url=deployment.externalCommerce?safeExternalUrl(p.body.sourceUrl):null;return `<div><span><strong>${escapeHtml(p.body.name)}</strong><small>${formatYen(p.body.price?.amountMinor)}${p.revisionId===choice.selectedProductRevisionId?' · 採用中':''}</small></span>${url?`<a class="button button-light" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="${escapeHtml(url)}">商品ページ ↗</a>`:''}</div>`;}).join('')}</section>`:''}
  <button class="button button-light button-full" type="button" id="walk-open-product-editor">配置モードで購入候補を編集</button>`:`<p class="panel-help">購入候補を見る家具を選んでください。</p><div class="purchase-list">${slots.map(v=>`<button type="button" class="purchase-furniture" data-walk-product-slot="${escapeHtml(v.id)}"><span>${escapeHtml(furnitureLabel(v))}<small>${v.dimensions.widthMm??'—'} × ${v.dimensions.depthMm??'—'} mm</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p>配置した家具がありません。配置モードで家具を追加してください。</p>'}</div>`}`;
  dialog.querySelector('#close-walk-products').onclick=()=>dialog.close();
  dialog.querySelector('#walk-other-product')?.addEventListener('click',()=>{selected=null;show();});
  dialog.querySelectorAll('[data-walk-product-slot]').forEach(b=>b.onclick=()=>{selected=b.dataset.walkProductSlot;show();});
  dialog.querySelector('#walk-open-product-editor')?.addEventListener('click',()=>{
   const id=selected;dialog.close();walkSettingsOpen=false;endWalk();activePanel='products';selectOnly(draft=>{draft.selection.slotId=id;});
   root.querySelector('#panel-title')?.focus({preventScroll:true});
  });
  observePromotions(dialog);
 }
 const focusTarget=document.activeElement;
 dialog.addEventListener('close',()=>{
  walkSettingsOpen=false;dialog.remove();observePromotions();
  if(canvasMode==='walk'&&focusTarget?.isConnected)focusTarget.focus({preventScroll:true});
 },{once:true});
 root.append(dialog);show();dialog.showModal();
}
function openPromotionDiagnostics(){
 const dialog=document.createElement('dialog');dialog.className='room-dialog';dialog.setAttribute('aria-labelledby','promotion-diagnostics-title');
 dialog.innerHTML=`<div class="dialog-top"><h2 id="promotion-diagnostics-title">外部リンクの動作確認</h2><button type="button" class="icon-button" aria-label="閉じる">×</button></div><p>このページを開いてからのローカル集計です。保存・外部送信はしません。</p><pre class="promotion-diagnostics">${escapeHtml(JSON.stringify(promotionDiagnostics.snapshot(),null,2))}</pre>`;
 dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});root.append(dialog);dialog.showModal();
}
function productEntryMarkup(product,choice,slot){
 const d=product.body.dimensions||{},included=choice?.candidateProductRevisionIds.includes(product.revisionId),url=deployment.externalCommerce?safeExternalUrl(product.body.sourceUrl):null;
 return `<article class="product-card"><div><strong>${escapeHtml(product.body.name)}</strong><small>${d.widthMm??'不明'} × ${d.depthMm??'不明'} × ${d.heightMm??'不明'} mm · ${formatYen(product.body.price?.amountMinor)}</small>${url?`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">商品ページ ↗</a>`:''}</div><button class="button button-light" data-add-candidate="${escapeHtml(product.revisionId)}" ${!slot||included?'disabled':''}>${included?'追加済み':'候補に追加'}</button></article>`;
}
function productsPanelMarkup(){
 const layout=currentLayout(),slot=selectedSlot(),mySet=currentMySet(),choice=choiceFor(mySet,slot?.id);
 const products=state.products.filter(p=>productSearchText(p.body.name).includes(productSearchText(productQuery))).sort((a,b)=>a.body.name.localeCompare(b.body.name,'ja'));
 const candidates=choice?.candidateProductRevisionIds.map(id=>productByRevision(id)).filter(Boolean)||[];
 return `<div class="commerce-simple"><section class="inspector-section"><h3>${slot?'選択中：'+escapeHtml(furnitureLabel(slot)):'家具を選ぶ'}</h3>${slot?`<details><summary>別の家具を選ぶ</summary><div class="purchase-list">${purchaseFurnitureRows(layout,slot)}</div></details>`:`<div class="purchase-list">${purchaseFurnitureRows(layout,slot)}</div>`}</section>${shopSearchMarkup(slot)}
 ${slot?`<section class="inspector-section"><h3>この家具の購入候補</h3>${candidates.length?candidates.map(p=>`<div class="candidate-card"><button class="candidate-row ${choice.selectedProductRevisionId===p.revisionId?'active':''}" data-select-product="${escapeHtml(p.revisionId)}"><span><strong>${escapeHtml(p.body.name)}</strong><small>${formatYen(p.body.price?.amountMinor)}</small></span><span>${choice.selectedProductRevisionId===p.revisionId?'採用中':'採用'}</span></button><button class="candidate-remove" data-remove-candidate="${escapeHtml(p.revisionId)}" aria-label="候補から外す">×</button></div>`).join(''):'<p class="empty-list">候補を追加するとここに表示されます。</p>'}${mySet?.body.mode==='proposal'&&choice?.selectedProductRevisionId?'<button class="button button-light button-full" id="apply-product-dimensions">採用商品の寸法で派生案を作成</button>':''}</section>`:''}
 <section class="inspector-section"><h3>登録済み商品</h3><form id="product-search" class="product-search" role="search"><div><input id="product-query" name="query" value="${escapeHtml(productQuery)}" placeholder="商品名で検索" maxlength="120" type="search" aria-label="商品名"><button class="button button-light" type="submit">検索</button>${productQuery?'<button class="button button-light" type="button" id="clear-product-search">解除</button>':''}</div></form><div class="product-list">${products.map(p=>productEntryMarkup(p,choice,slot)).join('')||'<p class="empty-list">登録商品はありません。</p>'}</div><details><summary>＋ 商品・寸法・価格を登録</summary><form id="product-form" class="form-stack"><label>商品名<input name="name" maxlength="120" required></label>${deployment.externalCommerce?'<label>商品URL（任意）<input name="url" type="url" placeholder="https://"></label>':''}<div class="field-grid"><label>幅 <span>mm</span><input name="width" type="number" min="1" step="1"></label><label>奥行き <span>mm</span><input name="depth" type="number" min="1" step="1"></label><label>高さ <span>mm</span><input name="height" type="number" min="1" step="1"></label><label>価格 <span>円</span><input name="price" type="number" min="0" step="1"></label></div><button class="button button-dark button-full">登録する</button></form></details></section></div>`;
}
function setsPanelMarkup(){
 const mySet=currentMySet(),layout=currentLayout(),summary=mySet?mySetSummary(mySet):null,confirmed=confirmedAt(mySet);
 const {rows,page,pageCount}=pageMySets(setForList(),setFilters.sort,setFilters.page);setFilters.page=page;
 const listRows=rows.map(({set,summary})=>`<button class="myset-row ${set.documentId===mySet?.documentId?'active':''}" data-open-myset="${escapeHtml(set.documentId)}"><span><strong>${escapeHtml(set.body.name)}</strong><small>${summary.quantities.planned}点 購入予定</small></span><b>${formatYen(summary.knownSubtotalMinor)}</b></button>`).join('');
 const layoutOptions=layoutsForPlan().map(item=>`<option value="${escapeHtml(item.documentId)}" ${item.documentId===layout?.documentId?'selected':''}>${escapeHtml(item.body.name)}</option>`).join('');
 const blocking=currentIssues().some(v=>v.severity==='BLOCK'||v.severity==='UNKNOWN'||(mySet?.body.mode==='strict'&&v.code==='SLOT_LIMIT'));
 return `<div class="commerce-simple"><section class="inspector-section"><h3>この配置の購入リスト</h3>${summary?`<div class="set-summary"><span>購入予定の合計</span><strong>${formatYen(summary.knownSubtotalMinor)}</strong><small>${summary.unknownCount?'価格・購入区分が未定 '+summary.unknownCount+'件':'金額確定'}${mySet.body.budgetMinor!=null?' · 予算 '+formatYen(mySet.body.budgetMinor):''}</small></div><div>${layout.body.slots.map(slot=>{
   const choice=choiceFor(mySet,slot.id),product=productByRevision(choice?.selectedProductRevisionId);
   return `<div class="set-purchase-line"><div><strong>${escapeHtml(furnitureLabel(slot))}</strong><small>${product?escapeHtml(product.body.name)+' · '+formatYen(product.body.price?.amountMinor):'商品未選択'}</small></div><select aria-label="${escapeHtml(furnitureLabel(slot))}の購入区分" data-ownership="${escapeHtml(slot.id)}">${[['planned','購入予定'],['owned','所有済み'],['undecided','未定']].map(([v,n])=>`<option value="${v}" ${(choice?.ownership||'planned')===v?'selected':''}>${n}</option>`).join('')}</select><button class="button button-light" data-purchase-slot="${escapeHtml(slot.id)}" data-open-products>商品を見る</button></div>`;
 }).join('')}</div><details><summary>予算・名前・詳細設定</summary><form id="myset-form" class="form-stack"><label>セット名<input name="name" maxlength="80" value="${escapeHtml(mySet.body.name)}" required></label><label>予算 <span>円</span><input name="budget" type="number" min="0" step="1" value="${mySet.body.budgetMinor??''}"></label><label>配置案<select name="layoutId">${layoutOptions}</select></label><label>モード<select name="mode"><option value="strict" ${mySet.body.mode==='strict'?'selected':''}>厳密</option><option value="proposal" ${mySet.body.mode==='proposal'?'selected':''}>提案</option></select></label><label>タグ（カンマ区切り）<input name="tags" value="${escapeHtml(mySet.body.tags.join(', '))}"></label><button class="button button-dark button-full">更新</button></form><button id="duplicate-myset" class="button button-light button-full">配置案ごと複製</button><button id="confirm-myset" class="button button-light button-full" ${blocking||confirmed||dirty()?'disabled':''}>${confirmed?'確定済み':dirty()?'保存後に確定':'版を確定'}</button></details>`:'<p class="empty-list">家具と購入候補をまとめて管理します。</p><button class="button button-dark button-full" id="create-myset">購入リストを作る</button>'}</section>
 <section class="inspector-section"><h3>保存したマイセット</h3><div class="myset-list">${listRows||'<p class="empty-list">まだありません。</p>'}</div>${pageCount>1?`<div class="list-pagination"><button data-page="prev" ${page===1?'disabled':''}>前へ</button><span>${page} / ${pageCount}</span><button data-page="next" ${page===pageCount?'disabled':''}>次へ</button></div>`:''}<details><summary>絞り込み・並べ替え</summary><div class="commerce-filters"><label>タグ<input id="set-filter-tag" value="${escapeHtml(setFilters.tag)}"></label><label>家具<select id="set-filter-type"><option value="">すべて</option>${catalog.map(item=>`<option value="${item.type}" ${setFilters.furnitureType===item.type?'selected':''}>${item.label}</option>`).join('')}</select></label><label>金額順<select id="set-sort"><option value="priceAsc" ${setFilters.sort==='priceAsc'?'selected':''}>安い順</option><option value="priceDesc" ${setFilters.sort==='priceDesc'?'selected':''}>高い順</option></select></label></div></details></section></div>`;
}
// Automatically create a purchase list when the user first adds a product.
function ensurePurchaseChoice(draft,slotId){
 const layout=draft.layouts.find(v=>v.documentId===draft.selection.layoutId);if(!layout?.body.slots.some(v=>v.id===slotId))return null;
 let set=draft.mySets.find(v=>v.documentId===draft.selection.mySetId&&v.body.layoutRevisionId===layout.revisionId)||draft.mySets.find(v=>v.body.layoutRevisionId===layout.revisionId);
 if(!set){set=makeMySet(layout,layout.body.name+' のマイセット');draft.mySets.push(set);}
 draft.selection.mySetId=set.documentId;
 let choice=choiceFor(set,slotId);if(!choice){choice={slotId,ownership:'planned',selectedProductRevisionId:null,candidateProductRevisionIds:[]};set.body.choices.push(choice);}
 return choice;
}

function iconFor(type) {
  // Small toolbar pictograms, independent of the full-size furniture geometry.
  const paths={
    desk:'M3 8h18v3H3zM5 11v10m14-10v10',
    diningTable:'M2 7h20v4H2zM5 11v10m14-10v10M7 15h10',
    lowTable:'M3 11h18v4H3zM6 15v5m12-5v5',
    chair:'M7 3h10v10H7zM5 13h14v4H5zM7 17v4m10-4v4',
    sofa:'M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M2 11h4v6h12v-6h4v9H2zM12 8v9',
    armchair:'M7 5h10l2 8M5 13l2-8M3 12h4v6h10v-6h4v8H3z',
    bed:'M3 4h3v16M6 10h5V7H6m5 3h9v8H6m14 0v3',
    bookshelf:'M4 3h16v18H4zM4 9h16M4 15h16M8 3v6m7 6v6M8 9v6',
    cabinet:'M3 4h18v16H3zM12 4v16M9 11v3m6-3v3',
    wardrobe:'M4 2h16v20H4zM12 2v20M9 10v4m6-4v4',
    dresser:'M3 4h18v16H3zM3 9h18M3 15h18M10 7h4m-4 5h4m-4 6h4',
    tvStand:'M3 10h18v9H3zM12 10v9M5 19v2m14-2v2M9 14h1m4 0h1',
    rug:'M3 5h18v14H3zM6 8h12v8H6zM5 3v2m5-2v2m4-2v2m5-2v2M5 19v2m5-2v2m4-2v2m5-2v2',
    loftBed:'M3 3v18m18-18v18M3 7h18v5H3zm12 5v9m4-9v9m-4-5h4',
    refrigerator:'M6 2h12v20H6zM6 8h12M9 4v2m0 5v4',
    washingMachine:'M3 3h18v18H3zM3 8h18M7 5h2m5 0h3M12 10a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9',
    floorLamp:'M8 3h8l3 6H5zM12 9v11M7 21h10',
    television:'M3 3h18v13H3zM9 16v3m6-3v3M6 20h12'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[type]||'M4 5h16v14H4z'}"/></svg>`;
}


function toolIcon(name) {
  const paths = {
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 13h9V3M12 13l9 0M12 13v8"/>',
    chair: '<path d="M6 10V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M4 10h16v7H4zM6 17v4M18 17v4"/>',
    bag: '<path d="M5 8h14l2 13H3zM8 8V6a4 4 0 0 1 8 0v2"/>',
    layers: '<path d="m12 3 10 6-10 6L2 9zM2 13l10 6 10-6M2 17l10 6 10-6"/>',
    wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18M16 13h5v4h-5a2 2 0 0 1 0-4Z"/>',
    hand: '<path d="M7 12V7a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7c-4 0-5-2-7-5l-2-3a1.5 1.5 0 0 1 3-1z"/>',
    person: '<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7m-5-4 5 2 5-2m-5 4-4 6m4-6 4 6"/>',
    orbit: '<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-25 12 12)"/>',
    select: '<path d="m5 3 14 10-7 1-3 7z"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v8h8"/>',
    undo: '<path d="M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2"/>',
    redo: '<path d="m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2m10-10 2-2"/><circle cx="12" cy="12" r="8"/>',
    exit: '<path d="M10 4H4v16h6M8 12h13m-5-5 5 5-5 5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    fit: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>',
  };
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.layout}</svg>`;
}

function fixturePanelMarkup(){
 const items=wallFixtures(currentPlan().body);
 return `<section class="inspector-section fixture-panel"><h3>建具・設備</h3><p class="panel-help">追加するものを選び、壁をタップします。</p><div class="fixture-tools">${Object.entries(fixtureLabels).map(([kind,label])=>`<button class="button button-light" data-add-fixture="${kind}">＋ ${label}</button>`).join('')}</div>${items.length?`<div class="fixture-list">${items.map(item=>`<button class="button button-light" data-edit-fixture="${escapeHtml(item.id)}">${fixtureLabels[item.kind]||'開口'} ›</button>`).join('')}</div>`:''}</section>`;
}
function beginFixture(kind,id=null){
 fixtureTool={kind,id};selectedFixtureId=id;state.selection.slotId=null;activePanel=null;placementType=null;view='2d';canvasMode='select';render();
}
function chooseFixture(id){
 if(!wallFixtures(currentPlan().body).some(v=>v.id===id))return;
 fixtureTool=null;selectedFixtureId=id;state.selection.slotId=null;activePanel=null;view='2d';canvasMode='select';render();
}
function finishFixture(point){
 const tool=fixtureTool;if(!tool)return;
 const plan=currentPlan().body,prior=wallFixtures(plan).find(v=>v.id===tool.id),item=placeWallFixture(plan,tool.kind,point,tool.id||uid(tool.kind),prior);
 if(!item){announce('空いている壁を選んでください',true,false,1600);return;}
 fixtureTool=null;selectedFixtureId=item.id;
 commit(draft=>{const target=draft.floorPlans.find(v=>v.documentId===draft.selection.floorPlanId).body,key=item.kind==='outlet'?'outlets':'openings';
  target[key]=[...(target[key]||[]).filter(v=>v.id!==item.id),item];
 });
 announce(prior?'位置を変更しました':'追加しました',false,true);
}
function plansPanelMarkup() {
  const plan = currentPlan(), layout = currentLayout();
  return `<section class="inspector-section project-plans"><p class="panel-help">${escapeHtml(state.project.name)} · ${state.floorPlans.length} 間取り / ${state.layouts.length} 配置案</p>
    <div class="list-heading"><h3>間取り</h3><button id="add-plan" class="button button-light" aria-label="間取りを追加">＋ 追加</button></div>
    <div class="plan-list">${state.floorPlans.map((entry) => `<button class="plan-row ${entry.documentId===plan?.documentId?'active':''}" data-plan="${escapeHtml(entry.documentId)}"><span class="plan-glyph">${toolIcon('layout')}</span><span><strong>${escapeHtml(entry.body.name)}</strong><small>${fmt(planDimensions(entry).widthMm)} × ${fmt(planDimensions(entry).depthMm)} mm</small></span></button>`).join('')}</div>
    ${referralMarkup('plans')}
    <div class="list-heading layout-heading"><h3>配置案</h3><button id="add-layout" class="button button-light" aria-label="配置案を追加">＋ 追加</button></div>
    <div class="layout-list">${layoutsForPlan().map((entry) => `<button class="layout-row ${entry.documentId===layout?.documentId?'active':''}" data-layout="${escapeHtml(entry.documentId)}"><span>${toolIcon('layers')}</span><span><strong>${escapeHtml(entry.body.name)}</strong><small>${entry.body.slots.length} 点</small></span></button>`).join('') || '<p>配置案がありません</p>'}</div>
    </section>${fixturePanelMarkup()}${inspectorMarkup(true)}`;
}

function budgetPanelMarkup() {
  const mySet = currentMySet();
  if (!mySet) return '<p class="panel-help">予算はマイセット単位で管理します。</p><button id="create-myset" class="button button-dark button-full">この配置からマイセットを作成</button>';
  const summary = mySetSummary(mySet), budget = mySet.body.budgetMinor;
  return `<section class="inspector-section"><h3>${escapeHtml(mySet.body.name)}</h3><p class="panel-help">マイセットの既存予算・商品価格を集計します。家具別の予算配分は今後の機能です。</p>
    <div class="budget-overview"><span>購入予定の既知小計</span><strong>${formatYen(summary.knownSubtotalMinor)}</strong><small>${summary.unknownCount ? `金額・区分が未定 ${summary.unknownCount} 件` : '未確定の金額はありません'}</small>
    <div>設定予算 <b>${formatYen(budget)}</b></div>${budget != null ? `<div>既知小計との差額 <b class="${budget < summary.knownSubtotalMinor ? 'over-budget':''}">${formatYen(budget-summary.knownSubtotalMinor)}</b></div>` : ''}</div>
    <form id="budget-form" class="form-stack"><label>セット予算 <span>円</span><input name="budget" type="number" min="0" step="1" value="${budget??''}"></label><button class="button button-dark button-full">予算を更新</button></form></section>
    <section class="inspector-section"><h3>購入予定と所有区分</h3><div class="budget-items">${mySet.body.choices.map(choice=>{const slot=currentLayout()?.body.slots.find(x=>x.id===choice.slotId);const product=choice.selectedProductRevisionId && productByRevision(choice.selectedProductRevisionId);return `<div><span>${escapeHtml(prettyType(slot?.type||'家具'))}<small>${escapeHtml(product?.body.name||'商品未選択')}</small></span><b>${choice.ownership==='owned'?'所有済み':choice.ownership==='undecided'?'未定':formatYen(product?.body.price?.amountMinor)}</b></div>`;}).join('')}</div><button class="button button-light button-full" data-panel-open="products">商品を確認</button></section>`;
}
function validationPanelMarkup(issueCount) {
  return `<section class="inspector-section validation-section"><div class="section-heading"><h3>配置チェック</h3><span class="validation-count ${issueCount?'has-issues':''}">${issueCount}</span></div>${issueMarkup()}<p class="validation-note">寸法上の検討用です。施工や耐荷重の適合は判定しません。</p></section>`;
}
const panelTitles = { plans: '間取り・配置案', furniture: '家具を追加', details: '家具の設定', products: '商品候補', sets: 'マイセット', budget: '予算', issues: '配置チェック', walk: '動線シミュレーション' };
function panelMarkup(issueCount) {
  if (!activePanel) return '';
  let content = '';
  if (activePanel==='plans') content = plansPanelMarkup();
  else if (activePanel==='furniture') content = furnitureLibraryMarkup();
  else if (activePanel==='details') content = selectedSlot() ? inspectorMarkup() : '<p class="panel-help">キャンバスで家具を選択してください。</p>';
  else if (activePanel==='budget') content = budgetPanelMarkup();
  else if (activePanel==='walk') content = walkPanelMarkup();
  else if (activePanel==='issues') content = validationPanelMarkup(issueCount);
  else if(activePanel==='products')content=productsPanelMarkup();
  else if(activePanel==='sets')content=setsPanelMarkup();
  return `<aside class="inspector tool-panel panel-${activePanel}" aria-label="${panelTitles[activePanel]}" id="tool-panel" data-active-panel="${activePanel}">
    <header class="panel-header"><span class="sheet-handle" aria-hidden="true"></span><h2 id="panel-title" tabindex="-1">${panelTitles[activePanel]}</h2><button class="icon-button" id="close-panel" aria-label="パネルを閉じる">${toolIcon('close')}</button></header>
    <div class="inspector-content">${content}</div></aside>`;
}
function avatarForLayout(){
  return avatar&&avatar.layoutId===currentLayout()?.documentId&&avatar.planId===currentPlan()?.documentId?avatar:null;
}
function currentWalkWorld(){return walkWorld(currentPlan()?.body,walkLayout(),enhancedWalk()&&!walkWebglFailed?doorAngles:null);}
function availableDoors(){
 return experimentalViewport&&avatarForLayout()&&!walkPlacing&&!walkWebglFailed?doorFrames(currentPlan().body):[];
}
function updateDoorControl(){
 const button=root.querySelector('#walk-door');if(!button)return;
 const frames=availableDoors(),frame=frames[0],angle=frame?(doorAngles[frame.id]||0):0;
 button.hidden=!frame;button.disabled=!!doorAnimation||!!poseAnimation;
 button.textContent=frames.length>1?'ドアを操作':angle>.01?'ドアを閉じる':'ドアを開く';
 button.dataset.doorAngle=String(Math.round(angle));
}
function chooseDoor(){
 const frames=availableDoors();
 if(frames.length===1){toggleDoor(frames[0]);return;}
 if(!frames.length||doorAnimation||poseAnimation)return;
 stopWalkHold();releaseMouseLook();
 const dialog=document.createElement('dialog');dialog.className='room-dialog walk-settings-dialog';dialog.setAttribute('aria-label','ドアを選ぶ');
 dialog.innerHTML='<div class="dialog-top"><h2>ドアを選ぶ</h2><button type="button" class="icon-button" aria-label="閉じる">×</button></div>';
 dialog.querySelector('button').onclick=()=>dialog.close();
 frames.forEach((frame,i)=>{const button=document.createElement('button');button.className='button button-light button-full';button.textContent='ドア '+(i+1)+' · '+((doorAngles[frame.id]||0)>.01?'閉じる':'開く');button.onclick=()=>{dialog.close();toggleDoor(frame);};dialog.append(button);});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});root.append(dialog);dialog.showModal();
}
function cancelDoorAnimation(){
 if(!doorAnimation)return;
 cancelAnimationFrame(doorAnimation.raf);doorAnimation=null;
}
function toggleDoor(frame){
 if(!frame||doorAnimation||poseAnimation)return;
 const from=doorAngles[frame.id]||0,target=from>.01?0:frame.maxAngle;
 const result=doorSweep(currentPlan().body,walkLayout(),frame,from,target,{angles:doorAngles});
 if(Math.abs(result.angle-from)<.01){announce(result.reason==='寸法未確定'?'家具寸法が未確定のためドアの開閉を判定できません':'ドアが'+(result.reason||'物体')+'に接触しています',true,false,1050);return;}
 stopWalkHold();const start=performance.now(),duration=Math.max(180,Math.min(540,Math.abs(result.angle-from)*6));
 const anim={raf:0};doorAnimation=anim;updateDoorControl();
 const tick=now=>{
  if(doorAnimation!==anim||!experimentalViewport)return;
  const t=Math.min(1,(now-start)/duration),eased=t*t*(3-2*t);
  doorAngles[frame.id]=from+(result.angle-from)*eased;
  experimentalViewport.setDoors(doorAngles,false);refreshScene();
  if(t<1){anim.raf=requestAnimationFrame(tick);return;}
  doorAnimation=null;updateDoorControl();
  if(result.reason)announce('ドアは約'+Math.round(result.angle)+'°まで · '+result.reason+'に接触',true,false,1050);
 };
 anim.raf=requestAnimationFrame(tick);
}
function avatarSvg(pos,scale,orbital=false){
  const a=avatarForLayout();if(!a)return '';
  const point=pos(a.xMm,a.zMm),r=Math.max(5,walkBody.widthMm*scale/2),icon=Math.max(8,Math.min(16,r*.65));
  return `<g class="walk-avatar" data-avatar-x="${a.xMm}" data-avatar-z="${a.zMm}" aria-label="歩行人物" transform="translate(${point.x} ${point.y})"><circle r="${r}" class="avatar-footprint"/><g transform="rotate(${orbital?0:a.yaw*180/Math.PI}) scale(${icon/12})"><path d="M-4 -14H4V-8H8V4H4V12H-1V5H-3V12H-8V4H-11V-5H-5V-8H-4Z" fill="#304c45" stroke="#fffefa" stroke-width="1.1"/><rect x="-4" y="-13" width="8" height="6" fill="#eac2a0"/><path d="M-5 -18L0 -23L5 -18" fill="none" stroke="#d8835e" stroke-width="2.4" stroke-linecap="round"/></g></g>`;
}
function ensureAvatar(){
  const world=currentWalkWorld(), existing=avatarForLayout();
  if(existing&&(walkPose||clearance(world,walkBody,existing).ok))return true;
  const start=findWalkStart(world,walkBody);
  if(!start){announce('この体格で人物を置ける場所を見つけられません。体格や配置を見直してください。',true);return false;}
  const look=world.obstacles.filter(b=>b.kind!=='door'&&b.yMm<walkBody.heightMm).sort((a,b)=>Math.hypot(a.xMm-start.xMm,a.zMm-start.zMm)-Math.hypot(b.xMm-start.xMm,b.zMm-start.zMm))[0];
  const yaw=look?Math.atan2(look.xMm-start.xMm,look.zMm-start.zMm):0;
  setAvatarAt(start,yaw);return true;
}
function setAvatarAt(start,yaw=null){
  clearFamily();
  const world=currentWalkWorld(),nearest=world.obstacles.filter(b=>b.kind!=='door'&&b.yMm<walkBody.heightMm).sort((a,b)=>Math.hypot(a.xMm-start.xMm,a.zMm-start.zMm)-Math.hypot(b.xMm-start.xMm,b.zMm-start.zMm))[0];
  if(yaw===null)yaw=nearest?Math.atan2(nearest.xMm-start.xMm,nearest.zMm-start.zMm):0;
  walkPose=null;avatar={...start,yaw,pitch:DEFAULT_LOOK_PITCH,layoutId:currentLayout()?.documentId,planId:currentPlan()?.documentId};walkBlocked=null;
}
function startWalk(mode,place=false){
  fixtureTool=null;selectedFixtureId=null;
  if(canvasMode==='walk'&&!place&&!walkPlacing&&!walkSettingsOpen&&view===mode)return;
  if(canvasMode!=='walk'){doorAngles=Object.create(null);walkWebglFailed=false;walkSelectedId=null;}
  if(!ensureAvatar())return;
  if(place&&walkPose&&!standUp())return;
  if(canvasMode!=='walk'){walkWebglFailed=false;lastWalkViewName=null;walkPerspective=enhancedWalk()?'tps':'fps';walkReturn={view,canvasMode,focusView,canvasZoom,canvasPan:{...canvasPan}};}
  stopWalkHold();activePanel=null;placementType=null;canvasMode='walk';walkPlacing=place;walkSettingsOpen=false;view=mode==='walk'?'walk':'2d';canvasZoom=1;canvasPan={x:0,y:0};render();
}
function endWalk(){
  walkSelectedId=null;cancelPoseAnimation();clearFamily();
  if(walkPose)standUp();
  stopWalkHold();walkPlacing=false;walkSettingsOpen=false;walkBlocked=null;activePanel=null;
  cancelDoorAnimation();doorAngles=Object.create(null);
  const previous=walkReturn;walkReturn=null;
  view=previous?.view==='3d'?'3d':'2d';canvasMode=previous?.canvasMode==='walk'?'select':previous?.canvasMode||'select';focusView=!!previous?.focusView;canvasZoom=previous?.canvasZoom||1;canvasPan=previous?.canvasPan||{x:0,y:0};render();
  root.querySelector('#person-drop')?.focus({preventScroll:true});
}
// Feedback only when contact begins; a held input must not keep the toast alive.
function reportWalkContact(reason){
 if(reason&&reason!==walkBlocked)announce((reason==='person'?'人物':reason)+'に接触',true,false,1050);
 walkBlocked=reason;
}
function poseActionLabel(){return poseAnimation?'移動中…':walkPose?.loft?'はしごを降りる':walkPose?'立つ':null;}
function refreshScene(){
  updateExperimentalWalkCamera();
  const scene=root.querySelector('.room-canvas');
  if(scene&&!experimentalViewport)scene.outerHTML=roomSvgMarkup();
  applyCanvasViewport();
  const hud=root.querySelector('.walk-hud'),a=avatarForLayout();if(hud&&a){hud.dataset.walkX=a.xMm;hud.dataset.walkZ=a.zMm;hud.dataset.walkYaw=a.yaw;hud.dataset.walkPitch=a.pitch;hud.dataset.walkPose=walkPose?.kind||'stand';}
  const action=root.querySelector('#walk-action');if(action){
    const option=walkPose?null:poseOption(currentWalkWorld(),effectiveLayout(),walkBody,a);
    action.textContent=poseActionLabel()||option?.label||'アクションなし';
    action.disabled=!!poseAnimation||(!walkPose&&!option);
  }
  const alt=root.querySelector('#walk-action-alt');if(alt){alt.hidden=!!walkPose||!!poseAnimation||!poseOption(currentWalkWorld(),effectiveLayout(),walkBody,a,'sofa-bed');}
  updateDoorControl();
  const mini=root.querySelector('.walk-minimap');if(mini&&a)mini.innerHTML=walkMinimap(currentWalkWorld(),a,[]);
}
function stepPerson(direction){
  if(canvasMode!=='walk'||walkPlacing||walkSettingsOpen||doorAnimation||poseAnimation||!avatarForLayout())return;
  if(rolling()){if(direction==='roll-left'||direction==='roll-right')applyFpsInput(0,direction==='roll-left'?-1:1,100);return;}
  if(walkPose)return;
  const a=avatar;let forward=0,right=0;
  if(direction==='forward')forward=1;if(direction==='back')forward=-1;if(direction==='left')right=-1;if(direction==='right')right=1;
  if(direction==='turn-left'||direction==='turn-right'){a.yaw+=(direction==='turn-left'?-1:1)*Math.PI/12;walkBlocked=null;refreshScene();return;}
  movePerson(forward,right,120);
}
function movePerson(forward,right,step=120){
  if(canvasMode!=='walk'||walkPlacing||walkSettingsOpen||doorAnimation||poseAnimation||walkPose||!avatarForLayout()||(!forward&&!right))return;
  const a=avatar,world=currentWalkWorld();
  const v=walkVector(forward,right,view==='walk'?a.yaw:0,step);
  if(view!=='walk')a.yaw=Math.atan2(v.xMm,v.zMm);
  const result=family.length?(()=>{const p=stepPeople(world,[familySelf(),...family],{self:{dx:v.xMm,dz:v.zMm}})[0];return {position:{xMm:p.xMm,zMm:p.zMm},blocked:p.blocked};})():walkStep(world,walkBody,a,v.xMm,v.zMm);
  if(result.position.xMm!==a.xMm||result.position.zMm!==a.zMm){
    Object.assign(a,result.position);
  }
  reportWalkContact(result.blocked);refreshScene();
}
function placeWalker(event,svg){
  const target=localCoordinates(event,svg),result=clearance(currentWalkWorld(),walkBody,target);
  if(!result.ok){walkBlocked=result.reason;announce('この位置には人物を置けません。',true);return;}
  setAvatarAt(target);walkPlacing=false;walkBlocked=null;startWalk('walk');
}
function stopButtonHold(){if(walkTimer){clearInterval(walkTimer);walkTimer=null;}}
function fpsReady(){return canvasMode==='walk'&&(view==='walk'||(enhancedWalk()&&view==='2d'))&&!walkPlacing&&!walkSettingsOpen&&!doorAnimation&&!poseAnimation&&!!avatarForLayout();}
function fpsInput(){
  const key=walkKeyVector(fpsKeys);
  if(rolling())return {forward:0,right:key.right};
  return Math.hypot(fpsStick.forward,fpsStick.right)>0?fpsStick:key;
}
function stopFpsTimer(){if(fpsTimer!==null){clearInterval(fpsTimer);fpsTimer=null;}}
function canMovePose(){return !walkPose||(enhancedWalk()&&['bed','floor'].includes(walkPose.kind));}
function fpsTick(){
  const now=performance.now(),elapsed=Math.min(80,Math.max(0,now-fpsLast));fpsLast=now;
  if(!fpsReady()||!canMovePose()){stopWalkHold();return;}
  const {forward,right}=fpsInput();
  if(!forward&&!right){stopFpsTimer();return;}
  applyFpsInput(forward,right,elapsed);
}
function applyFpsInput(forward,right,elapsed){
  if(walkPose&&['bed','floor'].includes(walkPose.kind)&&canMovePose()){const slot=effectiveLayout().slots.find(s=>s.id===walkPose.slotId);if(!right)return;const lateral=rollInput(walkPose.yaw,right,view==='2d');const v=rollVector(walkPose.yaw,lateral,elapsed);const result=walkPose.kind==='bed'?lyingStep(slot,walkBody,avatar,v.xMm,v.zMm):floorLyingStep(currentWalkWorld(),walkBody,avatar,walkPose.yaw,v.xMm,v.zMm);const distance=Math.hypot(result.position.xMm-avatar.xMm,result.position.zMm-avatar.zMm);Object.assign(avatar,result.position);walkPose.roll=(walkPose.roll||0)+Math.sign(lateral)*distance/Math.max(1,walkBody.widthMm)*Math.PI;reportWalkContact(result.blocked);refreshScene();return;}
  if(view==='2d'){movePerson(forward,right,FPS_SPEED*elapsed/1000);return;}
  if(Math.hypot(fpsStick.forward,fpsStick.right)>0){
    const next=fpsPadStep(avatar.yaw,fpsStick,elapsed/1000);
    avatar.yaw=next.yaw;
    if(next.forward||next.right)movePerson(next.forward,next.right,FPS_SPEED*elapsed/1000);
    else {walkBlocked=null;refreshScene();}
  }else movePerson(forward,right,FPS_SPEED*elapsed/1000);
}
function updateFpsMotion(immediate=false){
  const {forward,right}=fpsInput();
  if(!fpsReady()||!canMovePose()||(!forward&&!right)){stopFpsTimer();return;}
  if(immediate)applyFpsInput(forward,right,FPS_TICK);
  if(fpsTimer===null){fpsLast=performance.now();fpsTimer=setInterval(fpsTick,FPS_TICK);}
}
function stopWalkHold(){
  stopButtonHold();fpsKeys.clear();stopFpsTimer();
  cancelFpsStick?.();fpsStick={forward:0,right:0};
}
function releaseMouseLook(){
  if(document.pointerLockElement===lockedLook&&lockedLook)document.exitPointerLock?.();
}
function lookBy(dx,dy){
  if(!fpsReady()||view==='2d'||!Number.isFinite(dx)||!Number.isFinite(dy))return;
  avatar.yaw+=dx*.008;
  const limit=walkPose&&walkPose.kind!=='sit'?Math.PI*.48:Math.PI/4;
  avatar.pitch=Math.max(-limit,Math.min(limit,avatar.pitch-dy*.006));refreshScene();
}
function bindFpsControls(){
  const stick=root.querySelector('#walk-joystick'), knob=stick?.querySelector('.joystick-knob');
  if(stick&&knob){
    const zone=stick.closest('.walk-stick-group')||stick;
    let pointer=null,origin=null,touch=false;
    const reset=()=>{
      const id=pointer;pointer=null;origin=null;fpsStick={forward:0,right:0};
      knob.style.transform='translate(-50%,-50%)';stick.style.transform='';stick.classList.remove('joystick-active');
      if(id!==null&&zone.hasPointerCapture(id))zone.releasePointerCapture(id);
      updateFpsMotion();
    };
    cancelFpsStick=reset;
    const update=e=>{
      if(!origin)return;
      const r=origin.radius,dx=e.clientX-origin.x,dy=e.clientY-origin.y,length=Math.hypot(dx,dy),scale=length>r?r/length:1;
      const previous=fpsStick;fpsStick=joystickVector(dx,dy,r,touch ? .09 : .12);
      knob.style.transform='translate(-50%,-50%) translate('+dx*scale+'px,'+dy*scale+'px)';
      const first=!previous.forward&&!previous.right;
      updateFpsMotion(first);
    };
    zone.addEventListener('pointerdown',e=>{
      if(pointer!==null||e.button!==0||!fpsReady()||!canMovePose())return;
      touch=e.pointerType==='touch';
      if(!touch&&!stick.contains(e.target))return;
      const rect=stick.getBoundingClientRect(),cx=rect.x+rect.width/2,cy=rect.y+rect.height/2,size=Math.min(rect.width,rect.height);
      // Direct touches on the ring keep the familiar directional press.
      // A thumb placed in the surrounding hit zone or near the centre starts from its own centre.
      const distance=Math.hypot(e.clientX-cx,e.clientY-cy),floating=touch&&(distance>size*.49||distance<size*.19);
      origin={x:floating?e.clientX:cx,y:floating?e.clientY:cy,radius:size*(touch ? .39 : .32)};
      if(floating)stick.style.transform='translate('+(origin.x-cx)+'px,'+(origin.y-cy)+'px)';
      e.preventDefault();pointer=e.pointerId;zone.setPointerCapture(pointer);stick.classList.add('joystick-active');update(e);
    });
    zone.addEventListener('pointermove',e=>{if(e.pointerId===pointer){e.preventDefault();update(e);}});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(type,e=>{if(e.pointerId===pointer)reset();});
  }
  const lock=root.querySelector('#walk-mouse-lock'),stage=root.querySelector('.canvas-stage');
  if(lock&&stage){
    if(!stage.requestPointerLock){lock.hidden=true;return;}
    lock.addEventListener('click',async()=>{
      if(!fpsReady())return;
      if(document.pointerLockElement===stage){releaseMouseLook();return;}
      try { await stage.requestPointerLock(); }
      catch{announce('マウス視点を開始できません。画面ドラッグでも見回せます。',true);}
    });
  }
}
function syncMouseLook(){
  const stage=root.querySelector('.canvas-stage'),active=fpsReady()&&document.pointerLockElement===stage;
  if(lockedLook&&!active)stopWalkHold();
  lockedLook=active?stage:null;
  const button=root.querySelector('#walk-mouse-lock');
  if(button){button.setAttribute('aria-pressed',String(active));button.textContent=active?'Escで解除':'マウス視点';}
  stage?.classList.toggle('mouse-look-active',active);
}

function canStandAt(at){
 return clearance(currentWalkWorld(),walkBody,at).ok&&!family.some(p=>Math.hypot(p.xMm-at.xMm,p.zMm-at.zMm)<(p.body.widthMm+walkBody.widthMm)/2);
}
function standUp(){
 if(!walkPose)return true;
 const at=walkPose.kind==='floor'?{xMm:avatar.xMm,zMm:avatar.zMm}:walkPose.approach;
 if(!canStandAt(at)){announce('立つ場所に余裕がありません',true,false,1050);return false;}
 Object.assign(avatar,at,{yaw:isLyingPose(walkPose)?walkPose.yaw:avatar.yaw,pitch:DEFAULT_LOOK_PITCH});walkPose=null;walkBlocked=null;return true;
}
// Keep transient climbing outside saved layout data; cancellation restores the
// original pose. The ladder is a preview of vertical travel, not climbing physics.
function cancelPoseAnimation(){
 if(!poseAnimation)return;
 cancelAnimationFrame(poseAnimation.raf);
 Object.assign(avatar,poseAnimation.originalAvatar);
 walkPose=poseAnimation.originalPose;poseAnimation=null;
}
function climbLoft(option,down=false){
 if(!canStandAt(option.approach)){announce('はしごの下に空きがありません',true,false,1050);return;}
 stopWalkHold();releaseMouseLook();
 const anim={originalAvatar:{...avatar},originalPose:walkPose,raf:0};poseAnimation=anim;
 const start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?180:1450;
 const bedPoint=down?{xMm:avatar.xMm,zMm:avatar.zMm}:option.center;
 const begin=down?option.approach:{xMm:avatar.xMm,zMm:avatar.zMm};
 const mix=(a,b,t)=>Math.round(a+(b-a)*t);
 const tick=now=>{
  if(poseAnimation!==anim||canvasMode!=='walk')return;
  const raw=Math.min(1,(now-start)/duration),t=down?1-raw:raw;
  const vertical=Math.max(0,Math.min(1,(t-.15)/.65)),transfer=Math.max(0,Math.min(1,(t-.80)/.20)),approach=Math.min(1,t/.15);
  const x=transfer>0?mix(option.approach.xMm,bedPoint.xMm,transfer):mix(begin.xMm,option.approach.xMm,approach);
  const z=transfer>0?mix(option.approach.zMm,bedPoint.zMm,transfer):mix(begin.zMm,option.approach.zMm,approach);
  const supportY=Math.round(option.supportY*vertical),ceiling=currentWalkWorld().ceilingMm||2500,visibleHeight=Math.max(250,Math.min(walkBody.heightMm,ceiling-supportY-60));
  Object.assign(avatar,{xMm:x,zMm:z,yaw:option.ladderYaw,pitch:DEFAULT_LOOK_PITCH});
  walkPose={...option,kind:'climb',supportY,eyeMm:supportY+Math.min(walkBody.eyeMm,visibleHeight*.86),visualScale:visibleHeight/walkBody.heightMm,yaw:option.ladderYaw,climbPhase:vertical*7};
  refreshScene();
  if(raw<1){anim.raf=requestAnimationFrame(tick);return;}
  poseAnimation=null;walkBlocked=null;
  if(down){walkPose=null;Object.assign(avatar,option.approach,{pitch:DEFAULT_LOOK_PITCH});}
  else{walkPose=option;Object.assign(avatar,option.center,{yaw:option.yaw,pitch:option.pitch});}
  render();
 };
 anim.raf=requestAnimationFrame(tick);
}
function toggleWalkAction(requested=null){
 if(doorAnimation||poseAnimation)return;
 if(walkPose){if(walkPose.loft){climbLoft(walkPose,true);return;}if(standUp())render();return;}
 const option=poseOption(currentWalkWorld(),effectiveLayout(),walkBody,avatar,requested);
 if(!option){announce('ここでは姿勢を変更できません',true,false,1050);return;}
 if(option.loft){climbLoft(option);return;}
 stopWalkHold();walkPose=option;Object.assign(avatar,option.center,{yaw:option.yaw,pitch:option.pitch});walkBlocked=null;render();
}
function slideSelectedChair(mode){
  const slot=selectedSlot(),layout=currentLayout();
  if(!slot||!layout)return;
  const pose=chairSlide(currentPlan().body,effectiveLayout(),slot.id,mode);
  if(!pose){announce('机の手前で向きと幅を合わせ、脚・天板・周囲の余裕を確認してください。',true);return;}
  commit(draft=>{draft.layouts.find(v=>v.documentId===layout.documentId).body.slots.find(v=>v.id===slot.id).pose=pose;});
  announce(mode==='tuck'?'椅子を机の下に移動しました':'椅子を引き出しました');
}
function bodyPresetForm(){
 const presets=[...WALK_BODY_PRESETS].sort((a,b)=>a.heightMm-b.heightMm);
 return `<form id="walk-body-form" class="body-preset-form"><fieldset class="body-presets"><legend>体格</legend>${presets.map(v=>`<label><input type="radio" name="bodyPreset" value="${v.id}" aria-label="${v.heightMm/10} cm" ${v.heightMm===walkBody.heightMm&&v.widthMm===walkBody.widthMm?'checked':''}><span><span class="body-preset-person" style="--person-size:${Math.round(v.heightMm/1850*48)}px">${toolIcon('person')}</span><small>${v.heightMm/10} cm</small></span></label>`).join('')}</fieldset><div class="body-sliders"><label for="body-height"><span>身長 <output id="body-height-value">${Math.round(walkBody.heightMm/10)} cm</output></span><input id="body-height" name="heightCm" type="range" min="120" max="210" step="1" value="${Math.round(walkBody.heightMm/10)}" aria-label="身長"></label><label for="body-width"><span>体の幅 <output id="body-width-value">${Math.round(walkBody.widthMm/10)} cm</output></span><input id="body-width" name="widthCm" type="range" min="25" max="90" step="1" value="${Math.round(walkBody.widthMm/10)}" aria-label="体の幅"></label></div><button class="button button-dark button-full" type="submit">適用</button></form>`;
}
function bindBodyPresetForm(form){
 if(!form)return;
 const height=form.elements.heightCm,width=form.elements.widthCm,presets=[...form.querySelectorAll('[name="bodyPreset"]')];
 const update=()=>{
  form.querySelector('#body-height-value').textContent=height.value+' cm';form.querySelector('#body-width-value').textContent=width.value+' cm';
  for(const input of presets){const p=bodyPreset(input.value);input.checked=Number(height.value)*10===p.heightMm&&Number(width.value)*10===p.widthMm;}
  for(const input of [height,width])input.style.setProperty('--range-progress',((Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))*100)+'%');
 };
 for(const input of presets)input.addEventListener('change',()=>{const p=bodyPreset(input.value);height.value=p.heightMm/10;width.value=p.widthMm/10;update();});
 height.addEventListener('input',update);width.addEventListener('input',update);update();
}
function bodyFromForm(form){const data=new FormData(form);return bodyFromSliders(data.get('heightCm'),data.get('widthCm'));}
function walkPanelMarkup(){
 return `<div class="walk-launch"><button id="walk-start-2d" class="button button-light button-full">上から見る</button><button id="walk-start-fps" class="button button-dark button-full">人の目線で歩く</button></div>${bodyPresetForm()}<p class="panel-help">体格は想定値です。実際の通行可否を保証しません。</p>`;
}
function walkerIcon(){
  return `<svg class="person-mascot" viewBox="0 0 40 44" aria-hidden="true"><g class="mascot-limbs" stroke="#34554a" stroke-width="5.5" stroke-linecap="round" fill="none"><path class="mascot-left-arm" d="M15 19L7 26"/><path class="mascot-right-arm" d="M25 19L33 26"/><path class="mascot-left-leg" d="M17 30L13 39"/><path class="mascot-right-leg" d="M23 30L27 39"/></g><rect x="13" y="15" width="14" height="17" rx="5" fill="#548570"/><rect x="13" y="4" width="14" height="13" rx="5" fill="#edbd97" stroke="#34554a" stroke-width="1.2"/><path d="M13 9Q13 2 21 3Q27 3 27 9Z" fill="#34554a"/><circle cx="17.5" cy="11.5" r=".9" fill="#34554a"/><circle cx="23" cy="11.5" r=".9" fill="#34554a"/></svg>`;
}
function walkMoveMarkup(){
  if(rolling())return `<div class="walk-roll-group" role="group" aria-label="転がる操作"><button data-walk-dir="roll-left" aria-label="左へ転がる"><span aria-hidden="true">←</span>左</button><button data-walk-dir="roll-right" aria-label="右へ転がる"><span aria-hidden="true">→</span>右</button></div>`;
  if(view==='walk'||(enhancedWalk()&&!walkPlacing))return `<div class="walk-stick-group"><div id="walk-joystick" class="walk-joystick" aria-label="3Dパッド（前後移動・左右旋回）" role="group"><span class="joystick-guide joystick-up" aria-hidden="true">▲</span><span class="joystick-guide joystick-left" aria-hidden="true">↶</span><span class="joystick-guide joystick-right" aria-hidden="true">↷</span><span class="joystick-guide joystick-down" aria-hidden="true">▼</span><span class="joystick-knob" aria-hidden="true"></span></div><small>前後移動・左右旋回</small></div>`;
  return `<div class="walk-pad" aria-label="人物の移動"><button data-walk-dir="forward" class="walk-forward" aria-label="前進">↑</button><button data-walk-dir="left" aria-label="左へ移動">←</button><button data-walk-dir="back" aria-label="後退">↓</button><button data-walk-dir="right" aria-label="右へ移動">→</button></div>`;
}
function walkSettingsMarkup(){
 return `<div class="walk-settings-content">${bodyPresetForm()}<small class="walk-setting-note" role="status">体格は想定値です。</small></div>`;
}
function openWalkSettings(){
 if(poseAnimation||doorAnimation)return;
 stopWalkHold();releaseMouseLook();walkSettingsOpen=true;
 const dialog=document.createElement('dialog');dialog.id='walk-settings-dialog';dialog.className='room-dialog walk-settings-dialog';dialog.setAttribute('aria-labelledby','walk-settings-title');
 dialog.innerHTML='<div class="dialog-top"><h2 id="walk-settings-title">目線モードの設定</h2><button type="button" class="icon-button" id="close-walk-settings" aria-label="閉じる">×</button></div>'+walkSettingsMarkup();
 root.append(dialog);
 dialog.querySelector('#close-walk-settings').onclick=()=>dialog.close();
 bindBodyPresetForm(dialog.querySelector('form'));
 dialog.querySelector('form').onsubmit=e=>{
  e.preventDefault();const next=bodyFromForm(e.currentTarget);
  const feedback=dialog.querySelector('.walk-setting-note');
  if(walkPose){feedback.textContent='立ってから体格を変更してください。';return;}
  if(!clearance(currentWalkWorld(),next,avatar).ok||family.some(p=>Math.hypot(p.xMm-avatar.xMm,p.zMm-avatar.zMm)<(p.body.widthMm+next.widthMm)/2)){feedback.textContent='現在位置ではこの体格を適用できません。';return;}
  walkBody=next;dialog.close();refreshScene();announce('体格を更新しました',false,false,1050);
 };
 dialog.addEventListener('close',()=>{walkSettingsOpen=false;dialog.remove();root.querySelector('#walk-settings')?.setAttribute('aria-expanded','false');root.querySelector('#walk-settings')?.focus({preventScroll:true});},{once:true});
 root.querySelector('#walk-settings')?.setAttribute('aria-expanded','true');dialog.showModal();
}
function walkHud(){
  const a=avatarForLayout();if(!a)return '';
  const option=walkPose?null:poseOption(currentWalkWorld(),effectiveLayout(),walkBody,a);
  const action=`<button id="walk-action" class="walk-action" ${walkPose||option?'':'disabled'}>${poseActionLabel()||option?.label||'アクションなし'}</button>`;
  const alt=`<button id="walk-action-alt" ${!walkPose&&poseOption(currentWalkWorld(),effectiveLayout(),walkBody,a,'sofa-bed')?'':'hidden'}>ソファで寝る</button>`;
  const door=enhancedWalk()?'<button id="walk-door" hidden title="部屋のドアを開閉">ドアを開く</button>':'';
  const cycle='<button id="walk-perspective" class="walk-switch" aria-label="目線切替">目線切替</button>';
  const controls=(view==='walk'||enhancedWalk())?`<div class="walk-look">${action}${alt}${door}${cycle}<button id="walk-mouse-lock" aria-pressed="false" title="クリック後はマウスで見回す。Escで解除">マウス視点</button></div><div class="walk-minimap">${walkMinimap(currentWalkWorld(),a,[])}</div>`:`<div class="walk-look">${action}${alt}${cycle}</div>`;
  return `<section class="walk-hud walk-dock ${walkPose?'pose-active':''}" aria-label="歩行操作エリア" data-walk-x="${a.xMm}" data-walk-z="${a.zMm}" data-walk-yaw="${a.yaw}" data-walk-pitch="${a.pitch}" data-walk-pose="${walkPose?.kind||'stand'}" data-walk-perspective="${enhancedWalk()&&view==='2d'?'top':walkPerspective}" data-family-count="${family.length}" data-arrival-bag-count="${arrivalBags.length}">${walkPlacing?'<div class="walk-position-controls"><span>空いている床面を選択</span><button id="cancel-walk-placement" class="walk-cancel">取消</button></div>':`<div class="walk-control-row">${walkMoveMarkup()}${controls}</div>`}</section>`;
}
function updateExperimentalWalkCamera(){
 if(!experimentalViewport||!avatarForLayout())return;
 if(view==='2d'){const stage=root.querySelector('.experimental-three-walk');if(stage)stage.dataset.camera='top';experimentalViewport.setOverhead(currentPlan().body,false);experimentalViewport.setActors([{...avatar,id:'self',body:walkBody,pose:walkPose},...family.map(p=>({...p,yaw:Math.PI/2-(familyState.headings[p.id]??0)}))]);return;}
 const eye=firstPersonCamera(walkBody,avatar,walkPose);
 const camera=walkPerspective==='tps'?thirdPersonCamera(currentWalkWorld(),walkBody,avatar,walkPose):eye;
 experimentalViewport.setCamera(camera,false);
 const stage=root.querySelector('.experimental-three-walk');if(stage)stage.dataset.camera=camera.thirdPerson?'tps':'fps';
 experimentalViewport.setActors([...(camera.thirdPerson?[{...avatar,id:'self',body:walkBody,pose:walkPose}]:[]),...family.map(p=>({...p,yaw:Math.PI/2-(familyState.headings[p.id]??0)}))]);
}
function updateWalkViewLabel(){
 const screen=root.querySelector('.walk-screen'),hud=root.querySelector('.walk-hud');
 screen?.classList.toggle('walk-fps',view==='walk');screen?.classList.toggle('walk-plan',view==='2d');
 if(hud)hud.dataset.walkPerspective=view==='2d'?'top':walkPerspective;
 const label=root.querySelector('#walk-view-name'),name=walkViewName();
 if(label&&label.textContent!==name)label.textContent=name;
 if(label&&!walkPlacing&&name!==lastWalkViewName){
  lastWalkViewName=name;
  label.classList.remove('view-name-flash');void label.offsetWidth;label.classList.add('view-name-flash');
 }
 const pad=root.querySelector('#walk-joystick');if(pad)pad.setAttribute('aria-label',view==='2d'?'移動パッド':'3Dパッド（前後移動・左右旋回）');
 const hint=root.querySelector('.walk-stick-group>small');if(hint)hint.textContent=view==='2d'?'移動':'前後移動・左右旋回';
}
function cycleWalkView(){
 if(poseAnimation)return;
 stopWalkHold();releaseMouseLook();
 if(enhancedWalk()){
  if(view==='2d'){view='walk';walkPerspective='fps';if(!walkPose)avatar.pitch=DEFAULT_LOOK_PITCH;}
  else if(walkPerspective==='fps'){walkPerspective='tps';}
  else view='2d';
  if(!walkWebglFailed&&!walkPlacing&&root.querySelector('.experimental-three-walk')){
   updateWalkViewLabel();refreshScene();return;
  }
 }else if(view==='2d'){startWalk('walk');return;}
 else {walkPerspective=walkPerspective==='fps'?'tps':'fps';if(walkPerspective==='fps'&&!walkPose)avatar.pitch=DEFAULT_LOOK_PITCH;}
 render();
}
function restoreWalkFallback(stage,host){
 walkWebglFailed=true;cancelPoseAnimation();cancelDoorAnimation();experimentalViewport?.dispose();experimentalViewport=null;host?.remove();
 if(stage.isConnected){stage.innerHTML=roomSvgMarkup();applyCanvasViewport();const warning=root.querySelector('#walk-render-warning');if(warning)warning.hidden=false;announce('3Dを利用できないため簡易表示に切り替えました',true);}
}
async function openExperimentalWalk(){
 const generation=++experimentalGeneration,stage=root.querySelector('.canvas-stage'),host=stage?.querySelector('.experimental-three-walk');
 if(!host||walkPlacing||!avatarForLayout())return;
 try{
  const THREE=await import('../verification/vendor/three.module.js');
  if(generation!==experimentalGeneration||!stage.isConnected)return;
  experimentalViewport=createThreeViewport(THREE,host,{onUnavailable:()=>{if(stage.isConnected&&generation===experimentalGeneration)restoreWalkFallback(stage,host);}});
  experimentalViewport.setRoom(currentPlan().body,walkLayout(),colorFor,doorAngles);
  experimentalViewport.setSelectedSlot(walkSelectedId);updateExperimentalWalkCamera();
  host.querySelector('.walk-loading')?.remove();host.dataset.ready='true';updateDoorControl();
 }catch(e){if(generation===experimentalGeneration)restoreWalkFallback(stage,host);}
}
function renderWalkScreen(){
  const useWebgl=enhancedWalk()&&!walkPlacing&&!walkWebglFailed;
  const stageContent=useWebgl?'<div class="experimental-three-walk"><span class="walk-loading" role="status">3Dを準備中…</span></div>':roomSvgMarkup();
  root.innerHTML=`<div class="walk-screen ${view==='walk'?'walk-fps':'walk-plan'} ${enhancedWalk()?'walk-immersive':''} ${walkPlacing?'walk-placing':''} ${walkSettingsOpen?'walk-settings-open':''}"><header class="walk-header"><div class="walk-heading">${walkerIcon()}<div><strong>目線</strong></div></div><span id="walk-view-name" role="status" aria-live="polite">${walkViewName()}</span><button id="walk-render-warning" ${walkWebglFailed&&!walkPlacing?'':'hidden'} title="3D表示を再試行">簡易表示 · 3D再試行</button><div class="walk-view-tabs" ${enhancedWalk()?'hidden':''} role="group" aria-label="歩行の視点"><button id="walk-view-2d" aria-pressed="${view==='2d'}">${enhancedWalk()?'上から':'2D'}</button><button id="walk-view-fps" aria-pressed="${view==='walk'&&walkPerspective==='fps'}">${enhancedWalk()?'FPS':'3D'}</button>${enhancedWalk()?`<button id="walk-view-tps" aria-pressed="${view==='walk'&&walkPerspective==='tps'}">TPS</button>`:''}</div><button id="walk-products" class="walk-shop-trigger" aria-label="${deployment.externalCommerce?'家具・商品を探す':'購入候補を見る'}" title="${deployment.externalCommerce?'家具・商品を探す':'購入候補を見る'}" aria-haspopup="dialog" ${walkPlacing?'hidden':''}>${toolIcon('bag')}</button><button id="walk-household" class="family-button" aria-label="家族の動線確認" aria-haspopup="dialog">${family.length?`家族 ${family.length}人`:'家族'}</button><button id="walk-settings" class="walk-settings-trigger" aria-haspopup="dialog" aria-expanded="false" aria-label="体格設定" title="体格設定"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/></svg></button><button class="walk-close" id="walk-exit" aria-label="配置モードに戻る">${toolIcon('exit')}<span>配置へ</span></button></header><main class="walk-scene"><div class="canvas-stage mode-walk ${walkPlacing?'placing':''}">${stageContent}</div></main><div id="walk-furniture-selection" ${selectedWalkSlot()&&!walkPlacing?'':'hidden'}>${walkSelectionMarkup()}</div>${walkHud()}<div id="live-message" class="toast" role="status" aria-live="polite"></div></div>`;
  bindWalkEvents();bindFpsControls();bindCanvasNavigation();applyCanvasViewport();observePromotions();
  if(enhancedWalk()){if(walkPlacing)lastWalkViewName=null;updateWalkViewLabel();}
  if(useWebgl)openExperimentalWalk();
  root.querySelector('.canvas-stage')?.addEventListener('click',event=>{
    if(walkPlacing&&view==='2d'){const svg=root.querySelector('.room-canvas');if(svg&&event.target.closest('.floor-shape,.floor-covering'))placeWalker(event,svg);else announce('空いている床面を選んでください',true);}
  });
}
function bindPersonDrop(){
  const button=root.querySelector('#person-drop');if(!button)return;
  let pointer=null,ghost=null,start=null,moved=false,suppressClick=false;
  const candidate=e=>{
    const stage=root.querySelector('.canvas-stage'),svg=stage?.querySelector('.room-canvas'),r=stage?.getBoundingClientRect();
    if(!svg||!r||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return null;
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    if(!hit||!stage.contains(hit)||hit.closest('button,.selection-bar,.placement-bar,.furniture:not(.floor-covering)'))return null;
    const target=placementCoordinates(e,svg);
    return clearance(currentWalkWorld(),walkBody,target).ok?target:null;
  };
  const cleanup=()=>{ghost?.remove();ghost=null;root.querySelector('.canvas-stage')?.classList.remove('person-drop-active','person-drop-valid');button.classList.remove('person-held');if(pointer!==null&&button.hasPointerCapture(pointer))button.releasePointerCapture(pointer);pointer=null;cancelPersonDrop=null;};
  button.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null)return;pointer=e.pointerId;start={x:e.clientX,y:e.clientY};moved=false;suppressClick=false;clearTimeout(noticeTimer);const live=root.querySelector('#live-message');if(live){live.textContent='';live.className='toast';}button.setPointerCapture(pointer);cancelPersonDrop=()=>{suppressClick=true;const id=pointer;pointer=null;ghost?.remove();ghost=null;button.classList.remove('person-held');root.querySelector('.canvas-stage')?.classList.remove('person-drop-active','person-drop-valid');if(id!==null&&button.hasPointerCapture(id))button.releasePointerCapture(id);cancelPersonDrop=null;};});
  button.addEventListener('pointermove',e=>{
    if(pointer!==e.pointerId)return;
    if(!moved&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>7){moved=true;ghost=document.createElement('div');ghost.className='person-drag-ghost';ghost.innerHTML=walkerIcon();ghost.setAttribute('aria-hidden','true');document.body.append(ghost);button.classList.add('person-held');root.querySelector('.canvas-stage')?.classList.add('person-drop-active');}
    if(!moved)return;
    ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';const valid=!!candidate(e);ghost.classList.toggle('valid',valid);root.querySelector('.canvas-stage')?.classList.toggle('person-drop-valid',valid);e.preventDefault();
  });
  button.addEventListener('pointerup',e=>{
    if(pointer!==e.pointerId)return;
    const target=moved?candidate(e):null,savedMoved=moved,id=pointer;pointer=null;
    // Release capture while the original button is still mounted. Replacing
    // the DOM during the touch-up can swallow the subsequent touch/click.
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
    cleanup();
    if(savedMoved){e.preventDefault();suppressClick=true;if(target){
      setAvatarAt(target);requestAnimationFrame(()=>startWalk('walk'));
    }else announce('人型は家具や壁と重ならない床面に置いてください',true);}
  });
  for(const type of ['pointercancel','lostpointercapture'])button.addEventListener(type,()=>{if(pointer!==null)cancelPersonDrop?.();});
  button.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){suppressClick=false;return;}startWalk('2d',true);});
}
// Canvas handles live above all furniture, independent of its SVG stacking order.
const editHandles=[
  ['nw',-1,1],['ne',1,1],['se',1,-1],['sw',-1,-1],
  ['n',0,1],['e',1,0],['s',0,-1],['w',-1,0]
];
function selectionFrameMarkup(slot,pos,scale){
  const p=pos(slot.pose.xMm,slot.pose.zMm),width=Math.max((slot.dimensions.widthMm||500)*scale,16),depth=Math.max((slot.dimensions.depthMm||500)*scale,14);
  const handles=canResizeFloorSlot(slot)?editHandles.map(([name,x,z])=>`<g data-edit-handle="${name}" data-local-x="${x}" data-local-z="${z}" class="resize-handle"><circle class="handle-hit"/><rect class="handle-grip"/></g>`).join(''):'';
  return `<g class="furniture-selection-frame" data-edit-slot="${escapeHtml(slot.id)}" aria-hidden="true" transform="translate(${p.x} ${p.y}) rotate(${(slot.pose.yawMilliDeg||0)/1000})"><rect class="edit-frame-outline" x="${-width/2}" y="${-depth/2}" width="${width}" height="${depth}"/><line class="edit-rotate-stem"/><g data-edit-handle="rotate" class="rotate-handle"><circle class="handle-hit"/><circle class="rotate-grip"/><path class="rotate-glyph" d="M-3 1a3.3 3.3 0 1 1 5.5 1.5M3 0v3H0"/></g>${handles}</g>`;
}

function updateSelectionFrame(frame,slot,svg){
  const scale=Number(svg.dataset.planScale),matrix=svg.getScreenCTM();
  if(!matrix||!scale)return;
  const px=Math.max(.01,Math.hypot(matrix.a,matrix.b)),w=Math.max((slot.dimensions.widthMm||500)*scale,16),d=Math.max((slot.dimensions.depthMm||500)*scale,14);
  const pos=svgPlanPosition(svg,slot.pose.xMm,slot.pose.zMm);
  frame.setAttribute('transform',`translate(${pos.x} ${pos.y}) rotate(${(slot.pose.yawMilliDeg||0)/1000})`);
  const gap=4/px,halfW=w/2+gap,halfD=d/2+gap;
  const rect=frame.querySelector('.edit-frame-outline');
  for(const [attr,value] of Object.entries({x:-halfW,y:-halfD,width:halfW*2,height:halfD*2}))rect.setAttribute(attr,value);
  const len=24/px,stem=frame.querySelector('.edit-rotate-stem');
  for(const [attr,value] of Object.entries({x1:0,y1:-halfD,x2:0,y2:-halfD-len}))stem.setAttribute(attr,value);
  const rotate=frame.querySelector('.rotate-handle');rotate.setAttribute('transform',`translate(0 ${-halfD-len})`);
  rotate.querySelector('.handle-hit').setAttribute('r',15/px);rotate.querySelector('.rotate-grip').setAttribute('r',8/px);
  rotate.querySelector('.rotate-glyph').setAttribute('transform',`scale(${1/px})`);
  for(const handle of frame.querySelectorAll('.resize-handle')){
    const x=Number(handle.dataset.localX),z=Number(handle.dataset.localZ);
    const hide=(!x&&halfW*2*px<58)||(!z&&halfD*2*px<58);
    // Do not hide the currently captured handle while resizing across the threshold.
    handle.style.display=hide&&!frame.classList.contains('editing')?'none':'';
    handle.setAttribute('transform',`translate(${x*halfW} ${-z*halfD})`);
    const radius=Math.max(6,Math.min(14,halfW*px*.46,halfD*px*.46))/px,grip=4.5/px;
    handle.querySelector('.handle-hit').setAttribute('r',radius);
    const square=handle.querySelector('.handle-grip');
    for(const [attr,value] of Object.entries({x:-grip,y:-grip,width:grip*2,height:grip*2,rx:1.5/px}))square.setAttribute(attr,value);
    const angle=(slot.pose.yawMilliDeg||0)/1000+(x&&z?(x===z?-45:45):x?0:90);
    handle.style.cursor=['ew-resize','nwse-resize','ns-resize','nesw-resize'][((Math.round(angle/45)%4)+4)%4];
  }
}
function setSelectionPreview(frame,slot,issues=[]){
  const blocking=issues.find(i=>i.severity==='BLOCK'||i.severity==='UNKNOWN'),warning=blocking||issues.find(i=>i.severity==='WARN');
  frame.classList.toggle('edit-conflict',!!blocking);
  const metrics=root.querySelector('.selection-metrics'),label=root.querySelector('.selection-preview');
  if(metrics)metrics.textContent=`${slot.dimensions.widthMm??'不明'} × ${slot.dimensions.depthMm??'不明'} mm · ${(slot.pose.yawMilliDeg||0)/1000}°${slot.dimensionSource==='product'?' · 寸法固定':''}`;
  if(label){label.hidden=!warning;label.textContent=warning?.message||'';label.classList.toggle('blocking',!!blocking);}
}
function bindSelectionFrame(){
  const svg=root.querySelector('.room-canvas[data-plan-scale]'),frame=svg?.querySelector('.furniture-selection-frame');
  if(!frame)return;
  let active=null;
  const group=svg.querySelector(`.furniture[data-slot="${CSS.escape(frame.dataset.editSlot)}"]`);
  const preview=(slot,issues=[])=>{
    if(!group)return;
    updateSelectionFrame(frame,slot,svg);
    group.setAttribute('transform',frame.getAttribute('transform'));
    const scale=Number(svg.dataset.planScale),w=Math.max((slot.dimensions.widthMm||500)*scale,16),d=Math.max((slot.dimensions.depthMm||500)*scale,14),rect=group.querySelector('rect');
    for(const [attr,value] of Object.entries({x:-w/2,y:-d/2,width:w,height:d}))rect.setAttribute(attr,value);
    group.classList.toggle('edit-conflict',issues.some(i=>i.severity==='BLOCK'||i.severity==='UNKNOWN'));
    setSelectionPreview(frame,slot,issues);
  };
  const finish=(restore)=>{
    if(!active)return;
    const done=active;active=null;cancelSelectionEdit=null;
    if(done.handle.hasPointerCapture(done.id))done.handle.releasePointerCapture(done.id);
    frame.classList.remove('editing');
    if(restore)preview(done.original);
  };
  for(const handle of frame.querySelectorAll('[data-edit-handle]')){
    handle.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag||active||placementType||canvasMode!=='select')return;
      const original=selectedEffectiveSlot();
      if(!original||original.id!==frame.dataset.editSlot||!group)return;
      const kind=handle.dataset.editHandle;
      if(kind!=='rotate'&&!canResizeFloorSlot(original))return;
      e.preventDefault();e.stopPropagation();
      const start=localCoordinates(e,svg),draft=effectiveLayout();
      active={id:e.pointerId,handle,kind,original,start,screen:{x:e.clientX,y:e.clientY},draft,moved:false,result:original};
      handle.setPointerCapture(e.pointerId);
      frame.classList.add('editing');cancelSelectionEdit=()=>finish(true);
    });
    const update=e=>{
      if(active?.id!==e.pointerId)return;
      if(!active.moved&&Math.hypot(e.clientX-active.screen.x,e.clientY-active.screen.y)<3)return;
      active.moved=true;
      const position=localCoordinates(e,svg);
      const result=active.kind==='rotate'?rotateFloorSlot(active.original,active.start,position,e.shiftKey?15000:1000):
        resizeFloorSlot(active.original,{x:Number(handle.dataset.localX),z:Number(handle.dataset.localZ)},{xMm:position.xMm-active.start.xMm,zMm:position.zMm-active.start.zMm},e.shiftKey);
      if(!result)return;
      active.result=result;
      const idx=active.draft.slots.findIndex(s=>s.id===result.id);active.draft.slots[idx]=result;
      preview(result,issuesForSlot(validateLayout(currentPlan().body,active.draft),result.id));
      e.preventDefault();
    };
    handle.addEventListener('pointermove',update);
    handle.addEventListener('pointerup',e=>{
      if(active?.id!==e.pointerId)return;
      update(e);const {result,original,moved}=active;
      const changed=moved&&JSON.stringify([result.pose,result.dimensions])!==JSON.stringify([original.pose,original.dimensions]);
      finish(!changed);
      if(!changed)return;
      commit(draft=>{
        const slot=draft.layouts.find(v=>v.documentId===draft.selection.layoutId)?.body.slots.find(s=>s.id===result.id);
        if(!slot)return;
        Object.assign(slot.pose,result.pose);
        if(canResizeFloorSlot(original))Object.assign(slot.dimensions,{widthMm:result.dimensions.widthMm,depthMm:result.dimensions.depthMm});
      });
    });
    for(const type of ['pointercancel','lostpointercapture'])handle.addEventListener(type,e=>{if(active?.id===e.pointerId)finish(true);});
    handle.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();});
  }
}
function selectionMarkup() {
  if(canvasMode==='walk')return '';
  if(fixtureTool)return `<div class="placement-bar" role="status"><strong>${fixtureLabels[fixtureTool.kind]}${fixtureTool.id?'を移動':'を追加'}</strong><span>壁をタップ</span><button id="cancel-fixture" aria-label="設備編集を取消">×</button></div>`;
  const fixture=wallFixtures(currentPlan().body).find(v=>v.id===selectedFixtureId);
  if(fixture&&view==='2d')return `<div class="selection-bar fixture-selection" aria-label="選択中の設備"><strong>${fixtureLabels[fixture.kind]}</strong><button id="move-fixture">移動</button>${fixture.kind==='hingedDoor'?'<button id="flip-fixture">開く向き</button>':''}<button id="delete-fixture" class="delete-furniture">削除</button><button id="cancel-fixture" aria-label="選択を解除">×</button></div>`;
  if (placementType) return `<div class="placement-bar" role="status"><strong>${escapeHtml(prettyType(placementType))}を配置</strong><span>床面をタップ / クリック</span><button id="place-center">中央に追加</button><button id="cancel-placement" aria-label="配置を取消">×</button></div>`;
  const slot = selectedEffectiveSlot();
  if (!slot) return '';
  return `<div class="selection-bar" aria-label="選択中の家具"><div class="selection-info"><strong>${escapeHtml(furnitureLabel(slot))}</strong><small class="selection-metrics">${slot.dimensions.widthMm??'不明'} × ${slot.dimensions.depthMm??'不明'} mm · ${(slot.pose.yawMilliDeg||0)/1000}°${slot.dimensionSource==='product'?' · 寸法固定':''}</small><small class="selection-preview" role="status" hidden></small></div>${slot.type==='tvStand'&&!effectiveLayout().slots.some(v=>v.supportSlotId===slot.id)?'<button id="add-tv-on-stand" aria-label="テレビを置く">'+iconFor('television')+'<span>テレビ</span></button>':''}<button id="quick-rotate" aria-label="15度回転">${toolIcon('rotate')}<span>回転</span></button><button id="quick-furniture-type" aria-label="家具のタイプ・色を設定">${toolIcon('settings')}<span>${furnitureVariants(slot.type).length?'タイプ':'色'}</span></button><button data-panel-open="products" aria-label="家具の商品候補">${toolIcon('bag')}<span>商品</span></button><button id="quick-delete" class="delete-furniture" aria-label="家具を削除">${toolIcon('trash')}<span>削除</span></button><button id="clear-selection" aria-label="選択を解除">${toolIcon('close')}</button></div>`;
}

let experimentalViewport=null, experimentalGeneration=0, experimentalEnabled=false, experimentalCamera=null, experimentalPlanId=null;
async function openExperimentalThree(){
 experimentalEnabled=true;
 const generation=++experimentalGeneration;
 const stage=root.querySelector('.canvas-stage');if(!stage||view!=='3d')return;
 experimentalViewport?.dispose();experimentalViewport=null;
 stage.querySelector('.experimental-three-host')?.remove();
 let host;
 try{
  const THREE=await import('../verification/vendor/three.module.js');
  if(generation!==experimentalGeneration||!stage.isConnected)return;
  host=document.createElement('div');host.className='experimental-three-host';host.style.cssText='position:absolute;inset:0;z-index:2;background:#b7c0bd';stage.append(host);
  const plan=currentPlan().body,layout=effectiveLayout(),xs=plan.vertices.map(p=>p.xMm),zs=plan.vertices.map(p=>p.zMm);
  const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2,span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs));
  experimentalViewport=createThreeViewport(THREE,host,{mode:()=>canvasMode,onRotate:(id,delta)=>commit(draft=>{const slot=draft.layouts.find(e=>e.documentId===draft.selection.layoutId)?.body.slots.find(e=>e.id===id);if(slot)slot.pose.yawMilliDeg=normalizeAngle((slot.pose.yawMilliDeg||0)+delta);}),onPreview:(id,dx,dz)=>{const draft=effectiveLayout();const slot=draft.slots.find(s=>s.id===id);if(!slot)return [];slot.pose.xMm+=dx;slot.pose.zMm+=dz;attachTelevision(draft,slot,slot.pose);syncTelevisionSupports(draft);return issuesForSlot(validateLayout(plan,draft),id);},onMove:(id,dx,dz)=>{if(!dx&&!dz)return;commit(draft=>{const slot=draft.layouts.find(e=>e.documentId===draft.selection.layoutId)?.body.slots.find(e=>e.id===id);if(slot){slot.pose.xMm+=dx;slot.pose.zMm+=dz;attachTelevision(draft.layouts.find(e=>e.documentId===draft.selection.layoutId).body,slot,slot.pose);draft.selection.slotId=id;}});},onSelect:id=>{if(id)selectOnly(st=>{st.selection.slotId=id;});},onUnavailable:()=>{experimentalEnabled=false;experimentalViewport?.dispose();experimentalViewport=null;host.remove();announce('従来表示に戻しました',true);}});
  experimentalViewport.setRoom(plan,layout,colorFor);experimentalViewport.markIssues(currentIssues());const controls=document.createElement('div');controls.style.cssText='position:absolute;bottom:8px;left:8px;display:flex;gap:8px';for(const [label,delta] of [['左へ15°',-15000],['右へ15°',15000]]){const b=document.createElement('button');b.type='button';b.className='button button-light';b.textContent=label;b.disabled=!selectedSlot();b.onclick=()=>experimentalViewport?.rotateSelected(selectedSlot()?.id,delta);controls.append(b);}host.append(controls);if(experimentalCamera&&experimentalPlanId===currentPlan().documentId)experimentalViewport.restoreCamera(experimentalCamera);else experimentalViewport.setCamera({xMm:x-span*.9,zMm:z-span*.9,eyeMm:span*1.15,yaw:Math.PI/4,pitch:-.72});
 }catch(e){experimentalEnabled=false;experimentalViewport?.dispose();experimentalViewport=null;host?.remove();announce('試験3Dを利用できません。従来表示を使用してください',true);}
}
function render() {
  if (!state) return;
  cancelPoseAnimation();cancelDoorAnimation();
  cancelFurnitureDrop?.();cancelSelectionEdit?.();
  experimentalGeneration++;if(experimentalViewport){experimentalCamera=experimentalViewport.getCamera();experimentalPlanId=currentPlan()?.documentId;}experimentalViewport?.dispose();experimentalViewport=null;
  stopWalkHold();releaseMouseLook();cancelFpsStick=null;
  if(avatar&&!avatarForLayout()){walkSelectedId=null;walkPose=null;avatar=null;walkBlocked=null;walkPlacing=false;if(view==='walk')view='2d';if(canvasMode==='walk')canvasMode='select';stopWalkHold();}
  document.body.classList.toggle('walk-mode-active',canvasMode==='walk'&&!!avatarForLayout());
  document.body.classList.toggle('canvas-focus',focusView&&canvasMode!=='walk');
  if(canvasMode==='walk'&&avatarForLayout()){renderWalkScreen();return;}
  const prevPanel = root.querySelector('#tool-panel'), prevScroll = prevPanel?.dataset.activePanel===activePanel ? prevPanel.querySelector('.inspector-content')?.scrollTop || 0 : 0;
  const plan = currentPlan(), layout = currentLayout(), opts = selectedViewOptions();
  const slots = layout?.body.slots || [], issues = currentIssues(), dim = planDimensions(plan), mySet = currentMySet();
  const area = Math.abs(plan.body.vertices.reduce((sum,p,i)=>{const n=plan.body.vertices[(i+1)%plan.body.vertices.length];return sum+p.xMm*n.zMm-n.xMm*p.zMm},0)/2/1e6).toFixed(1);
  root.innerHTML = `<div class="app-shell unified-shell">
    <header class="topbar"><a class="brand" href="./index.html" aria-label="Spatial Canvas ホーム"><span class="brand-mark"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M5 12.5 18 5l13 7.5v11L18 31 5 23.5z"/><path d="m5 12.5 13 7.4 13-7.4M18 20v11"/></svg></span><span class="brand-copy"><strong>spatial canvas</strong><small>部屋と配置を考える</small></span></a>
    <span class="project-pill"><span class="project-dot"></span>${escapeHtml(state.project.name)}</span>
    <div class="top-actions"><span class="save-indicator ${dirty()?'dirty':''}"><i></i>${dirty()?'未保存の変更':'保存済み'}</span><button class="icon-button" id="undo" aria-label="元に戻す" title="元に戻す (Ctrl+Z)" ${history.length?'':'disabled'}>${toolIcon('undo')}<span>戻る</span></button><button class="icon-button" id="redo" aria-label="やり直す" title="やり直す (Ctrl+Shift+Z)" ${future.length?'':'disabled'}>${toolIcon('redo')}<span>やり直し</span></button><button class="button button-save" id="save"><span>↓</span> ${databaseAvailable?'保存':'草稿を退避'}</button></div></header>
    <nav class="studio-toolbar" aria-label="編集ツール">${toolTabs.map(([key,label,icon])=>`<button data-panel="${key}" aria-expanded="${activePanel===key}" class="${activePanel===key?'active':''}">${toolIcon(icon)}<span>${label}</span></button>`).join('')}<div class="toolbar-spacer"></div><button id="backup-open" class="backup-open" aria-label="データ管理" title="データ管理"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16v12H4zM3 4h18v4H3zM9 12h6"/></svg><span>データ</span></button><button class="panel-hide" id="hide-tools" aria-label="ツールパネルを閉じる" ${activePanel?'':'disabled'}>${toolIcon('close')}<span>閉じる</span></button></nav>
    <main class="workspace unified-workspace ${activePanel?'has-panel':''} ${view==='walk'?'is-fps':''}"><section class="editor unified-editor">
    <details class="quick-start"><summary>使い方・保存について</summary><div><p>最初はサンプルの間取りで試せます。自分の部屋は「間取り・案」から追加できます。</p><p>家具をドラッグして床面に配置します。クリックでも配置できます。2Dで家具を選択し、白いハンドルで寸法、上の丸いハンドルで向きを変更できます。採用商品の寸法は固定です。3D・目線で配置を確認できます。</p><p>「保存」でこのブラウザーに保存します。端末間の自動同期はありません。「データ管理」からバックアップを保存・復元できます。寸法・動線の判定は実物の適合を保証しません。</p><p>サンプル商品・価格は架空です。${deployment.externalCommerce?'物件・商品は外部サイトで確認してください。家具検索には家具の種類と概算幅だけを使用します。':'このポートフォリオでは、外部サイトへの購入・物件検索リンクを表示しません。'} 間取り・人物・保存内容は外部へ送信しません。 <a href="./about.html" target="_blank" rel="noopener noreferrer">データの取り扱い ↗</a></p>${diagnosticsEnabled?'<button class="button button-light" id="promotion-diagnostics">外部リンクの動作確認</button>':''}</div></details>
    <div class="editor-toolbar"><div class="toolbar-right"><label class="select-wrap"><span class="sr-only">間取りを切り替え</span><select id="plan-select">${opts.plans}</select><span>⌄</span></label><label class="select-wrap layout-select"><span class="sr-only">配置案を切り替え</span><select id="layout-select">${opts.layouts}</select><span>⌄</span></label><div class="view-toggle"><button class="${view==='2d'?'active':''}" data-view="2d" aria-pressed="${view==='2d'}">2D</button><button class="${view==='3d'?'active':''}" data-view="3d" aria-pressed="${view==='3d'}">3D</button><button class="${view==='walk'?'active':''}" data-view="walk" aria-pressed="${view==='walk'}">目線</button></div></div>
    <div class="editor-right-actions"><span class="editor-size">${fmt(dim.widthMm)} × ${fmt(dim.depthMm)} mm · 天井 ${plan.body.ceilingMm==null?'未入力':fmt(plan.body.ceilingMm)+' mm'}</span><button id="person-drop" class="person-drop" title="人型を床面へドラッグ。タップで位置を指定" aria-label="人型を配置（ドラッグまたはタップ）">${walkerIcon()}<span>人を置く</span></button></div></div>
    <div class="canvas-wrap"><div class="canvas-card"><div class="canvas-topline"><div class="canvas-tools"><button class="canvas-tool mode-tool ${canvasMode==='select'?'active':''}" id="select-mode" aria-label="選択・移動" aria-pressed="${canvasMode==='select'}">${toolIcon('select')}</button><button class="canvas-tool mode-tool ${canvasMode==='pan'?'active':''}" id="pan-mode" aria-label="表示を移動" aria-pressed="${canvasMode==='pan'}">${toolIcon('hand')}</button>${view==='3d'?`<button class="canvas-tool mode-tool ${canvasMode==='orbit'?'active':''}" id="orbit-mode" title="部屋を回転" aria-label="部屋を回転" aria-pressed="${canvasMode==='orbit'}">${toolIcon('orbit')}</button>`:''}<span class="tool-separator"></span><button class="canvas-tool" aria-label="ズームアウト" id="zoom-out">−</button><span class="zoom-label" aria-label="ズーム率">${Math.round(canvasZoom*100)}%</span><button class="canvas-tool" aria-label="ズームイン" id="zoom-in">＋</button></div><div class="canvas-actions"><button class="canvas-tool focus-toggle" id="focus-view" aria-label="${focusView?'通常表示へ戻る':'キャンバス最大化'}">${toolIcon('fit')}<span>${focusView?'戻る':'拡大'}</span></button><button class="canvas-tool fit-button" id="fit-view" aria-label="全体を表示">${toolIcon('fit')}<span>全体</span></button><button class="canvas-tool simplified-toggle ${simplifiedMode?'active':''}" id="simplified-toggle" aria-pressed="${simplifiedMode}" aria-label="軽量表示">◌ <span>軽量表示</span></button></div></div>
    <div class="canvas-stage mode-${canvasMode} ${placementType||walkPlacing?'placing':''}">${roomSvgMarkup()}${view==='2d'?'<span class="north-marker" aria-label="北">N<span>↑</span></span>':''}${selectionMarkup()}</div>${view==='3d'&&enhancedWalk()?'<button id="experimental-three" class="button button-light">試験3D切替</button>':''}
    <div class="canvas-footer"><span><span class="legend-wall"></span> 壁 <span class="legend-furniture"></span> 家具</span><span>座標 mm · ${view==='walk'?'人物目線・簡易透視':view==='3d'?'3D・回転表示':'2D平面図'}</span></div></div>
    <div class="workspace-status"><span>${slots.length} 点 · ${area} m²</span>${mySet?`<button data-panel-open="sets" class="amount-status">${formatYen(mySetSummary(mySet).knownSubtotalMinor)}<small> 購入予定・既知</small></button>`:''}</div></div></section>${panelMarkup(issues.length)}</main>
    <div id="live-message" class="toast" role="status" aria-live="polite"></div></div>`;
  bindEvents();
  applyCanvasViewport();observePromotions();
  if (prevScroll) { const el=root.querySelector('#tool-panel .inspector-content'); if(el) el.scrollTop=prevScroll; }
}

function svgPointerPosition(event, svg) {
  const point = svg.createSVGPoint(); point.x = event.clientX; point.y = event.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

function localCoordinates(event, svg) {
  const transformed = svgPointerPosition(event, svg);
  const plan = currentPlan(), vertices = plan.body.vertices;
  const minX = Math.min(...vertices.map((p) => p.xMm)), maxX = Math.max(...vertices.map((p) => p.xMm)), minZ = Math.min(...vertices.map((p) => p.zMm)), maxZ = Math.max(...vertices.map((p) => p.zMm));
  const margin = Math.max(maxX-minX,maxZ-minZ)*0.12+140, scale = Math.min(720/(maxX-minX+margin*2),500/(maxZ-minZ+margin*2));
  const x0=(850-(maxX-minX+margin*2)*scale)/2, y0=(580-(maxZ-minZ+margin*2)*scale)/2;
  return { xMm: Math.round(minX + (transformed.x-x0-margin*scale)/scale), zMm: Math.round(maxZ - (transformed.y-40-y0-margin*scale)/scale) };
}

function addMySetBranch(sourceSet, sourceLayout, layoutBody, label) {
  const { layout, mySet } = branchMySet(sourceSet, sourceLayout, layoutBody, label, uid, new Date().toISOString());
  commit((draft) => {
    draft.layouts.push(layout);
    draft.mySets.push(mySet);
    draft.selection.layoutId = layout.documentId;
    draft.selection.mySetId = mySet.documentId;
    draft.selection.slotId = null;
  });
}

function duplicateMySet() {
  const sourceLayout = currentLayout(), sourceSet = currentMySet();
  if (!sourceLayout || !sourceSet) return;
  activePanel = 'sets';
  addMySetBranch(sourceSet, sourceLayout, sourceLayout.body, 'コピー');
  announce('マイセットと配置案を複製しました');
}

function applyProductDimensionsAsBranch() {
  const sourceSet = currentMySet(), sourceLayout = currentLayout();
  if (sourceSet?.body.mode !== 'proposal' || !sourceLayout) return;
  const slotId = state.selection.slotId;
  const sourceChoice = choiceFor(sourceSet, slotId);
  const product = sourceChoice && productByRevision(sourceChoice.selectedProductRevisionId);
  const proposal = applyProductDimensions(sourceLayout.body, slotId, product?.body.dimensions);
  if (!proposal) {
    announce('商品の幅・奥行き・高さがそろっている候補だけ派生できます', true); return;
  }
  addMySetBranch(sourceSet, sourceLayout, proposal, '商品寸法案');
  announce('元案を残して、商品寸法を反映した派生案を作成しました');
}

function reviewWarnings(mySet, warnings) {
  const dialog = document.createElement('dialog');
  dialog.id = 'confirm-warnings';
  dialog.className = 'room-dialog';
  dialog.setAttribute('aria-labelledby', 'confirm-warnings-title');
  const items = warnings.map((issue) => `<li><strong>${escapeHtml(issue.code)}</strong> ${escapeHtml(issue.message)}</li>`).join('');
  dialog.innerHTML = `<h2 id="confirm-warnings-title">確定前に警告を確認</h2>
    <p>${escapeHtml(mySet.body.name)} の保存版を確定します。</p>
    <ul>${items}</ul>
    <form method="dialog"><div class="dialog-actions">
      <button class="button button-light" value="cancel" autofocus>キャンセル</button>
      <button class="button button-dark" value="accept">警告を確認して確定</button>
    </div></form>`;
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue === 'accept') {
      void confirmMySet({ revisionId: mySet.revisionId, issueIds: warnings.map((issue) => issue.id) });
    }
  }, { once: true });
  root.append(dialog);
  dialog.showModal();
}

async function confirmMySet(review) {
  if (writePending) return;
  const mySet = currentMySet();
  if (!mySet || dirty()) { announce('先に現在の内容を保存してください', true); return; }
  if (confirmedAt(mySet)) return;
  const issues = currentIssues();
  if (issues.some((item) => item.severity === 'BLOCK' || item.severity === 'UNKNOWN')) { announce('BLOCKまたはUNKNOWNが残っているため確定できません', true); return; }
  if (mySet.body.mode === 'strict' && issues.some((item) => item.code === 'SLOT_LIMIT')) { announce('厳密モードでは固定上限を超える案を確定できません', true); return; }
  const warnings = issues.filter((item) => item.severity === 'WARN');
  const issueIds = [...new Set(warnings.map((item) => item.id))].sort();
  if (review && (review.revisionId !== mySet.revisionId || JSON.stringify([...new Set(review.issueIds)].sort()) !== JSON.stringify(issueIds))) {
    announce('案または警告が変更されました。もう一度内容を確認してください', true);
    return;
  }
  if (warnings.length && !review) { reviewWarnings(mySet, warnings); return; }
  const confirmation = { revisionId: mySet.revisionId, confirmedAt: new Date().toISOString(), validatorVersion: 2, acceptedWarnings: issueIds };
  const next = deep(state);
  next.confirmations.push(confirmation);
  writePending = true;
  try {
    await saveWorkspace(next);
    state.confirmations = deep(next.confirmations);
    lastSaved = next;
    render(); announce('このマイセット版を確定しました');
  } catch (error) { announce(`確定を保存できませんでした。${error.message}`, true); }
  finally { writePending = false; }
}

function openPanel(panel, toggle = false) {
  fixtureTool=null;selectedFixtureId=null;
  if (!panelTitles[panel]) return;
  const wasSame = activePanel === panel;
  activePanel = toggle && wasSame ? null : panel;
  if(activePanel)focusView=false;
  stopWalkHold();walkPlacing=false;placementType = null;
  render();
  if (activePanel) root.querySelector('#panel-title')?.focus({preventScroll:true});
  else root.querySelector(`[data-panel="${panel}"]`)?.focus({preventScroll:true});
}
function closePanel() {
  const closing=activePanel;
  activePanel=null; render();
  root.querySelector(`[data-panel="${closing}"]`)?.focus({preventScroll:true});
}
function startPlacement(type) {
  fixtureTool=null;selectedFixtureId=null;
  if (!catalog.some(x=>x.type===type)) return;
  placementType=type; activePanel=null; stopWalkHold();walkPlacing=false;if(view==='walk'||(view==='3d'&&experimentalEnabled))view='2d';canvasMode='select'; render();
  root.querySelector('#place-center')?.focus({preventScroll:true});
}
function placeFurnitureAt(position) {
  const type=placementType;
  if (!type) return;
  placementType=null; addFurniture(type,position);
}
function deleteSelected() {
  if (!selectedSlot()) return;
  commit(draft=>{
    const target=draft.layouts.find(entry=>entry.documentId===draft.selection.layoutId);
    target.body.slots=target.body.slots.filter(slot=>slot.id!==draft.selection.slotId);
    for(const set of draft.mySets.filter(v=>v.body.layoutRevisionId===target.revisionId))set.body.choices=set.body.choices.filter(v=>v.slotId!==draft.selection.slotId);
    for(const v of target.body.slots)if(v.supportSlotId===draft.selection.slotId){delete v.supportSlotId;v.pose.yMm=0;}
    draft.selection.slotId=null;
  });
  announce('家具を削除しました',false,true);
}
function placementCoordinates(event,svg){
  if(!svg.classList.contains('isometric'))return localCoordinates(event,svg);
  const p=svgPointerPosition(event,svg),scale=Number(svg.dataset.isoScale);
  const d=invertOrbitFloor((p.x-Number(svg.dataset.isoOriginX))/scale,(p.y-Number(svg.dataset.isoOriginY))/scale,orbit);
  return {xMm:Math.round(d.xMm),zMm:Math.round(d.zMm)};
}

// REQ-02 / REQ-08 / T02 / T08: palette drag creates one slot and one undo entry.
function bindFurnitureDrop(){
  root.querySelectorAll('[data-add]').forEach(button=>{
    let pointer=null,start=null,ghost=null,footprint=null,moved=false,suppressClick=false;
    const item=catalog.find(it=>it.type===button.dataset.add);
    if(!item)return;
    const stage=root.querySelector('.canvas-stage');
    const candidate=e=>{
      const hit=document.elementFromPoint(e.clientX,e.clientY),svg=stage?.querySelector('.room-canvas');
      if(!hit||!svg||!stage.contains(hit)||hit.closest('button,.selection-bar,.placement-bar,.north-marker'))return null;
      const point=experimentalViewport&&view==='3d'?experimentalViewport.floorPosition(e.clientX,e.clientY):placementCoordinates(e,svg);
      if(!point||!Number.isFinite(point.xMm)||!Number.isFinite(point.zMm)||!pointInPolygon(point,currentPlan().body.vertices))return null;
      return point;
    };
    const previewIssues=point=>{
      if(!point)return [];
      const layout=effectiveLayout()??{slots:[]};
      layout.slots.push({id:'__palette_preview__',type:item.type,modelKey:item.type,pose:{...point,yMm:0,yawMilliDeg:0},dimensions:{widthMm:item.widthMm,depthMm:item.depthMm,heightMm:item.heightMm},limits:{},dimensionSource:'assumed',appearance:{color:item.color,material:item.material}});
      attachTelevision(layout,layout.slots.at(-1),point);
      return issuesForSlot(validateLayout(currentPlan().body,layout),'__palette_preview__');
    };
    const cleanup=()=>{
      const id=pointer;pointer=null;ghost?.remove();ghost=null;footprint?.remove();footprint=null;
      stage?.classList.remove('furniture-drop-active','furniture-drop-valid','furniture-drop-warning');root.querySelector('.unified-workspace')?.classList.remove('palette-drag-active');button.classList.remove('catalog-held');
      if(id!==null&&button.hasPointerCapture(id))button.releasePointerCapture(id);
      cancelFurnitureDrop=null;
    };
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0||pointer!==null||cancelFurnitureDrop||drag||canvasMode==='walk')return;
      pointer=e.pointerId;start={x:e.clientX,y:e.clientY};moved=false;suppressClick=false;
      button.setPointerCapture(pointer);
      cancelFurnitureDrop=()=>{suppressClick=moved;cleanup();};
    });
    button.addEventListener('pointermove',e=>{
      if(pointer!==e.pointerId)return;
      if(!moved&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>7){
        moved=true;ghost=document.createElement('div');ghost.className='furniture-drag-ghost';ghost.setAttribute('aria-hidden','true');
        ghost.innerHTML=`<span class="furniture-icon ${item.type}">${iconFor(item.type)}</span><strong>${item.label}</strong><small></small>`;
        document.body.append(ghost);button.classList.add('catalog-held');stage?.classList.add('furniture-drop-active');root.querySelector('.unified-workspace')?.classList.add('palette-drag-active');
      }
      if(!moved)return;
      e.preventDefault();ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
      const target=candidate(e),warning=!!target&&previewIssues(target).length>0;
      ghost.classList.toggle('valid',!!target&&!warning);ghost.classList.toggle('warning',warning);
      ghost.querySelector('small').textContent=target?(warning?'干渉・寸法を確認':'ここに配置'):'床面へ移動';
      // 2D shows the true projected width/depth at the prospective center.
      if(view==='2d'&&target){
        const svg=stage.querySelector('.room-canvas'),matrix=svg.getScreenCTM();
        const p0=svgPlanPosition(svg,target.xMm-item.widthMm/2,target.zMm+item.depthMm/2),p1=svgPlanPosition(svg,target.xMm+item.widthMm/2,target.zMm-item.depthMm/2);
        const corner=(p)=>{const q=svg.createSVGPoint();q.x=p.x;q.y=p.y;return q.matrixTransform(matrix);},tl=corner(p0),br=corner(p1);
        if(!footprint){footprint=document.createElement('div');footprint.className='furniture-drop-footprint';footprint.setAttribute('aria-hidden','true');document.body.append(footprint);}
        Object.assign(footprint.style,{left:tl.x+'px',top:tl.y+'px',width:(br.x-tl.x)+'px',height:(br.y-tl.y)+'px'});
        footprint.classList.toggle('warning',warning);
      }else{footprint?.remove();footprint=null;}
      stage?.classList.toggle('furniture-drop-valid',!!target&&!warning);stage?.classList.toggle('furniture-drop-warning',warning);
    });
    button.addEventListener('pointerup',e=>{
      if(pointer!==e.pointerId)return;
      const target=moved?candidate(e):null,savedMoved=moved;cleanup();
      if(!savedMoved)return;
      e.preventDefault();suppressClick=true;
      if(!target){announce('家具は部屋の床面にドロップしてください',true);return;}
      placementType=null;canvasMode='select';addFurniture(item.type,target);
    });
    for(const type of ['pointercancel','lostpointercapture'])button.addEventListener(type,()=>{if(pointer!==null)cancelFurnitureDrop?.();});
    button.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){suppressClick=false;return;}startPlacement(item.type);});
  });
}

function bindWalkEvents(){
  root.querySelector('#walk-start-2d')?.addEventListener('click',()=>startWalk('2d'));
  root.querySelector('#walk-start-fps')?.addEventListener('click',()=>startWalk('walk'));
  // A touch immediately following the captured person drag may not synthesize
  // a compatibility click. Handle a short deliberate tap; mouse/keys keep click.
  const tapControl=(id,activate)=>{
    const control=root.querySelector(id);if(!control)return;
    let touchHandled=0;
    control.addEventListener('click',e=>{if(e.detail!==0&&performance.now()-touchHandled<600&&touchHandled)return;if(!control.disabled)activate();});
    let tap=null;
    control.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!control.disabled)tap={id:e.pointerId,x:e.clientX,y:e.clientY};else touchHandled=0;});
    control.addEventListener('pointercancel',()=>tap=null);
    control.addEventListener('pointerup',e=>{
      if(tap?.id!==e.pointerId)return;
      const travel=Math.hypot(e.clientX-tap.x,e.clientY-tap.y);tap=null;
      if(travel<12){e.preventDefault();touchHandled=performance.now();if(control.isConnected&&!control.disabled)activate();}
    });
  };
  tapControl('#walk-action',()=>toggleWalkAction());
  tapControl('#walk-action-alt',()=>toggleWalkAction('sofa-bed'));
  root.querySelector('#walk-furniture-selection')?.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    if(button.id==='walk-furniture-product')openWalkProducts();
    else if(button.id==='walk-furniture-edit')openFurnitureTypeDialog(true);
    else if(button.id==='walk-furniture-clear')selectWalkFurniture(null);
    else if(button.id==='walk-furniture-rotate')adjustWalkFurniture('yaw',15000);
    else if(button.dataset.walkAdjust){const [key,delta]=button.dataset.walkAdjust.split(':');adjustWalkFurniture(key,Number(delta));}
  });
  tapControl('#walk-products',openWalkProducts);
  tapControl('#walk-door',chooseDoor);
  tapControl('#walk-perspective',cycleWalkView);
  tapControl('#walk-render-warning',()=>{stopWalkHold();walkWebglFailed=false;render();});
  root.querySelector('#walk-exit')?.addEventListener('click',endWalk);
  root.querySelector('#walk-household')?.addEventListener('click',()=>{stopWalkHold();if(enhancedWalk())openFamilyDialog();else openHouseholdPanel(currentWalkWorld(),currentPlan().body,effectiveLayout());});
  root.querySelector('#walk-settings')?.addEventListener('click',openWalkSettings);
  root.querySelector('#cancel-walk-placement')?.addEventListener('click',()=>{walkPlacing=false;if(enhancedWalk()){view='walk';walkPerspective='tps';}render();});
  bindBodyPresetForm(root.querySelector('#walk-body-form'));
  root.querySelector('#walk-body-form')?.addEventListener('submit',event=>{
    event.preventDefault();const next=bodyFromForm(event.currentTarget);
    if(walkPose){announce('立ってから体格を変更してください。',true);return;}
    if(avatarForLayout()&&(!clearance(currentWalkWorld(),next,avatar).ok||family.some(p=>Math.hypot(p.xMm-avatar.xMm,p.zMm-avatar.zMm)<(p.body.widthMm+next.widthMm)/2))){
      if(canvasMode==='walk'){announce('現在位置ではこの体格を適用できません。空いた場所へ移動してください。',true);return;}
      avatar=null;walkBlocked=null;
    }
    walkBody=next;walkSettingsOpen=false;render();announce('体格の想定値を更新しました');
  });
  root.querySelectorAll('[data-walk-dir]').forEach(button=>{
    button.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();stopButtonHold();button.setPointerCapture(event.pointerId);stepPerson(button.dataset.walkDir);walkTimer=setInterval(()=>stepPerson(button.dataset.walkDir),100);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,stopButtonHold);
    button.addEventListener('click',event=>{if(event.detail===0)stepPerson(button.dataset.walkDir);});
  });
  tapControl('#walk-view-tps',()=>{stopWalkHold();walkPerspective='tps';view='walk';render();});
  for(const [id,mode] of [['#walk-view-2d','2d'],['#walk-view-fps','walk']]){
    const control=root.querySelector(id);if(!control)continue;
    const switchView=()=>{if(enhancedWalk()&&canvasMode==='walk'&&!walkPlacing){stopWalkHold();if(mode==='walk'){walkPerspective='fps';if(!walkPose)avatar.pitch=DEFAULT_LOOK_PITCH;}view=mode;render();}else startWalk(mode);};
    control.addEventListener('click',switchView);
    // Touch uses an explicit short press, not a compatibility click following
    // a preceding drag. Mouse and keyboard retain the native click route.
    let tap=null;
    control.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')tap={id:e.pointerId,x:e.clientX,y:e.clientY};});
    control.addEventListener('pointercancel',()=>tap=null);
    control.addEventListener('pointerup',e=>{
      if(tap?.id!==e.pointerId)return;
      const travel=Math.hypot(e.clientX-tap.x,e.clientY-tap.y);tap=null;
      if(travel<12){e.preventDefault();requestAnimationFrame(()=>{if(control.isConnected)switchView();});}
    });
  }
}

function bindEvents() {
  document.querySelector('#undo').onclick = undo;
  document.querySelector('#redo').onclick = redo;
  document.querySelector('#save').onclick = save;
  root.querySelector('#backup-open')?.addEventListener('click',openBackupDialog);
  root.querySelector('#promotion-diagnostics')?.addEventListener('click',openPromotionDiagnostics);
  document.querySelectorAll('[data-panel]').forEach(button => button.onclick=()=>openPanel(button.dataset.panel,true));
  document.querySelectorAll('[data-panel-open]').forEach(button=>button.onclick=()=>openPanel(button.dataset.panelOpen));
  document.querySelector('#close-panel')?.addEventListener('click',closePanel);
  document.querySelector('#hide-tools')?.addEventListener('click',closePanel);
  document.querySelector('#chair-tuck')?.addEventListener('click',()=>slideSelectedChair('tuck'));
  document.querySelector('#chair-pull')?.addEventListener('click',()=>slideSelectedChair('pull'));
  document.querySelector('#quick-furniture-type')?.addEventListener('click',()=>openFurnitureTypeDialog(false));
  document.querySelector('#quick-rotate')?.addEventListener('click',()=>moveSelected('r',100));
  document.querySelector('#add-tv-on-stand')?.addEventListener('click',addTelevisionOnStand);
  root.querySelectorAll('[data-add-fixture]').forEach(b=>b.onclick=()=>beginFixture(b.dataset.addFixture));
  root.querySelectorAll('[data-edit-fixture]').forEach(b=>b.onclick=()=>chooseFixture(b.dataset.editFixture));
  root.querySelector('#cancel-fixture')?.addEventListener('click',()=>{fixtureTool=null;selectedFixtureId=null;render();});
  root.querySelector('#move-fixture')?.addEventListener('click',()=>{const item=wallFixtures(currentPlan().body).find(v=>v.id===selectedFixtureId);if(item)beginFixture(item.kind,item.id);});
  root.querySelector('#flip-fixture')?.addEventListener('click',()=>{commit(draft=>{const item=draft.floorPlans.find(v=>v.documentId===draft.selection.floorPlanId).body.openings.find(v=>v.id===selectedFixtureId);if(item)item.hinge=item.hinge==='start'?'end':'start';});});
  root.querySelector('#delete-fixture')?.addEventListener('click',()=>{const id=selectedFixtureId;selectedFixtureId=null;commit(draft=>{const plan=draft.floorPlans.find(v=>v.documentId===draft.selection.floorPlanId).body;for(const k of ['openings','outlets'])if(plan[k])plan[k]=plan[k].filter(v=>v.id!==id);});announce('設備を削除しました',false,true);});
  root.querySelectorAll('[data-fixture]').forEach(g=>{
    g.addEventListener('click',e=>{if(fixtureTool)return;if(canvasMode==='select'&&!placementType){e.stopPropagation();chooseFixture(g.dataset.fixture);}});
    g.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&!fixtureTool){e.preventDefault();chooseFixture(g.dataset.fixture);}});
  });
  document.querySelector('#quick-delete')?.addEventListener('click',deleteSelected);
  document.querySelector('#clear-selection')?.addEventListener('click',()=>selectOnly(draft=>{draft.selection.slotId=null;}));
  document.querySelector('#place-center')?.addEventListener('click',()=>placeFurnitureAt(null));
  document.querySelector('#cancel-placement')?.addEventListener('click',()=>{placementType=null;render();});
  document.querySelector('#select-mode').onclick=()=>{fixtureTool=null;selectedFixtureId=null;stopWalkHold();walkPlacing=false;if(view==='walk')view='2d';canvasMode='select';placementType=null;render();};
  document.querySelector('#pan-mode').onclick=()=>{fixtureTool=null;selectedFixtureId=null;stopWalkHold();walkPlacing=false;if(view==='walk')view='2d';canvasMode='pan';placementType=null;render();};
  document.querySelector('#orbit-mode')?.addEventListener('click',()=>{stopWalkHold();walkPlacing=false;placementType=null;canvasMode=canvasMode==='orbit'?'select':'orbit';render();});
  document.querySelector('#focus-view').onclick=()=>{focusView=!focusView;activePanel=null;render();};
  bindWalkEvents();bindPersonDrop();
  document.querySelector('#budget-form')?.addEventListener('submit',event=>{
    event.preventDefault();
    const raw=new FormData(event.currentTarget).get('budget'), budget=raw===''?null:Number(raw), set=currentMySet();
    if (!set || (budget!==null && (!Number.isInteger(budget)||budget<0))) {announce('予算は0以上の整数で入力してください',true);return;}
    commit(draft=>{draft.mySets.find(x=>x.documentId===set.documentId).body.budgetMinor=budget;});
    announce('セット予算を更新しました');
  });
  root.querySelector('#experimental-three')?.addEventListener('click',()=>{if(experimentalEnabled){experimentalEnabled=false;render();}else openExperimentalThree();});
  if(view==='3d'&&experimentalEnabled)queueMicrotask(()=>{if(view==='3d'&&experimentalEnabled)openExperimentalThree();});
  document.querySelector('.room-canvas')?.addEventListener('click',event=>{
    if(walkPlacing&&canvasMode==='walk'&&view==='2d'){if(event.target.closest('.floor-shape,.floor-covering'))placeWalker(event,event.currentTarget);else announce('空いている床面を選んでください');return;}
    if(fixtureTool&&view==='2d'){finishFixture(localCoordinates(event,event.currentTarget));return;}
    if (!placementType || canvasMode!=='select') return;
    if (!event.target.closest('.floor-shape,.floor-covering')&&!(placementType==='television'&&event.target.closest('[data-slot]'))) {announce('床面の空いている場所を選択してください');return;}
    placeFurnitureAt(placementCoordinates(event,event.currentTarget));
  });
  for (const el of document.querySelectorAll('#create-myset, #product-create-myset')) el.addEventListener('click', () => {
    const layout = currentLayout(); if (!layout) return;
    activePanel = 'sets';
    commit((draft) => { const source = draft.layouts.find((item) => item.documentId === layout.documentId); const item = makeMySet(source, `${source.body.name} のマイセット`); draft.mySets.push(item); draft.selection.mySetId = item.documentId; });
  });
  document.querySelector('#product-form')?.addEventListener('submit', (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget), name = String(data.get('name') || '').trim(), urlText = String(data.get('url') || '').trim();
    const dimension = (key) => data.get(key) === '' ? null : Number(data.get(key));
    const dims = { widthMm: dimension('width'), depthMm: dimension('depth'), heightMm: dimension('height') };
    const priceValue = data.get('price') === '' ? null : Number(data.get('price'));
    if (!name || Object.values(dims).some((value) => value !== null && (!Number.isInteger(value) || value <= 0)) || (priceValue !== null && (!Number.isInteger(priceValue) || priceValue < 0))) { announce('商品名、寸法、価格を確認してください', true); return; }
    let sourceUrl = null;
    if (urlText) { try { const parsed = new URL(urlText); if (!safeExternalUrl(parsed.href)) throw new Error(); sourceUrl = parsed.href; } catch { announce('URLはhttpまたはhttpsで入力してください', true); return; } }
    const now = new Date().toISOString();
    const product = { documentId: uid('product'), revisionId: uid('pr'), version: 1, parentRevisionId: null, forkedFromRevisionId: null, projectId: state.project.id, createdAt: now,
      body: { schemaVersion: 1, name, sourceUrl, dimensions: dims, price: priceValue === null ? null : { amountMinor: priceValue, currency: 'JPY', checkedAt: now.slice(0, 10) }, source: 'manual' } };
    commit((draft) => {
      draft.products.push(product);
      const choice=ensurePurchaseChoice(draft,draft.selection.slotId);
      if (choice && !choice.candidateProductRevisionIds.includes(product.revisionId)) choice.candidateProductRevisionIds.push(product.revisionId);
    });
    event.currentTarget.reset(); announce('商品候補を保存しました。URLへのアクセスは行っていません。');
  });
  document.querySelector('#myset-form')?.addEventListener('submit', (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget), setId = state.selection.mySetId;
    const targetLayout = state.layouts.find((item) => item.documentId === data.get('layoutId'));
    const budget = data.get('budget') === '' ? null : Number(data.get('budget'));
    if (budget !== null && (!Number.isInteger(budget) || budget < 0)) { announce('予算は0以上の整数で入力してください', true); return; }
    commit((draft) => {
      const set = draft.mySets.find((item) => item.documentId === setId); if (!set) return;
      set.body.name = String(data.get('name')).trim() || set.body.name; set.body.mode = data.get('mode');
      set.body.tags = [...new Set(String(data.get('tags') || '').split(',').map((item) => item.trim()).filter(Boolean))]; set.body.budgetMinor = budget;
      if (targetLayout && targetLayout.revisionId !== set.body.layoutRevisionId) {
        const prior = new Map(set.body.choices.map((choice) => [choice.slotId, choice]));
        set.body.layoutRevisionId = targetLayout.revisionId;
        set.body.choices = targetLayout.body.slots.map((slot) => prior.get(slot.id) || { slotId: slot.id, ownership: 'planned', selectedProductRevisionId: null, candidateProductRevisionIds: [] });
        draft.selection.layoutId = targetLayout.documentId; draft.selection.slotId = null;
      }
    });
  });
  document.querySelectorAll('[data-open-myset]').forEach((button) => button.onclick = () => {
    const set = state.mySets.find((item) => item.documentId === button.dataset.openMyset), layout = layoutByRevision(set?.body.layoutRevisionId);
    if (!set || !layout) return;
    const plan = state.floorPlans.find((item) => item.revisionId === layout.body.floorPlanRevisionId);
    if (!plan) { announce('このマイセットが参照する間取り版がありません', true); return; }
    if (state.layouts.some((item) => item.revisionId === layout.revisionId)) {
      selectOnly((draft) => { draft.selection.mySetId = set.documentId; draft.selection.layoutId = layout.documentId; draft.selection.floorPlanId = plan.documentId; draft.selection.slotId = null; });
      return;
    }
    commit((draft) => {
      const layoutBranch = deep(layout); layoutBranch.documentId = uid('layout'); layoutBranch.revisionId = uid('lr'); layoutBranch.version = 1;
      layoutBranch.parentRevisionId = null; layoutBranch.forkedFromRevisionId = layout.revisionId; layoutBranch.createdAt = new Date().toISOString();
      const setBranch = deep(set); setBranch.documentId = uid('myset'); setBranch.revisionId = uid('sr'); setBranch.version = 1;
      setBranch.parentRevisionId = null; setBranch.forkedFromRevisionId = set.revisionId; setBranch.createdAt = new Date().toISOString();
      setBranch.body.name = `${set.body.name}（再開）`; setBranch.body.layoutRevisionId = layoutBranch.revisionId;
      draft.layouts.push(layoutBranch); draft.mySets.push(setBranch); draft.selection.layoutId = layoutBranch.documentId;
      draft.selection.mySetId = setBranch.documentId; draft.selection.floorPlanId = plan.documentId; draft.selection.slotId = null;
    });
    announce('元のマイセットを残して、以前の配置版から編集用の分岐を作りました');
  });
  root.querySelectorAll('[data-purchase-slot]').forEach(button=>button.onclick=()=>{fixtureTool=null;selectedFixtureId=null;if(button.hasAttribute('data-open-products'))activePanel='products';selectOnly(draft=>{draft.selection.slotId=button.dataset.purchaseSlot;});});
  document.querySelectorAll('[data-add-candidate]').forEach((button) => button.onclick = () => {
    const setId = currentMySet()?.documentId, slotId = state.selection.slotId, revisionId = button.dataset.addCandidate;
    commit((draft) => { const choice=ensurePurchaseChoice(draft,slotId); if (choice && !choice.candidateProductRevisionIds.includes(revisionId)) choice.candidateProductRevisionIds.push(revisionId); });
  });
  document.querySelectorAll('[data-select-product]').forEach((button) => button.onclick = () => {
    const setId = currentMySet()?.documentId, slotId = state.selection.slotId, revisionId = button.dataset.selectProduct;
    commit((draft) => { const choice = draft.mySets.find((item) => item.documentId === setId)?.body.choices.find((item) => item.slotId === slotId); if (choice?.candidateProductRevisionIds.includes(revisionId)) choice.selectedProductRevisionId = revisionId; });
  });
  document.querySelectorAll('[data-remove-candidate]').forEach((button) => button.onclick = () => {
    const setId = currentMySet()?.documentId, slotId = state.selection.slotId, revisionId = button.dataset.removeCandidate;
    commit((draft) => {
      const choice = draft.mySets.find((item) => item.documentId === setId)?.body.choices.find((item) => item.slotId === slotId);
      if (!choice) return;
      choice.candidateProductRevisionIds = choice.candidateProductRevisionIds.filter((id) => id !== revisionId);
      if (choice.selectedProductRevisionId === revisionId) choice.selectedProductRevisionId = null;
    });
  });
  document.querySelectorAll('[data-ownership]').forEach((select) => select.onchange = () => {
    const setId = state.selection.mySetId, slotId = select.dataset.ownership, ownership = select.value;
    commit((draft) => { const choice=ensurePurchaseChoice(draft,slotId); if (choice) choice.ownership = ownership; });
  });
  document.querySelector('#product-search')?.addEventListener('submit',event=>{event.preventDefault();productQuery=String(new FormData(event.target).get('query')??'').trim();render();root.querySelector('#product-query')?.focus({preventScroll:true});});
  document.querySelector('#clear-product-search')?.addEventListener('click',()=>{productQuery='';render();root.querySelector('#product-query')?.focus({preventScroll:true});});
  document.querySelector('#set-filter-tag')?.addEventListener('change', (event) => { setFilters.tag = event.target.value; setFilters.page = 1; render(); });
  document.querySelector('#set-filter-type')?.addEventListener('change', (event) => { setFilters.furnitureType = event.target.value; setFilters.page = 1; render(); });
  document.querySelector('#set-sort')?.addEventListener('change', (event) => { setFilters.sort = event.target.value; setFilters.page = 1; render(); });
  document.querySelectorAll('[data-page]').forEach((button) => button.onclick = () => { setFilters.page += button.dataset.page === 'next' ? 1 : -1; render(); });
  document.querySelector('#apply-product-dimensions')?.addEventListener('click', applyProductDimensionsAsBranch);
  document.querySelector('#duplicate-myset')?.addEventListener('click', duplicateMySet);
  document.querySelector('#confirm-myset')?.addEventListener('click', () => confirmMySet());
  document.querySelectorAll('[data-plan]').forEach((button) => button.onclick = () => {
    selectOnly((draft) => { draft.selection.floorPlanId = button.dataset.plan; const first = layoutsForPlan(draft.floorPlans.find((p) => p.documentId === button.dataset.plan))[0]; draft.selection.layoutId = first?.documentId || ''; draft.selection.mySetId = draft.mySets.find((item) => item.body.layoutRevisionId === first?.revisionId)?.documentId || ''; draft.selection.slotId = null; });
  });
  document.querySelectorAll('[data-layout]').forEach((button) => button.onclick = () => selectOnly((draft) => { draft.selection.layoutId = button.dataset.layout; const layout = draft.layouts.find((item) => item.documentId === button.dataset.layout); draft.selection.mySetId = draft.mySets.find((item) => item.body.layoutRevisionId === layout?.revisionId)?.documentId || ''; draft.selection.slotId = null; }));
  document.querySelector('#plan-select').onchange = (event) => {
    fixtureTool=null;selectedFixtureId=null;
    const nextPlan = state.floorPlans.find((item) => item.documentId === event.target.value);
    selectOnly((draft) => { draft.selection.floorPlanId = nextPlan.documentId; const first = layoutsForPlan(nextPlan)[0]; draft.selection.layoutId = first?.documentId || ''; draft.selection.mySetId = draft.mySets.find((item) => item.body.layoutRevisionId === first?.revisionId)?.documentId || ''; draft.selection.slotId = null; });
  };
  document.querySelector('#layout-select').onchange = (event) => selectOnly((draft) => { draft.selection.layoutId = event.target.value; const layout = draft.layouts.find((item) => item.documentId === event.target.value); draft.selection.mySetId = draft.mySets.find((item) => item.body.layoutRevisionId === layout?.revisionId)?.documentId || ''; draft.selection.slotId = null; });
  document.querySelectorAll('[data-view]').forEach((button) => button.onclick = () => {
    try {
      if(button.dataset.view==='walk'){startWalk('walk');return;}
      fixtureTool=null;selectedFixtureId=null;stopWalkHold();walkPlacing=false;view=button.dataset.view;
      if(view==='3d'&&canvasMode==='walk')canvasMode='select';
      if(view==='2d'&&canvasMode==='orbit')canvasMode='select';
      render();
    }
    catch (error) { view = '2d'; render(); announce(`3D表示を開けなかったため2D表示に戻しました。${error.message}`, true); }
  });
  document.querySelector('#add-plan')?.addEventListener('click',openRoomDialog);
  document.querySelector('#add-layout')?.addEventListener('click', () => {
    const plan = currentPlan();
    commit((draft) => { const targetPlan = draft.floorPlans.find((entry) => entry.documentId === plan.documentId); const layout = createLayoutDocument(targetPlan, `新しい配置案 ${layoutsForPlan(plan).length+1}`); draft.layouts.push(layout); draft.selection.layoutId = layout.documentId; draft.selection.mySetId = ''; draft.selection.slotId = null; });
  });
  root.querySelectorAll('[data-catalog-category]').forEach(button=>button.onclick=()=>{catalogCategory=button.dataset.catalogCategory;render();root.querySelector('[data-catalog-category="'+catalogCategory+'"]')?.focus({preventScroll:true});});
  bindFurnitureDrop();
  document.querySelectorAll('[data-migrate]').forEach((button) => button.onclick = () => {
    const source = state.layouts.find((entry) => entry.documentId === button.dataset.migrate), plan = currentPlan();
    if (!source || !plan) return;
    commit((draft) => {
      const activePlan = draft.floorPlans.find((entry) => entry.documentId === plan.documentId);
      const copy = createLayoutDocument(activePlan, `${source.body.name} のコピー`);
      copy.forkedFromRevisionId = source.revisionId; copy.body.slots = deep(source.body.slots);
      draft.layouts.push(copy); draft.selection.layoutId = copy.documentId; draft.selection.mySetId = ''; draft.selection.slotId = null;
    });
    announce('配置案をコピーしました。新しい間取りに合うか確認してください。');
  });
  document.querySelector('#delete-slot')?.addEventListener('click', deleteSelected);
  if(document.querySelector('#slot-form'))bindVariantField(document.querySelector('#slot-form'), selectedEffectiveSlot());
  document.querySelector('#slot-form')?.addEventListener('submit', (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const slotId = state.selection.slotId;
    const locked=selectedEffectiveSlot()?.dimensionSource==='product';
    const dims=['widthMm','depthMm','heightMm'].map(key=>Number(data.get(key)));
    const [xMm,zMm,yawDeg]=['xMm','zMm','yawDeg'].map(key=>Number(data.get(key)));
    if ((!locked&&dims.some(n=>!Number.isSafeInteger(n)||n<=0))||![xMm,zMm].every(Number.isSafeInteger)||!Number.isFinite(yawDeg)) { announce('寸法と位置は整数mmで、寸法は1以上で入力してください',true);return; }
    commit((draft) => { const layout = draft.layouts.find((entry) => entry.documentId === draft.selection.layoutId); const slot = layout.body.slots.find((entry) => entry.id === slotId); layout.body.name = String(data.get('layoutName')).trim() || layout.body.name; if(!locked){Object.assign(slot.dimensions, { widthMm:dims[0], depthMm:dims[1], heightMm:dims[2] });if(data.has('variant'))slot.modelKey=String(data.get('variant'));} Object.assign(slot.pose, {xMm,zMm,yawMilliDeg:normalizeAngle(yawDeg*1000)}); slot.appearance = { color: data.get('color'), material: data.get('material') }; });
  });
  document.querySelector('#plan-form')?.addEventListener('submit', (event) => {
    event.preventDefault(); const form = event.currentTarget, data = new FormData(form), plan = currentPlan();
    const vertices = plan.body.vertices.map((vertex, i) => ({ ...vertex, xMm: Number(data.get(`vx${i}`)), zMm: Number(data.get(`vz${i}`)) }));
    if (vertices.some((p) => !Number.isInteger(p.xMm) || !Number.isInteger(p.zMm))) { announce('座標は整数mmで入力してください', true); return; }
    const candidate = { ...deep(plan.body), name: String(data.get('name')).trim() || '間取り', ceilingMm: data.get('ceilingMm') === '' ? null : Number(data.get('ceilingMm')), vertices };
    const validation = validateFloorPlan(candidate);
    if (!validation.valid) { announce(validation.errors[0], true); return; }
    const normalized = normalizeFloorPlan(candidate);
    commit((draft) => { const target = draft.floorPlans.find((entry) => entry.documentId === plan.documentId); target.body = normalized; });
  });
  bindSelectionFrame();
  document.querySelectorAll('.furniture[data-slot]').forEach((group) => {
    group.addEventListener('click', () => { if(!placementType&&!fixtureTool && canvasMode==='select'){selectedFixtureId=null;selectOnly((draft) => { draft.selection.slotId = group.dataset.slot; });} });
    group.addEventListener('keydown', (event) => {
      const selecting = event.key === 'Enter' || event.key === ' ';
      if (!selecting && !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'r', 'R', 'Delete', 'Backspace'].includes(event.key)) return;
      if (event.ctrlKey || event.metaKey || event.altKey || canvasMode!=='select') return;
      event.preventDefault();
      event.stopPropagation();
      const slotId = group.dataset.slot;
      if (selecting) selectOnly((draft) => { draft.selection.slotId = slotId; });
      else {
        state.selection.slotId = slotId;
        moveSelected(event.key, event.shiftKey ? 500 : 100);
      }
      root.querySelector(`.furniture[data-slot="${CSS.escape(slotId)}"]`)?.focus();
    });
    group.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag || placementType || fixtureTool || canvasMode!=='select') return;
      const svg = group.closest('svg');
      const current = currentLayout().body.slots.find((slot) => slot.id === group.dataset.slot);
      if (!current || !svg) return;
      const isometric = svg.classList.contains('isometric');
      const isoScale = isometric ? Number(svg.dataset.isoScale) : null;
      if (isometric && (!Number.isFinite(isoScale) || isoScale <= 0)) return;
      const origin = isometric ? svgPointerPosition(event, svg) : localCoordinates(event, svg);
      event.preventDefault(); group.setPointerCapture(event.pointerId);
      const pieces = Array.from(svg.querySelectorAll(`.furniture[data-slot="${CSS.escape(group.dataset.slot)}"]`));
      drag = {
        pointerId: event.pointerId, slotId: group.dataset.slot, start: deep(state), svg,
        isometric, isoScale, pieces,
        startPose: { xMm: current.pose.xMm, zMm: current.pose.zMm }, origin,
      };
      selectedFixtureId=null;state.selection.slotId = group.dataset.slot;
      svg.querySelectorAll('.furniture').forEach((piece) => piece.classList.toggle('selected', piece.dataset.slot === group.dataset.slot));
      const frame=svg.querySelector('.furniture-selection-frame');if(frame&&frame.dataset.editSlot!==group.dataset.slot)frame.style.display='none';
    });
    group.addEventListener('pointermove', (event) => {
      if (!drag || drag.pointerId !== event.pointerId || drag.slotId !== group.dataset.slot || !group.hasPointerCapture(event.pointerId)) return;
      const point = draggedPosition(event);
      if (drag.isometric) {
        // Move every occupied component of the same slot by the same projected floor-plane delta.
        const delta = project3d(point.xMm - drag.startPose.xMm, 0, point.zMm - drag.startPose.zMm);
        for (const piece of drag.pieces) {
          piece.setAttribute('data-x', point.xMm); piece.setAttribute('data-z', point.zMm);
          piece.setAttribute('transform', `translate(${delta.x * drag.isoScale} ${delta.y * drag.isoScale})`);
        }
      } else {
        group.setAttribute('data-x', point.xMm); group.setAttribute('data-z', point.zMm);
        const p = svgPlanPosition(drag.svg, point.xMm, point.zMm);
        group.setAttribute('transform', group.getAttribute('transform').replace(/^translate\([^)]*\)/, `translate(${p.x} ${p.y})`));
        const frame=drag.svg.querySelector('.furniture-selection-frame');if(frame?.dataset.editSlot===drag.slotId)frame.setAttribute('transform',group.getAttribute('transform'));
        const preview=effectiveLayout(), slot=preview.slots.find(s=>s.id===drag.slotId);Object.assign(slot.pose,point);attachTelevision(preview,slot,point);syncTelevisionSupports(preview);
        const issues=issuesForSlot(validateLayout(currentPlan().body,preview),drag.slotId);
        group.classList.toggle('edit-conflict',issues.some(i=>i.severity==='BLOCK'||i.severity==='UNKNOWN'));
        if(frame?.dataset.editSlot===drag.slotId)setSelectionPreview(frame,slot,issues);
      }
    });
    group.addEventListener('pointerup', (event) => {
      if (!drag || drag.pointerId !== event.pointerId || drag.slotId !== group.dataset.slot) return;
      const point = draggedPosition(event), before = drag.start, startPose = drag.startPose;
      drag = null;
      const changed = deep(before); changed.selection.slotId = group.dataset.slot;
      const target = changed.layouts.find((entry) => entry.documentId === changed.selection.layoutId).body.slots.find((slot) => slot.id === group.dataset.slot);
      target.pose.xMm = point.xMm; target.pose.zMm = point.zMm;
      if (point.xMm !== startPose.xMm || point.zMm !== startPose.zMm) {
        history.push(before); if (history.length > 80) history.shift(); future = [];
        const body=changed.layouts.find(e=>e.documentId===changed.selection.layoutId).body;
        if(target.type==='television')attachTelevision(body,target,point);
        syncTelevisionSupports(body);
        state = changed; if (recoveryActive) saveRecoveryDraft(state); render(); if(issuesForSlot(currentIssues(),target.id).some(i=>i.severity==='BLOCK'))announce('家具が干渉しています',true,false,1200);
      } else { state = changed; render(); }
    });
    const cancelDrag = (event) => {
      if (!drag || drag.pointerId !== event.pointerId || drag.slotId !== group.dataset.slot) return;
      const before = drag.start; drag = null; state = before; render();
    };
    group.addEventListener('pointercancel', cancelDrag);
    group.addEventListener('lostpointercapture', cancelDrag);
  });
  document.querySelectorAll('[data-target]').forEach((button) => button.onclick = () => {
    const id = button.dataset.target, slot = currentLayout().body.slots.find((entry) => entry.id === id);
    if (slot) { activePanel=null;selectOnly((draft) => { draft.selection.slotId = slot.id; }); }
  });
  document.querySelector('#fit-view').onclick = () => {canvasZoom=1;canvasPan={x:0,y:0};orbit={...DEFAULT_ORBIT};render();announce('間取り全体を表示しています');};
  document.querySelector('#zoom-in').onclick = () => zoomCanvas(1.12);
  document.querySelector('#zoom-out').onclick = () => zoomCanvas(0.89);
  document.querySelector('#simplified-toggle').onclick = () => { simplifiedMode = !simplifiedMode; render(); announce(simplifiedMode ? '低負荷表示を有効にしました' : '標準表示に戻しました'); };
  bindCanvasNavigation();
  document.onkeydown = keyHandler;
}

// REQ-02 / T02: retain the offset between the grabbed point and the furniture center.
function draggedPosition(event) {
  if (drag.isometric) {
    const point=svgPointerPosition(event,drag.svg),d=invertOrbitFloor((point.x-drag.origin.x)/drag.isoScale,(point.y-drag.origin.y)/drag.isoScale,orbit);
    return {xMm:drag.startPose.xMm+Math.round(d.xMm),zMm:drag.startPose.zMm+Math.round(d.zMm)};
  }
  const point = localCoordinates(event, drag.svg);
  return {
    xMm: drag.startPose.xMm + point.xMm - drag.origin.xMm,
    zMm: drag.startPose.zMm + point.zMm - drag.origin.zMm,
  };
}

function svgPlanPosition(svg, xMm, zMm) {
  const plan = currentPlan(), vertices = plan.body.vertices;
  const minX = Math.min(...vertices.map((p) => p.xMm)), maxX = Math.max(...vertices.map((p) => p.xMm)), minZ = Math.min(...vertices.map((p) => p.zMm)), maxZ = Math.max(...vertices.map((p) => p.zMm));
  const margin=Math.max(maxX-minX,maxZ-minZ)*0.12+140,scale=Math.min(720/(maxX-minX+margin*2),500/(maxZ-minZ+margin*2)),x0=(850-(maxX-minX+margin*2)*scale)/2,y0=(580-(maxZ-minZ+margin*2)*scale)/2;
  return { x:x0+margin*scale+(xMm-minX)*scale, y:40+y0+(maxZ-zMm+margin)*scale };
}

function moveSelected(key, step) {
  const slot = selectedSlot(); if (!slot) return;
  if (key === 'Delete' || key === 'Backspace') { deleteSelected(); return; }
  commit((draft) => {
    const target = draft.layouts.find((entry) => entry.documentId === draft.selection.layoutId).body.slots.find((entry) => entry.id === slot.id);
    if (key === 'ArrowLeft') target.pose.xMm -= step;
    if (key === 'ArrowRight') target.pose.xMm += step;
    if (key === 'ArrowUp') target.pose.zMm += step;
    if (key === 'ArrowDown') target.pose.zMm -= step;
    if(key.startsWith('Arrow'))attachTelevision(draft.layouts.find(e=>e.documentId===draft.selection.layoutId).body,target,target.pose);
    if (key.toLowerCase() === 'r') target.pose.yawMilliDeg = normalizeAngle((target.pose.yawMilliDeg || 0) + 15000);
  });
}

function keyHandler(event) {
  if (document.querySelector('dialog[open]')) return;
  if (event.key==='Escape') {if(document.pointerLockElement===lockedLook&&lockedLook){event.preventDefault();stopWalkHold();releaseMouseLook();return;}if(cancelSelectionEdit){cancelSelectionEdit();return;}if(cancelFurnitureDrop){cancelFurnitureDrop();return;}if(cancelPersonDrop){cancelPersonDrop();return;}if(walkSettingsOpen){walkSettingsOpen=false;render();}else if(activePanel)closePanel();else if(walkPlacing){walkPlacing=false;if(enhancedWalk()){view='walk';walkPerspective='tps';}render();}else if(canvasMode==='walk')endWalk();else if(placementType){placementType=null;render();}else if(focusView){focusView=false;render();} return;}
  if(cancelSelectionEdit){event.preventDefault();return;}
  const tag = document.activeElement?.tagName;
  const typing = ['INPUT','TEXTAREA','SELECT'].includes(tag) || document.activeElement?.isContentEditable;
  if(!typing&&canvasMode==='orbit'&&!event.ctrlKey&&!event.metaKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
    event.preventDefault();orbit=normalizeCamera(orbit.yaw+(event.key==='ArrowLeft'?-0.12:event.key==='ArrowRight'?0.12:0),orbit.pitch+(event.key==='ArrowUp'?0.08:event.key==='ArrowDown'?-0.08:0));render();return;
  }
  if(!typing&&canvasMode==='walk'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
    if(fpsReady()&&canMovePose()&&FPS_KEYS.has(event.code)){
      event.preventDefault();
      if(!fpsKeys.has(event.code)&&!event.repeat){fpsKeys.add(event.code);updateFpsMotion(true);}
      return;
    }
    const direction=({arrowup:'forward',w:'forward',arrowdown:'back',s:'back',arrowleft:'left',a:'left',arrowright:'right',d:'right',q:'turn-left',e:'turn-right'})[event.key.toLowerCase()];
    if(direction){event.preventDefault();stepPerson(direction);return;}
    if(['delete','backspace','r'].includes(event.key.toLowerCase()))return;
  }
  if(canvasMode==='walk')return;
  if(!typing&&(event.ctrlKey||event.metaKey)&&!event.altKey){
    if(event.key.toLowerCase()==='c'&&selectedSlot()){event.preventDefault();furnitureClipboard=deep(selectedSlot());announce('家具をコピーしました');return;}
    if(event.key.toLowerCase()==='v'&&furnitureClipboard&&currentLayout()){
      event.preventDefault();const slot=deep(furnitureClipboard);slot.id=uid(slot.type);delete slot.supportSlotId;slot.pose.yMm=0;slot.pose.xMm+=150;slot.pose.zMm-=150;
      commit(draft=>{draft.layouts.find(e=>e.documentId===draft.selection.layoutId).body.slots.push(slot);draft.selection.slotId=slot.id;});
      furnitureClipboard=deep(slot);return;
    }
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
  else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
  else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
  else if (!typing && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','r','R','Delete','Backspace'].includes(event.key)) { event.preventDefault(); moveSelected(event.key, event.shiftKey ? 500 : 100); }
}

function applyCanvasViewport() {
  const svg=root.querySelector('.room-canvas');
  if (svg) {
    if(view==='walk'){svg.dataset.zoom='1';svg.style.transform='none';return;}
    svg.dataset.zoom=String(canvasZoom);
    svg.style.transform=`translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`;
    svg.style.transformOrigin='center center';
    const frame=svg.querySelector('.furniture-selection-frame');if(frame&&!cancelSelectionEdit){const slot=selectedEffectiveSlot();if(slot)updateSelectionFrame(frame,slot,svg);}
  }
  const label=root.querySelector('.zoom-label');
  if(label) label.textContent=`${Math.round(canvasZoom*100)}%`;
}
function zoomCanvas(factor) {
  canvasZoom=Math.max(0.6,Math.min(2.8,canvasZoom*factor));
  if(canvasZoom<=1){canvasPan={x:0,y:0};}
  applyCanvasViewport();
}
function bindCanvasNavigation() {
  const stage=root.querySelector('.canvas-stage');
  if(!stage)return;
  const points=new Map();
  let lastPinch=null, panPointer=null, moved=false,walkMoved=false;
  const distance=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  // Only take touch navigation on empty canvas (or in explicit Pan mode).
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0 || event.target.closest('button,.selection-bar,.placement-bar,.walk-hud,[data-edit-handle],.wall-fixture') || fixtureTool || placementType || walkPlacing || drag)return;
    if(canvasMode==='walk'){
      if(walkSettingsOpen||doorAnimation||poseAnimation||document.pointerLockElement===stage)return;
      if(!points.size)walkMoved=false;else walkMoved=true;
      points.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,slotId:event.target.closest('[data-slot]')?.dataset.slot??null});
      stage.setPointerCapture(event.pointerId);event.preventDefault();return;
    }
    if(canvasMode==='orbit'){
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});stage.setPointerCapture(event.pointerId);if(points.size===2)lastPinch=distance();event.preventDefault();return;
    }
    if(canvasMode!=='pan' && (event.pointerType!=='touch' || event.target.closest('.furniture')))return;
    points.set(event.pointerId,{x:event.clientX,y:event.clientY});
    stage.setPointerCapture(event.pointerId);
    if(points.size===2){lastPinch=distance();panPointer=null;}
    else if(canvasMode==='pan')panPointer=event.pointerId;
    event.preventDefault();
  },true);
  stage.addEventListener('pointermove',event=>{
    const prev=points.get(event.pointerId);if(!prev)return;
    points.set(event.pointerId,{...prev,x:event.clientX,y:event.clientY});
    if(canvasMode==='orbit'){
      if(points.size>=2){const dist=distance();if(lastPinch&&dist>0)zoomCanvas(dist/lastPinch);lastPinch=dist;event.preventDefault();return;}
      orbit=normalizeCamera(orbit.yaw+(event.clientX-prev.x)*0.008,orbit.pitch+(event.clientY-prev.y)*0.005);refreshScene();event.preventDefault();return;
    }
    if(canvasMode==='walk'){
      if(points.size>1){walkMoved=true;return;}
      if(Math.hypot(event.clientX-prev.startX,event.clientY-prev.startY)>9)walkMoved=true;
      if(walkMoved&&view==='walk'&&avatarForLayout())lookBy(event.clientX-prev.x,event.clientY-prev.y);
      event.preventDefault();return;
    }
    if(points.size>=2){
      const dist=distance(); if(lastPinch && dist>0)zoomCanvas(dist/lastPinch); lastPinch=dist; moved=true;
    }else if(panPointer===event.pointerId){
      const maxX=stage.clientWidth*canvasZoom,maxY=stage.clientHeight*canvasZoom;
      canvasPan.x=Math.max(-maxX,Math.min(maxX,canvasPan.x+event.clientX-prev.x));
      canvasPan.y=Math.max(-maxY,Math.min(maxY,canvasPan.y+event.clientY-prev.y));moved=true;applyCanvasViewport();
    }
    event.preventDefault();
  });
  const end=event=>{
    const p=points.get(event.pointerId);if(!p)return;
    if(canvasMode==='walk'){
      const tap=event.type==='pointerup'&&!walkMoved&&points.size===1&&Math.hypot(event.clientX-p.startX,event.clientY-p.startY)<=9;
      points.delete(event.pointerId);
      if(tap){const id=experimentalViewport?experimentalViewport.pickSlot(event.clientX,event.clientY):p.slotId;selectWalkFurniture(id);}
      if(!points.size)walkMoved=false;return;
    }
    points.delete(event.pointerId);if(panPointer===event.pointerId)panPointer=null;if(points.size<2)lastPinch=null;if(!points.size){moved=false;if(canvasMode==='orbit')render();}};
  stage.addEventListener('pointerup',end);
  stage.addEventListener('pointercancel',end);
  stage.addEventListener('lostpointercapture',end);
}

function openRoomDialog() {
  const dialog = document.createElement('dialog'); dialog.className = 'room-dialog';
  dialog.innerHTML = `<form method="dialog" id="new-room-form"><div class="dialog-top"><div><span class="eyebrow">NEW FLOOR PLAN</span><h2>間取りを追加</h2></div><button class="icon-button" value="cancel" aria-label="閉じる">×</button></div><label>間取り名<input name="name" value="新しい間取り" maxlength="80" required></label><div class="field-grid"><label>横幅 <span>mm</span><input name="width" type="number" min="1000" max="50000" step="100" value="4600" required></label><label>奥行き <span>mm</span><input name="depth" type="number" min="1000" max="50000" step="100" value="3600" required></label></div><label>形状<select name="shape"><option value="rectangle">矩形</option><option value="l">L字</option></select></label><div class="dialog-actions"><button class="button button-light" value="cancel">キャンセル</button><button class="button button-dark" id="create-room" value="default">間取りを作成</button></div></form>${referralMarkup('new-plan')}`;
  root.append(dialog); dialog.showModal();observePromotions(dialog);
  dialog.querySelector('#new-room-form').addEventListener('submit', (event) => {
    if (event.submitter?.id !== 'create-room') return;
    event.preventDefault(); const data = new FormData(event.currentTarget), width = Number(data.get('width')), depth = Number(data.get('depth'));
    if (!Number.isInteger(width) || !Number.isInteger(depth) || width < 1000 || depth < 1000) return;
    commit(() => createFloorPlan(data.get('shape'), width, depth, String(data.get('name')).trim() || '新しい間取り'));
    dialog.close(); dialog.remove(); announce('間取りと配置案を追加しました');
  });
  dialog.addEventListener('close', () => {dialog.remove();observePromotions();}, { once: true });
}

window.addEventListener('resize',()=>{cancelSelectionEdit?.();if(view==='2d'&&canvasMode==='select')applyCanvasViewport();});
window.addEventListener('blur',()=>{cancelSelectionEdit?.();stopWalkHold();releaseMouseLook();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelSelectionEdit?.();stopWalkHold();releaseMouseLook();}});
document.addEventListener('keyup',event=>{if(fpsKeys.delete(event.code)){event.preventDefault();updateFpsMotion();}});
document.addEventListener('pointerlockchange',syncMouseLook);
document.addEventListener('pointerlockerror',()=>{if(fpsReady())announce('マウス視点を開始できません。画面ドラッグでも見回せます。',true);});
document.addEventListener('mousemove',event=>{if(lockedLook&&document.pointerLockElement===lockedLook)lookBy(event.movementX,event.movementY);});
initialize().catch((error) => { root.innerHTML = `<main class="fatal-error"><h1>アプリを開けませんでした</h1><p>${escapeHtml(error.message)}</p><p>ローカル開発サーバーから開いてください。</p></main>`; });

// Touch controls must never invoke text selection or the native long-press menu.
const gestureSurface=target=>target instanceof Element&&!target.closest('input,textarea,select,[contenteditable=true],a')&&target.closest('.canvas-stage,.walk-stick-group,.walk-roll-group,.walk-header button,.walk-look button,.walk-furniture-tools,.studio-toolbar button,.catalog-item,.person-drop,.selection-bar,.placement-bar,.top-actions button');
for(const type of ['contextmenu','selectstart'])document.addEventListener(type,event=>{
 if(gestureSurface(event.target)&&(event.pointerType==='touch'||matchMedia('(pointer: coarse), (hover: none)').matches))event.preventDefault();
},{capture:true});
