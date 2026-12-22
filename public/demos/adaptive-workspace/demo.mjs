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
  $('hold').textContent=held?'新しい業務状態を受信しました。入力中の配置を保護し、完了・破棄後に反映します。':'編集中：画面の配置と入力値を保持します。';
}
function renderTop(){
  const group=$('roles');group.replaceChildren();
  for(const r of roles){const b=button(r.label,()=>selectRole(state,r.id),'role');b.dataset.role=r.id;b.setAttribute('aria-pressed',String(state.role===r.id));group.append(b);}
  const examples=$('examples');examples.replaceChildren();
  for(const ex of suggestions.filter(e=>e.roles.includes(state.role))){const b=button(ex.label,()=>{const next=instruct(state,ex.text);$('instruction').value=ex.text;queueMicrotask(focusStage);return next;},'suggestion');b.dataset.instruction=ex.text;examples.append(b);}
  $('event-text').textContent=state.role==='reviewer'?'デモAからの申請を模擬受信。承認が必要なら部品が自動で加わります。':'デモAの申請を追加します。承認担当へ切り替えると必須対応を確認できます。';
  if(state.role==='reviewer'&&state.registered.includes('attendance.exceptions')){const b=button('打刻漏れを確認',()=>{const next=instruct(state,'打刻漏れを確認');queueMicrotask(focusStage);return next;},'suggestion');b.dataset.instruction='打刻漏れを確認';examples.append(b);}
  const ctx=session(state);
  $('instruction').value=ctx.instruction;
}
function format(v){return v===undefined||v===null||v===''?'未入力':String(v);}
function table(c,data,columnDefs,actionable=false){
  const wrap=n('div',null,'table-wrap'),t=n('table');t.setAttribute('aria-label',c.label);
  const visible=columnDefs.filter(f=>!f.hidden),head=t.createTHead().insertRow();
  for(const col of visible){const th=n('th',col.label);th.scope='col';head.append(th);}
  const actions=actionable?(c.rowActions??[]):[];
  if(actions.length){const th=n('th','操作');th.scope='col';head.append(th);}
  const body=t.createTBody();
  if(!data.length){const tr=body.insertRow(),td=tr.insertCell();td.colSpan=visible.length+(actions.length?1:0);td.className='empty';td.textContent=c.kind==='query'?'照会すると結果がここに表示されます。':'該当する業務データはありません。';}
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
    if(f.options){el=n('select');const opt=n('option','選択してください');opt.value='';el.append(opt);for(const o of f.options){const opt=n('option',o);opt.value=o;el.append(opt);}}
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
  titles.append(n('h3',c.label));head.append(titles,n('span',componentType[c.kind],'kind'));card.append(head,n('p',item.reason,'reason'));
  if(c.kind==='table'){
    const data=rows(state,c.id);
    if(item.required)card.append(n('p',data.length+' 件の対応が必要です。','required-count'));
    card.append(table(c,data,c.columns,true));
    return card;
  }
  const values=fields(state,c.id),candidate=ctx.candidate?.target===c.id?ctx.candidate:null;
  if(candidate){
    const box=n('div',null,'candidate');box.append(n('strong','連携した入力候補'),n('p','「'+byId.get(candidate.source).label+'」から値を引き継ぎました。'));
    const list=n('dl');for(const f of c.fields.filter(f=>Object.hasOwn(candidate.values,f.key))){list.append(n('dt',f.label),n('dd',format(candidate.values[f.key])));}box.append(list);
    const b=button('候補を反映',()=>adoptCandidate(state,c.id),'primary');b.dataset.adopt=c.id;box.append(b);card.append(box);
  }
  if(c.contextQuery&&!candidate){const data=viewContext(state,c.id);if(data.length)card.append(table(c,data,c.contextColumns));}
  card.append(form(c,values));
  const operation=button(c.actionLabel,()=>c.kind==='query'?runQuery(state,c.id):reviewCommand(state,c.id),'primary');operation.dataset.execute=c.id;operation.disabled=!!candidate;card.append(operation);
  if(c.kind==='query'){
    const result=n('div',null,'query-result');result.append(table(c,rows(state,c.id),c.columns));card.append(result);
  }else if(ctx.review?.id===c.id){
    const panel=n('div',null,'review');panel.append(n('strong','実行内容の確認'),n('p','以下の内容で模擬処理を行います。'));
    const dl=n('dl');for(const f of c.fields.filter(f=>Object.hasOwn(ctx.review.input,f.key))){dl.append(n('dt',f.label),n('dd',format(ctx.review.input[f.key])));}panel.append(dl);
    const actions=n('div',null,'review-actions'),yes=button(c.confirmLabel,()=>{const next=confirmCommand(state,c.id);queueMicrotask(focusStage);return next;},'primary');
    yes.dataset.confirm=c.id;actions.append(yes,button('取消',()=>cancelReview(state)));panel.append(actions);card.append(panel);
  }
  return card;
}
function renderWorkspace(){
  const ctx=session(state),active=workspace(state);
  $('stage-title').textContent=ctx.focus?byId.get(ctx.focus)?.label??'業務ダッシュボード':ctx.instruction?'「'+ctx.instruction+'」の作業面':'業務ダッシュボード';
  $('notice').textContent=ctx.notice||'指示するか、模擬イベントを受信して画面の変化を体験できます。';
  updateHold();
  $('stage-count').textContent=availableFor(state).length+'部品 → '+active.length+'表示';
  const cards=$('cards');cards.replaceChildren();for(const item of active)cards.append(renderCard(item));
  const bottom=$('bottom');bottom.replaceChildren();
  if(ctx.focus)bottom.append(button('← 作業面に戻る',()=>home(state)));
  const total=active.filter(x=>x.required).length;
  if(total)bottom.append(n('small','必須対応は指示や画面遷移で消えません。'));
}
function renderInspector(){
  const info=explain(state),counts=$('counts');counts.replaceChildren();
  const source=n('span',null,'count-item');source.append(n('strong',String(info.available.length)),n('small','利用可能な部品'));
  const active=n('span',null,'count-item');active.append(n('strong',String(info.active.length)),n('small','構成中の部品'));
  counts.append(source,n('span','→','arrow'),active);
  const map=$('part-map');map.replaceChildren();
  for(const id of info.available){const chip=n('span',byId.get(id).label,'part-chip'+(info.active.some(x=>x.id===id)?' selected':''));map.append(chip);}
  const current=$('active-parts');current.replaceChildren();for(const item of info.active){const c=byId.get(item.id),row=n('div',null,'active-part'+(item.required?' obligated':''));row.append(n('strong',c.label),n('small',item.reason));current.append(row);}
  const reg=$('register-part');const added=state.registered.includes('attendance.exceptions');reg.disabled=added||state.role!=='reviewer';reg.textContent=added?'登録済み：勤怠例外一覧':state.role!=='reviewer'?'承認担当で登録を試す':'＋ 勤怠例外一覧を登録';
  const parts=$('parts');parts.replaceChildren();
  for(const c of availableFor(state)){
    const card=n('div',null,'part'),h=n('div',null,'part-head');h.append(n('strong',c.label),n('span',componentType[c.kind],'kind'));card.append(h,n('code',c.id));
    const io=[...(c.fields??[]).map(f=>'入力 '+f.semantic),...(c.columns??[]).filter(f=>!f.hidden).map(f=>'出力 '+f.semantic)];
    if(io.length)card.append(n('small',io.join(' · ')));
    for(const a of c.rowActions??[])card.append(n('small','接続先 → '+byId.get(a.target).label));
    if(c.required)card.append(n('small','状態条件：対応対象が存在すると必須表示'));
    const b=button('部品を開く',()=>{const next=openComponent(state,c.id);queueMicrotask(focusStage);return next;},'tiny');b.dataset.open=c.id;card.append(b);parts.append(card);
  }
  const trace=$('trace');trace.replaceChildren();for(const t of session(state).trace.slice().reverse()){trace.append(n('li',t.source+' → '+t.components.map(id=>byId.get(id).label).join(' / ')));}
  if(!trace.children.length)trace.append(n('li','初期状態から登録済み部品を構成。'));
  $('json').textContent=JSON.stringify(info,null,2);
}
function render(){renderTop();renderWorkspace();renderInspector();}
function runInstruction(){transition(()=>{const next=instruct(state,$('instruction').value);queueMicrotask(focusStage);return next;},$('compose'));}
$('compose').addEventListener('click',runInstruction);
$('instruction').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runInstruction();}});
$('event').addEventListener('click',()=>{try{state=injectEvent(state,'leave.received');if(session(state).held){$('notice').textContent=session(state).notice;updateHold();renderInspector();}else{render();focusStage();}}catch(e){$('notice').textContent=e.message;}});
$('inspect').addEventListener('click',()=>{const d=$('registry-details');d.open=true;d.scrollIntoView({block:'start'});d.querySelector('summary').focus({preventScroll:true});});
$('register-part').addEventListener('click',()=>transition(()=>{const next=registerComponent(state,'attendance.exceptions');queueMicrotask(focusStage);return next;},$('register-part')));
$('home').addEventListener('click',()=>transition(()=>home(state),$('home')));
$('discard').addEventListener('click',()=>transition(()=>discard(state),$('discard')));
$('reset').addEventListener('click',()=>{state=initial();render();window.scrollTo(0,0);});
render();
