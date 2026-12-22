import {components,optionalComponents,roles,suggestions,componentType} from './registry.mjs?v=aw3';
import {initial,availableFor,registerComponent,selectRole,instruct,home,openComponent,rows,fields,viewContext,rowAction,adoptCandidate,setField,discard,runQuery,reviewCommand,cancelReview,confirmCommand,injectEvent,workspace,explain,session,pendingLayout} from './model.mjs?v=aw3';

const $=id=>document.getElementById(id),byId=new Map([...components,...optionalComponents].map(c=>[c.id,c]));
const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined&&text!==null)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn,cls='secondary')=>{const b=n('button',text,cls);b.type='button';b.addEventListener('click',()=>transition(fn,b));return b;};
let state=initial();
const mobile=()=>window.matchMedia('(max-width:760px)').matches;
function focusStage(){const el=$('stage-title');el.focus({preventScroll:true});if(mobile())$('stage').scrollIntoView({block:'start'});}
function focusCard(id){const el=document.querySelector('[data-component='+JSON.stringify(id)+']');if(el&&mobile())el.scrollIntoView({block:'start'});}
function transition(fn,source){
  document.querySelectorAll('.error').forEach(e=>e.remove());
  try{const next=fn();if(next)state=next;render();}
  catch(e){const message=e?.message||'処理できませんでした。';$('notice').textContent=message;const card=source?.closest('[data-component]');if(card){const error=n('p',message,'error');error.setAttribute('role','alert');card.append(error);error.scrollIntoView({block:'nearest'});}}
}
function updateHold(){
  const ctx=session(state),held=pendingLayout(state);
  $('discard').hidden=!ctx.changed&&!ctx.review;
  $('hold').hidden=!ctx.changed&&!held;
  $('hold').textContent=held?'新しい業務状態は、入力が終わってから反映します。':'編集中：画面と入力を保持します。';
}
function renderTop(){
  const group=$('roles');group.replaceChildren();
  for(const r of roles){const b=button(r.label,()=>selectRole(state,r.id),'role');b.dataset.role=r.id;b.setAttribute('aria-pressed',String(state.role===r.id));group.append(b);}
  const examples=$('examples');examples.replaceChildren();
  for(const ex of suggestions.filter(e=>e.roles.includes(state.role))){const b=button(ex.label,()=>{const next=instruct(state,ex.text);$('instruction').value=ex.text;queueMicrotask(focusStage);return next;},'suggestion');b.dataset.instruction=ex.text;examples.append(b);}
  $('event-text').textContent=state.role==='reviewer'?'申請が届くと、承認待ちの部品が加わります。':'申請を追加し、承認担当で確認できます。';
  if(state.role==='reviewer'&&state.registered.includes('attendance.exceptions')){const b=button('打刻漏れを確認',()=>{const next=instruct(state,'打刻漏れを確認');queueMicrotask(focusStage);return next;},'suggestion');b.dataset.instruction='打刻漏れを確認';examples.append(b);}
  const ctx=session(state);
  $('instruction').value=ctx.instruction;
}
// Presentation-only labels: keep the engine's diagnostic reasons and trace data unchanged.
function friendlyReason(reason){
  if(reason==='業務ステータス：未対応の必須業務')return '対応が必要な申請があります';
  if(reason==='フロー：直前の操作が指定した遷移先')return '操作から開いた部品';
  if(reason==='指示：登録語彙に一致')return '指示に合う部品';
  if(reason==='通常時：登録済みの業務状況')return '通常の業務状況';
  const related=reason.match(/^接続：(.+)の入力に関連する部品$/);
  return related?'接続：'+related[1]+'の入力を補助':reason;
}
const notices=new Map([
  ['指示に合う登録コンポーネントを組み合わせました。','指示に合う部品を表示しました。'],
  ['現在の業務状態から画面を構成しました。','現在の業務状況を表示しました。'],
  ['登録コンポーネントを開きました。','部品を開きました。'],
  ['接続定義から遷移先を開き、入力候補を作成しました。','次の画面を開きました。入力候補を確認してください。'],
  ['入力候補を反映しました。業務処理はまだ実行していません。','候補を反映しました。まだ実行していません。'],
  ['入力を破棄し、最新の業務状態を反映しました。','入力を破棄しました。最新の状態を表示します。'],
  ['内容を確認してください。業務処理は未実行です。','内容を確認してから確定してください。'],
  ['確認を取り消しました。入力は保持しています。','確認を取り消しました。入力は残っています。'],
  ['部品を追加登録しました。既存の指示と接続から再構成します。画面テンプレートの追加はありません。','部品を追加し、画面を組み直しました。'],
  ['新しい業務イベントを受信しました。編集中の画面は保持しています。','新しい申請が届きました。入力はそのままです。'],
  ['架空の業務イベントを受信し、現在の状態から再構成しました。','申請が届き、画面を更新しました。']
]);
const friendlyNotice=notice=>notices.get(notice)??notice;
const displaySource=source=>Array.from(byId).reduce((s,[id,c])=>s.replaceAll(id,c.label),source);
function format(v){return v===undefined||v===null||v===''?'未入力':String(v);}
function table(c,data,columnDefs,actionable=false){
  const wrap=n('div',null,'table-wrap'),t=n('table');t.setAttribute('aria-label',c.label);
  const visible=columnDefs.filter(f=>!f.hidden),head=t.createTHead().insertRow();
  for(const col of visible){const th=n('th',col.label);th.scope='col';head.append(th);}
  const actions=actionable?(c.rowActions??[]):[];
  if(actions.length){const th=n('th','操作');th.scope='col';head.append(th);}
  const body=t.createTBody();
  if(!data.length){const tr=body.insertRow(),td=tr.insertCell();td.colSpan=visible.length+(actions.length?1:0);td.className='empty';td.textContent=c.kind==='query'?'ここに照会結果が表示されます。':'データはありません。';}
  data.forEach((row,i)=>{const tr=body.insertRow();for(const col of visible){const td=tr.insertCell();if(col.type==='status')td.append(n('span',format(row[col.key]),'row-status'));else td.textContent=format(row[col.key]);}
    if(actions.length){const cell=tr.insertCell();actions.forEach((a,index)=>{
      const b=button(a.label,()=>{const next=rowAction(state,c.id,index,i);queueMicrotask(()=>focusCard(a.target));return next;},'row-action');
      b.dataset.actionTarget=a.target;b.dataset.row=String(i);cell.append(b);
    });}
  });
  wrap.append(t);return wrap;
}
function form(c,values){
  const wrap=n('div',null,'fields');
  for(const f of c.fields??[]){
    const label=n('label',f.label,'field');let el;
    if(f.options){el=n('select');const opt=n('option','選択する');opt.value='';el.append(opt);for(const o of f.options){const opt=n('option',o);opt.value=o;el.append(opt);}}
    else{el=n('input');el.type=f.type==='date'?'date':f.type==='integer'?'number':'text';}
    el.id=c.id+'-'+f.key;el.value=values[f.key]??'';el.readOnly=!!f.readonly;
    if(f.readonly)el.setAttribute('aria-readonly','true');
    el.addEventListener('input',()=>{try{state=setField(state,c.id,f.key,el.value);document.querySelector('[data-component='+JSON.stringify(c.id)+'] .review')?.remove();const t=document.querySelector('[data-component='+JSON.stringify(c.id)+'] .query-result');if(t)t.replaceChildren(table(c,[],c.columns));updateHold();}catch(e){$('notice').textContent=e.message;}});
    label.htmlFor=el.id;label.append(el);wrap.append(label);
  }
  return wrap;
}
function renderCard(item){
  const c=byId.get(item.id),ctx=session(state),card=n('article',null,'component-card'+(item.required?' required':'')+(ctx.focus===item.id?' focus-card':''));
  card.dataset.component=c.id;
  const head=n('div',null,'card-head'),titles=n('div');
  if(item.required)titles.append(n('span','必須対応','required-badge'));
  titles.append(n('h3',c.label));head.append(titles,n('span',componentType[c.kind],'kind'));card.append(head,n('p',friendlyReason(item.reason),'reason'));
  if(c.kind==='table'){
    const data=rows(state,c.id);
    if(item.required)card.append(n('p',data.length+' 件の対応が必要','required-count'));
    card.append(table(c,data,c.columns,true));
    return card;
  }
  const values=fields(state,c.id),candidate=ctx.candidate?.target===c.id?ctx.candidate:null;
  if(candidate){
    const box=n('div',null,'candidate');box.append(n('strong','入力候補'),n('p','「'+byId.get(candidate.source).label+'」から取得'));
    const list=n('dl');for(const f of c.fields.filter(f=>Object.hasOwn(candidate.values,f.key))){list.append(n('dt',f.label),n('dd',format(candidate.values[f.key])));}box.append(list);
    const b=button('候補を反映',()=>adoptCandidate(state,c.id),'primary');b.dataset.adopt=c.id;box.append(b);card.append(box);
  }
  if(c.contextQuery&&!candidate){const data=viewContext(state,c.id);if(data.length)card.append(table(c,data,c.contextColumns));}
  card.append(form(c,values));
  const operation=button(c.actionLabel,()=>c.kind==='query'?runQuery(state,c.id):reviewCommand(state,c.id),'primary');operation.dataset.execute=c.id;operation.disabled=!!candidate;card.append(operation);
  if(c.kind==='query'){
    const result=n('div',null,'query-result');result.append(table(c,rows(state,c.id),c.columns));card.append(result);
  }else if(ctx.review?.id===c.id){
    const panel=n('div',null,'review');panel.append(n('strong','内容の確認'));
    const dl=n('dl');for(const f of c.fields.filter(f=>Object.hasOwn(ctx.review.input,f.key))){dl.append(n('dt',f.label),n('dd',format(ctx.review.input[f.key])));}panel.append(dl);
    const actions=n('div',null,'review-actions'),yes=button(c.confirmLabel,()=>{const next=confirmCommand(state,c.id);queueMicrotask(focusStage);return next;},'primary');
    yes.dataset.confirm=c.id;actions.append(yes,button('取消',()=>cancelReview(state)));panel.append(actions);card.append(panel);
  }
  return card;
}
function renderWorkspace(){
  const ctx=session(state),active=workspace(state);
  $('stage-title').textContent=ctx.focus?byId.get(ctx.focus)?.label??'業務ダッシュボード':ctx.instruction?'「'+ctx.instruction+'」の作業面':'業務ダッシュボード';
  $('notice').textContent=friendlyNotice(ctx.notice)||'上の指示例や申請ボタンを試してください。';
  updateHold();
  $('stage-count').textContent=availableFor(state).length+'部品 → '+active.length+'表示';
  const cards=$('cards');cards.replaceChildren();for(const item of active)cards.append(renderCard(item));
  const bottom=$('bottom');bottom.replaceChildren();
  if(ctx.focus)bottom.append(button('← 作業面に戻る',()=>home(state)));
  const total=active.filter(x=>x.required).length;
  if(total)bottom.append(n('small','必須対応は完了するまで表示されます。'));
}
function renderInspector(){
  const info=explain(state),counts=$('counts');counts.replaceChildren();
  const source=n('span',null,'count-item');source.append(n('strong',String(info.available.length)),n('small','利用可能'));
  const active=n('span',null,'count-item');active.append(n('strong',String(info.active.length)),n('small','表示中'));
  counts.append(source,n('span','→','arrow'),active);
  const map=$('part-map');map.replaceChildren();
  for(const id of info.available){const chip=n('span',byId.get(id).label,'part-chip'+(info.active.some(x=>x.id===id)?' selected':''));map.append(chip);}
  const current=$('active-parts');current.replaceChildren();for(const item of info.active){const c=byId.get(item.id),row=n('div',null,'active-part'+(item.required?' obligated':''));row.append(n('strong',c.label),n('small',friendlyReason(item.reason)));current.append(row);}
  const reg=$('register-part');const added=state.registered.includes('attendance.exceptions');reg.disabled=added||state.role!=='reviewer';reg.textContent=added?'登録済み：勤怠例外一覧':state.role!=='reviewer'?'承認担当で登録を試す':'＋ 勤怠例外一覧を登録';
  const parts=$('parts');parts.replaceChildren();
  for(const c of availableFor(state)){
    const card=n('div',null,'part'),h=n('div',null,'part-head');h.append(n('strong',c.label),n('span',componentType[c.kind],'kind'));card.append(h,n('code',c.id));
    const ioLabel=f=>f.label+'（'+f.semantic+'）';
    const inputs=(c.fields??[]).map(ioLabel),outputs=(c.columns??[]).filter(f=>!f.hidden).map(ioLabel);
    if(inputs.length)card.append(n('small','入力：'+inputs.join('・')));
    if(outputs.length)card.append(n('small','出力：'+outputs.join('・')));
    for(const a of c.rowActions??[])card.append(n('small','接続先 → '+byId.get(a.target).label));
    if(c.required)card.append(n('small','未対応の申請があると表示'));
    const b=button('部品を開く',()=>{const next=openComponent(state,c.id);queueMicrotask(focusStage);return next;},'tiny');b.dataset.open=c.id;card.append(b);parts.append(card);
  }
  const trace=$('trace');trace.replaceChildren();for(const t of session(state).trace.slice().reverse()){trace.append(n('li',displaySource(t.source)+' → '+t.components.map(id=>byId.get(id).label).join(' / ')));}
  if(!trace.children.length)trace.append(n('li','初期画面を表示'));
  $('json').textContent=JSON.stringify(info,null,2);
}
function render(){renderTop();renderWorkspace();renderInspector();}
function runInstruction(){transition(()=>{const next=instruct(state,$('instruction').value);queueMicrotask(focusStage);return next;},$('compose'));}
$('compose').addEventListener('click',runInstruction);
$('instruction').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runInstruction();}});
$('event').addEventListener('click',()=>{try{state=injectEvent(state,'leave.received');if(session(state).held){$('notice').textContent=friendlyNotice(session(state).notice);updateHold();renderInspector();}else{render();focusStage();}}catch(e){$('notice').textContent=e.message;}});
$('inspect').addEventListener('click',()=>{const d=$('registry-details');d.open=true;d.scrollIntoView({block:'start'});d.querySelector('summary').focus({preventScroll:true});});
$('register-part').addEventListener('click',()=>transition(()=>{const next=registerComponent(state,'attendance.exceptions');queueMicrotask(focusStage);return next;},$('register-part')));
$('home').addEventListener('click',()=>transition(()=>home(state),$('home')));
$('discard').addEventListener('click',()=>transition(()=>discard(state),$('discard')));
$('reset').addEventListener('click',()=>{state=initial();render();window.scrollTo(0,0);});
render();
