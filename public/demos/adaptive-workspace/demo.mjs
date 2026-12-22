import {catalog,allowedWires,allowedPurposes,defaultLayout,propose,validateLayout,move,setConnection,query,makeCandidate,adoptCandidate,reviewLeave,confirmLeave} from './model.mjs?v=aw2';

const $=id=>document.getElementById(id);
const node=(tag,content,cls)=>{
  const n=document.createElement(tag);
  if(content!==undefined&&content!==null)n.textContent=content;
  if(cls)n.className=cls;
  return n;
};
const btn=(text,handler,cls,disabled=false)=>{
  const b=node('button',text,cls);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>safe(handler,b));return b;
};
const feature=id=>catalog(state.role).find(f=>f.id===id);
const roleName=role=>role==='employee'?'一般従業員':'レビュー担当者';
const slotName=slot=>slot==='main'?'通常の候補':'低頻度';
let state;
function fresh(role='reviewer') {
  const draft=defaultLayout(role);
  return {
    role,selected:allowedPurposes(role).at(-1).id,draft,proposal:null,saved:null,revision:0,adopted:false,
    step:1,tab:'design',settingsOpen:false,
    runtime:freshRuntime()
  };
}
function freshRuntime(){return {values:{'attendance.list':{month:'2026-11'},'inventory.lookup':{sku:''},'leave.request':{startDate:'',endDate:''}},results:{},candidate:null,review:null,requests:[],openedLow:null,notices:{}};}
function status(message){$('status').textContent=message;}
function safe(fn,source=document.activeElement){
  document.querySelectorAll('.inline-error').forEach(el=>el.remove());
  try{fn();}catch(error){
    const message=error.message||'処理できませんでした';status(message);
    const card=source?.closest('.feature');
    if(card){const alert=node('p',message,'inline-error');alert.setAttribute('role','alert');card.append(alert);alert.scrollIntoView({block:'nearest'});}
  }
}
function focusHeading(id){
  $(id).focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
function focusStage(){focusHeading('stage-title');}
function focusControl(el){if(el){el.scrollIntoView({block:'nearest'});el.focus({preventScroll:true});}}
function openTab(tab,focus=false){
  if(tab==='run'&&!state.saved)return;
  state.step=tab==='run'?3:2;state.tab=tab;render();
  status(tab==='run'?'保存した画面で業務を試せます。':state.proposal?'画面案を確認して採用してください。':canSave()?'構成を確認して保存してください。':'保存済みの画面構成です。');
  if(tab==='json'){const panel=$('stage-content');panel.setAttribute('tabindex','-1');panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});}
  else if(focus)focusStage();
}
function goToGoals(){
  state.step=1;state.proposal=null;state.tab='design';render();focusHeading('goal-title');
}
function reset(role='reviewer',focus=false){
  state=fresh(role);$('role').value=role;render();
  status('業務目的を選んで画面を作成してください。');
  if(focus)focusHeading('goal-title');
}
function wireDetails(w){
  const a=feature(w.source),b=feature(w.target);
  return {from:a.label+'・'+a.columns.find(c=>c.key===w.column).label,to:b.label+'・'+b.fields.find(f=>f.key===w.field).label,types:w.outputType+'〈'+w.outputMeaning+'〉 → '+w.inputType+'〈'+w.inputMeaning+'〉'};
}
function markDraft(next,msg){
  state.draft=validateLayout(state.role,next);state.adopted=true;state.proposal=null;state.step=2;state.tab='design';render();status(msg);
}
function generateProposal(){
  state.proposal=propose(state.role,state.draft,state.selected);
  state.step=2;state.tab='design';state.settingsOpen=false;render();
  status('登録済みの機能から画面案を作成しました。プレビューを確認して採用してください。');focusStage();
}
function applyProposal(){
  if(!state.proposal)return;
  markDraft(state.proposal,'画面案を採用しました。「保存して業務を体験」で操作できるようになります。');
  focusStage();
}
function save(){
  if(!canSave())return;
  state.saved=validateLayout(state.role,state.draft);
  state.revision++;
  state.runtime=freshRuntime();
  state.step=3;state.tab='run';state.settingsOpen=false;render();
  status('保存版 '+state.revision+' を反映しました。案内に沿って架空の業務を試せます。');focusStage();
}
const goalInfo={
  'attendance-to-leave':{note:'日付を手入力せずに申請へ',icon:'calendar'},
  'orders-to-inventory':{note:'商品コードを引き継いで照会',icon:'inventory'}
};
function renderGoals(){
  $('catalog-count').textContent=catalog(state.role).length+' 機能';
  const group=$('goals');group.replaceChildren();
  for(const p of allowedPurposes(state.role)){
    const info=goalInfo[p.id];
    const b=btn('',()=>{
      state.selected=p.id;state.proposal=null;state.step=1;state.tab='design';render();
      group.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    },'goal');
    b.dataset.goal=p.id;b.setAttribute('aria-pressed',String(state.selected===p.id));
    const head=node('span',null,'goal-head');
    const symbol=node('span',info.icon==='calendar'?'勤':'在','goal-symbol');symbol.setAttribute('aria-hidden','true');
    const selected=node('span',state.selected===p.id?'選択中':'選択する','goal-check');selected.setAttribute('aria-hidden','true');
    head.append(symbol,selected);
    const flow=node('span',null,'goal-flow');
    p.ids.forEach((id,i)=>{if(i)flow.append(node('span','→','flow-arrow'));flow.append(node('span',feature(id).label));});
    b.append(head,node('strong',p.label,'goal-name'),node('span',info.note,'goal-note'),flow);
    group.append(b);
  }
  const proposal=$('proposal-info');proposal.hidden=!state.proposal;proposal.replaceChildren();
  if(state.proposal){
    proposal.className='proposal-box';
    const p=allowedPurposes(state.role).find(p=>p.id===state.selected);
    const w=allowedWires(state.role).find(w=>w.id===p.wire);
    const d=wireDetails(w),flow=node('div',null,'proposal-flow');
    flow.append(node('span',d.from),node('span','→','flow-arrow'),node('span',d.to));
    proposal.append(node('strong','この画面でできること'),node('p',p.description),flow);
    if(state.proposal.slots.lowFrequency.length)proposal.append(node('small','今使わない機能は「必要なときに開く機能」へ移動します。'));
  }
}
function renderConfiguration(){
  $('configuration').hidden=!state.settingsOpen;
  $('settings-toggle').setAttribute('aria-expanded',String(state.settingsOpen));
  $('settings-toggle').textContent=state.settingsOpen?'詳細設定を閉じる':'詳細設定：機能の配置・接続・JSON';
  const slots=$('slots');slots.replaceChildren();
  for(const slot of ['main','lowFrequency']){
    const lane=node('div',null,'lane');lane.append(node('h4',slotName(slot)));
    const ids=state.draft.slots[slot];
    if(!ids.length)lane.append(node('p','なし','muted'));
    ids.forEach((id,index)=>{
      const card=node('div',null,'slot-card'),f=feature(id),title=node('div',null,'slot-title');
      title.append(node('strong',f.label),node('small',f.kind==='query'?'一覧':'フォーム'));
      const controls=node('div',null,'slot-actions');
      const other=slot==='main'?'lowFrequency':'main';
      const actions=[
        ['上へ',slot,-1,index===0],['下へ',slot,1,index===ids.length-1],[slotName(other)+'へ',other,0,false]
      ];
      for(const [label,destination,offset,disabled] of actions){
        const b=btn(label,()=>markDraft(move(state.role,state.draft,id,destination,offset),'配置を変更しました。保存版にはまだ反映していません。'),'',disabled||!!state.proposal);
        b.setAttribute('aria-label',f.label+'を'+label);controls.append(b);
      }
      card.append(title,controls);lane.append(card);
    });
    slots.append(lane);
  }
  const wiresPanel=$('wires');wiresPanel.replaceChildren();
  for(const w of allowedWires(state.role)){
    const d=wireDetails(w),label=node('label',null,'wire'),input=node('input');
    input.type='checkbox';input.checked=state.draft.connections.includes(w.id);input.disabled=!!state.proposal;input.dataset.wire=w.id;
    input.addEventListener('change',()=>safe(()=>markDraft(setConnection(state.role,state.draft,w.id,input.checked),'接続を変更しました。保存版にはまだ反映していません。')));
    const desc=node('span');desc.append(node('strong',d.from+' → '+d.to),node('small',d.types));
    label.append(input,desc);wiresPanel.append(label);
  }
}
function canSave(){return state.adopted&&!state.proposal&&(!state.saved||JSON.stringify(state.saved)!==JSON.stringify(state.draft));}
function currentLayout(){return state.tab==='run'?state.saved:state.proposal??state.draft;}
function purposeFor(layout){
  return layout&&allowedPurposes(state.role).find(p=>p.ids.every(id=>layout.slots.main.includes(id))&&layout.slots.main.length===p.ids.length);
}
function renderHeader(){
  $('choose').hidden=state.step!==1;
  $('workspace').hidden=state.step===1;
  for(const [i,id] of ['goal-step','design-step','run-step'].entries()){
    const b=$(id),n=i+1;
    b.classList.toggle('current',state.step===n);b.classList.toggle('complete',state.step>n);
    if(state.step===n)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
    b.disabled=n===2&&!(state.proposal||state.adopted||state.saved)||n===3&&!state.saved;
  }
  const live=state.step===3;
  $('stage-title').textContent=live?'業務を体験する':'画面案を確認する';
  $('stage-description').textContent=live?'案内に沿って、画面間のデータ連携を試しましょう。':'必要な機能を組み合わせたプレビューです。';
  $('design-tab').setAttribute('aria-pressed',String(state.tab==='design'));
  $('json-tab').setAttribute('aria-pressed',String(state.tab==='json'));
  $('action-bar').hidden=live;
  $('apply').hidden=!state.proposal;
  $('discard').hidden=!state.proposal;
  $('save').hidden=!!state.proposal||!canSave();
  $('save').disabled=!canSave();
  $('resume').hidden=!!state.proposal||canSave()||!state.saved;
  $('details-panel').hidden=live||!!state.proposal;
  $('runtime-footer').hidden=!live;
  const lower=$('preview-next');lower.hidden=live||state.tab==='json';
  lower.textContent=state.proposal?'この画面案を採用':canSave()?'保存して業務を体験 →':'業務体験に戻る →';
  lower.disabled=!state.proposal&&!canSave()&&!state.saved;
  const mark=$('state-label');
  const unchanged=state.saved&&JSON.stringify(state.saved)===JSON.stringify(state.draft);
  mark.textContent=live?'保存版 '+state.revision+' · 模擬操作':state.proposal?'提案中・未採用':unchanged?'保存版 '+state.revision:state.adopted?'下書き・未保存':'初期構成';
  mark.classList.toggle('saved',live||unchanged&&!state.proposal);
}
function guidance(){
  const p=purposeFor(state.saved);
  if(state.step!==3||!p)return null;
  const wire=allowedWires(state.role).find(w=>w.id===p.wire);
  const [source,target]=p.ids, sourceName=feature(source).label,targetName=feature(target).label;
  const linked=state.saved.connections.includes(p.wire),c=state.runtime.candidate,vals=values(target),isStock=target==='inventory.lookup';
  if(c?.target===target)return {title:targetName+'へデータを渡す',description:'「候補を反映」を押すと、入力欄に '+c.value+' が入ります。',id:target};
  if(isStock&&Object.hasOwn(state.runtime.results,target)){
    const rows=state.runtime.results[target];
    return {title:'在庫を確認できました',description:rows.length?rows[0].sku+' の引当可能数は '+rows[0].available+' です。別の商品も試せます。':'対象の商品は見つかりませんでした。',done:true};
  }
  if(!isStock&&state.runtime.requests.length&&!state.runtime.review&&state.runtime.requests.at(-1).startDate===vals.startDate&&state.runtime.requests.at(-1).endDate===vals.endDate){
    const r=state.runtime.requests.at(-1);
    return {title:'模擬申請が完了しました',description:r.startDate+' 〜 '+r.endDate+' の申請を記録しました。実際の申請は行われません。',done:true};
  }
  if(!isStock&&state.runtime.review)return {title:'日付を確認して申請を確定',description:'内容が正しければ「模擬申請を確定」を押してください。',id:target};

  if(linked&&!Object.hasOwn(state.runtime.results,source))return {title:sourceName+'を表示する',description:sourceName+'の「一覧を表示」を押してください。',id:source};
  if(linked&&!vals[wire.field])return {title:'一覧からデータを選ぶ',description:'任意の行の「'+(isStock?'商品を渡す':'日付を渡す')+'」を押してください。',id:source};
  if(!linked&&!vals[wire.field])return {title:targetName+'の入力欄を設定する',description:'接続が無効です。'+(isStock?'商品コードを選択してください。':'開始日・終了日を入力してください。'),id:target};
  if(isStock)return {title:'商品の在庫を確認する',description:'商品コード '+vals.sku+' を使って「在庫を照会」を押してください。',id:target};
  return {title:'休暇の日付を設定する',description:'開始日・終了日を設定して「申請内容を確認」を押してください。',id:target};
}
function renderCoach(){
  const box=$('coach'),g=guidance();box.replaceChildren();box.hidden=state.step!==3;
  box.classList.toggle('coach-done',!!g?.done);
  if(state.step!==3)return;
  box.append(node('span',g?.done?'体験完了':'次の操作','coach-label'),node('strong',g?.title??'自由に操作を試す'),node('p',g?.description??'必要な機能を開き、一覧表示・入力候補の反映などを試してください。'));
}
function syncGuide(){
  renderCoach();const g=guidance();
  for(const card of document.querySelectorAll('.feature[data-feature]')){
    const active=g?.id===card.dataset.feature;card.classList.toggle('next-feature',active);
    const old=card.querySelector('.guide-hint');
    if(active){if(old)old.textContent=g.description;else card.querySelector('.feature-head').after(node('p',g.description,'guide-hint'));}
    else old?.remove();
  }
}
function values(id){return state.runtime.values[id]??(state.runtime.values[id]={});}
function sampleRows(f){
  const input=f.id==='attendance.list'?{month:'2026-11'}:f.id==='inventory.lookup'?{sku:'DEMO-LAMP'}:{};
  return query(state.role,f.id,input);
}
function queryFeature(f){
  const result=query(state.role,f.id,values(f.id));
  state.runtime.results[f.id]=result;
  state.runtime.notices[f.id]=result.length?result.length+' 件の架空データを表示しました。':'該当する架空データはありません。';
  renderStage();status(f.label+'：'+state.runtime.notices[f.id]);
  focusControl(document.querySelector('[data-source='+JSON.stringify(f.id)+']')??document.querySelector('[data-execute='+JSON.stringify(f.id)+']'));
}
function offerCandidate(f,row){
  const result=makeCandidate(state.role,state.saved,f.id,row);
  if(!result)return;
  state.runtime.candidate=result;
  if(state.saved.slots.lowFrequency.includes(result.target))state.runtime.openedLow=result.target;
  renderStage();status('入力候補を作成しました。連携先で採用してください。');
  const candidate=document.querySelector('.candidate-box');
  if(candidate){candidate.scrollIntoView({block:'center'});candidate.querySelector('button')?.focus({preventScroll:true});}
}
function adopt(){
  const c=adoptCandidate(state.role,state.saved,state.runtime.candidate);
  values(c.target)[c.field]=c.value;
  delete state.runtime.results[c.target];delete state.runtime.notices[c.target];
  if(c.target==='leave.request')state.runtime.review=null;
  state.runtime.candidate=null;renderStage();
  status('候補を入力欄に反映しました。照会・申請はまだ行っていません。');
  focusControl(c.target==='leave.request'?$('field-leave.request-endDate'):document.querySelector('[data-execute='+JSON.stringify(c.target)+']'));
}
function review(){
  state.runtime.review=reviewLeave(state.role,values('leave.request'));renderStage();status('申請の前に日付を確認してください。');focusControl($('confirm-leave'));
}
function confirm(){
  state.runtime.requests=confirmLeave(state.role,state.runtime.review,values('leave.request'),state.runtime.requests);
  state.runtime.review=null;renderStage();status('架空の休暇申請を記録しました。実際の申請は行っていません。');
}
function formFields(f,live){
  const wrap=node('div',null,'fields');
  for(const field of f.fields){
    const label=node('label',field.label,'field');
    const examples={month:'2026-11',date:'年 / 月 / 日',text:'DEMO-LAMP'};
    if(!live){label.append(node('span',examples[field.type]??'入力','mock-input'));}
    else{
      let input;
      if(field.options){
        input=node('select');const empty=node('option','商品コードを選択');empty.value='';input.append(empty);
        for(const sku of field.options){const o=node('option',sku);o.value=sku;input.append(o);}
      }else{input=node('input');input.type=field.type==='date'?'date':field.type==='month'?'month':'text';}
      input.id='field-'+f.id+'-'+field.key;
      input.value=values(f.id)[field.key]??'';
      input.addEventListener('input',()=>{
        values(f.id)[field.key]=input.value;
        if(f.kind==='query'&&Object.hasOwn(state.runtime.results,f.id)){
          delete state.runtime.results[f.id];delete state.runtime.notices[f.id];
          const card=input.closest('.feature');
          card.querySelector('.table-wrap')?.replaceWith(rowTable(f,[],true,state.saved));
          card.querySelector('.feature-status')?.remove();
        }
        if(f.id==='leave.request'&&state.runtime.review){state.runtime.review=null;document.querySelector('.review-box')?.remove();status('日付を変更したため、もう一度申請内容を確認してください。');}
        syncGuide();
      });
      label.htmlFor=input.id;label.append(input);
    }
    wrap.append(label);
  }
  return wrap;
}
function rowTable(f,rows,live,layout){
  const wrap=node('div',null,'table-wrap'),table=node('table',null,'feature-table');
  table.setAttribute('aria-label',f.label);
  const header=table.createTHead().insertRow();
  const wire=allowedWires(state.role).find(w=>layout.connections.includes(w.id)&&w.source===f.id);
  for(const c of f.columns){const th=node('th',c.label);th.scope='col';header.append(th);}
  if(wire){const th=node('th','連携');th.scope='col';header.append(th);}
  const body=table.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    for(const c of f.columns)tr.insertCell().textContent=String(row[c.key]);
    if(wire){const cell=tr.insertCell();
      if(live){const b=btn(f.id==='orders.list'?'商品を渡す':'日付を渡す',()=>offerCandidate(f,row),'row-action');b.dataset.source=f.id;b.dataset.value=String(row[wire.column]);cell.append(b);}
      else cell.append(node('span',f.id==='orders.list'?'商品を渡す':'日付を渡す','muted'));
    }
  }
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=f.columns.length+(wire?1:0);cell.className='muted';cell.textContent=live?'一覧を表示してください。':'表示例なし';}
  wrap.append(table);return wrap;
}
function featureCard(f,live,layout){
  const card=node('article',null,'feature'+(f.kind==='command'?' kind-command':''));
  card.dataset.feature=f.id;
  const guide=live?guidance():null;
  if(guide?.id===f.id)card.classList.add('next-feature');
  const head=node('div',null,'feature-head');head.append(node('h3',f.label),node('span',f.kind==='query'?'一覧':'フォーム','feature-kind'));card.append(head);
  if(guide?.id===f.id)card.append(node('p',guide.description,'guide-hint'));
  if(f.fields.length)card.append(formFields(f,live));
  if(live){
    const c=state.runtime.candidate;
    if(c?.target===f.id){
      const box=node('div',null,'candidate-box');
      box.append(node('strong','入力候補：'+c.value),node('span','利用者が採用すると入力欄に反映します。'),btn('候補を反映',adopt,'action'),btn('取消',()=>{state.runtime.candidate=null;renderStage();},''));
      card.append(box);
    }
    const action=btn(f.id==='inventory.lookup'?'在庫を照会':f.kind==='query'?'一覧を表示':'申請内容を確認',f.kind==='query'?()=>queryFeature(f):review,'action');
    action.dataset.execute=f.id;card.append(action);
  }else card.append(node('span',f.id==='inventory.lookup'?'在庫を照会':f.kind==='query'?'一覧を表示':'申請内容を確認','mock-action'));
  if(f.kind==='query'){
    const rows=live?(state.runtime.results[f.id]??[]):sampleRows(f);
    card.append(rowTable(f,rows,live,layout));
    if(live&&state.runtime.notices[f.id])card.append(node('p',state.runtime.notices[f.id],'feature-status'));
  }else if(live){
    const r=state.runtime.review;
    if(r){
      const box=node('div',null,'review-box'),controls=node('div',null,'controls');
      const approve=btn('模擬申請を確定',confirm,'primary');approve.id='confirm-leave';
      controls.append(approve,btn('取消',()=>{state.runtime.review=null;renderStage();status('申請は取り消されました。');}));
      box.append(node('strong','申請内容の確認'),node('p',r.startDate+' 〜 '+r.endDate),controls);card.append(box);
    }
    if(state.runtime.requests.length){
      const group=node('div',null,'result-box');group.append(node('strong','シミュレーション結果'));
      for(const item of state.runtime.requests)group.append(node('p',item.id+' · '+item.startDate+' 〜 '+item.endDate+' · '+item.status));
      card.append(group);
    }
  }else card.append(node('p','確認操作の後にのみ申請します。','feature-status'));
  return card;
}
function renderConnections(layout){
  const group=node('section',null,'connections-summary');group.append(node('h4','機能間の連携（登録済み）'));
  const list=node('div',null,'wire-grid');
  const connections=allowedWires(state.role).filter(w=>layout.connections.includes(w.id));
  for(const w of connections){
    const d=wireDetails(w),line=node('div',null,'live-wire');
    line.append(node('strong',d.from),node('span','→','arrow'),node('strong',d.to));list.append(line);
  }
  if(!connections.length)list.append(node('p','有効な接続はありません。','empty'));
  group.append(list);return group;
}
function renderStage(){
  const stage=$('stage-content');stage.replaceChildren();renderCoach();
  if(state.step===1)return;
  if(state.tab==='json'){
    const layout=state.proposal??state.draft;
    stage.append(btn('← 画面のプレビューに戻る',()=>openTab('design',true),'secondary'),node('p',state.proposal?'提案中の構成定義（未採用）':'下書きの構成定義。登録済み機能ID・接続IDのみを保持します。','json-caption'),node('pre',JSON.stringify(layout,null,2),'json-box'));
    return;
  }
  const live=state.tab==='run',layout=live?state.saved:state.proposal??state.draft;
  if(!layout)return;
  const shell=node('div',null,'app-shell'),bar=node('div',null,'app-bar');
  bar.append(node('span','Adaptive Workspace / '+roleName(state.role)),node('span',live?'操作できる模擬画面':'表示例 · 読み取り専用'));
  const inner=node('div',null,'app-inner');
  const purpose=purposeFor(layout);
  inner.append(node('h3',purpose?.label??'業務ワークスペース','app-title'),node('p',live?'架空データで実際の操作を試せます。':'完成時の画面イメージ。採用・保存後に操作できます。','app-caption'));
  const cards=node('div',null,'card-grid');
  for(const id of layout.slots.main)cards.append(featureCard(feature(id),live,layout));
  if(!layout.slots.main.length)cards.append(node('p','通常の候補はありません。','empty'));
  inner.append(cards,renderConnections(layout));
  if(layout.slots.lowFrequency.length){
    const low=node('section',null,'low-group');low.append(node('h4','必要なときに開く機能'));
    const items=node('div');
    for(const id of layout.slots.lowFrequency){
      const f=feature(id);
      if(live){const b=btn(f.label,()=>{state.runtime.openedLow=state.runtime.openedLow===id?null:id;renderStage();},'low-item');b.setAttribute('aria-pressed',String(state.runtime.openedLow===id));items.append(b);}
      else items.append(node('span',f.label,'low-item'));
    }
    low.append(items);
    if(live&&layout.slots.lowFrequency.includes(state.runtime.openedLow)){
      const opened=featureCard(feature(state.runtime.openedLow),true,layout);opened.classList.add('opened-feature');low.append(opened);
    }
    inner.append(low);
  }
  inner.append(node('p',live?'この操作はデモのメモリー内だけで完結します。':'実AIの生成結果ではなく、利用可能な機能・接続から組み立てたルールベースの構成です。','footnote'));
  shell.append(bar,inner);stage.append(shell);
}
function render(){renderGoals();renderConfiguration();renderHeader();renderStage();}
$('role').addEventListener('change',()=>safe(()=>reset($('role').value)));
$('reset').addEventListener('click',()=>reset('reviewer',true));
$('goal-step').addEventListener('click',()=>{if(state.step!==1)goToGoals();});
$('back-to-goals').addEventListener('click',goToGoals);
$('another-goal').addEventListener('click',goToGoals);
$('design-step').addEventListener('click',()=>openTab('design',true));
$('run-step').addEventListener('click',()=>openTab('run',true));
$('resume').addEventListener('click',()=>openTab('run',true));
$('edit-layout').addEventListener('click',()=>openTab('design',true));
$('settings-toggle').addEventListener('click',()=>{state.settingsOpen=!state.settingsOpen;if(!state.settingsOpen&&state.tab==='json'){state.tab='design';renderHeader();renderStage();}renderConfiguration();});
$('generate').addEventListener('click',()=>safe(generateProposal));
$('apply').addEventListener('click',()=>safe(applyProposal));
$('discard').addEventListener('click',()=>{goToGoals();status('提案を破棄しました。下書きは変更していません。');});
$('save').addEventListener('click',()=>safe(save));
$('preview-next').addEventListener('click',()=>safe(()=>{if(state.proposal)applyProposal();else if(canSave())save();else if(state.saved)openTab('run',true);}));
for(const tab of ['design','json'])$(tab+'-tab').addEventListener('click',()=>openTab(tab,tab==='json'));
reset();
