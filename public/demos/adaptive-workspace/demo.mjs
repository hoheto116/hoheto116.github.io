import {catalog,allowedWires,allowedPurposes,defaultLayout,propose,validateLayout,move,setConnection,query,makeCandidate,adoptCandidate,reviewLeave,confirmLeave} from './model.mjs?v=aw1';

const $=id=>document.getElementById(id);
const node=(tag,content,cls)=>{
  const n=document.createElement(tag);
  if(content!==undefined&&content!==null)n.textContent=content;
  if(cls)n.className=cls;
  return n;
};
const btn=(text,handler,cls,disabled=false)=>{
  const b=node('button',text,cls);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>safe(handler));return b;
};
const feature=id=>catalog(state.role).find(f=>f.id===id);
const roleName=role=>role==='employee'?'一般従業員':'レビュー担当者';
const slotName=slot=>slot==='main'?'通常の候補':'低頻度';
const media=window.matchMedia('(max-width:960px)');
let state;
function fresh(role='reviewer') {
  const draft=defaultLayout(role);
  return {
    role,selected:allowedPurposes(role).at(-1).id,draft,proposal:null,saved:null,revision:0,adopted:false,
    tab:'design',settingsOpen:!media.matches,
    runtime:{values:{'attendance.list':{month:'2026-11'},'inventory.lookup':{sku:''},'leave.request':{startDate:'',endDate:''}},results:{},candidate:null,review:null,requests:[],openedLow:null,notices:{}}
  };
}
function status(message){$('status').textContent=message;}
function safe(fn){try{fn();}catch(error){status(error.message||'処理できませんでした');}}
function focusStage(){if(media.matches){$('stage-content').setAttribute('tabindex','-1');$('stage-content').focus({preventScroll:true});document.querySelector('.stage').scrollIntoView({block:'start'});}}
function openTab(tab,focus=false){if(tab==='run'&&!state.saved)return;state.tab=tab;renderStage();renderHeader();if(focus)focusStage();}
function reset(role='reviewer'){
  state=fresh(role);$('role').value=role;render();status('業務目的を選び、画面案を作ってみてください。');
}
function wireDetails(w){
  const a=feature(w.source),b=feature(w.target);
  return {from:a.label+'・'+a.columns.find(c=>c.key===w.column).label,to:b.label+'・'+b.fields.find(f=>f.key===w.field).label,types:w.outputType+'〈'+w.outputMeaning+'〉 → '+w.inputType+'〈'+w.inputMeaning+'〉'};
}
function markDraft(next,msg){
  state.draft=validateLayout(state.role,next);state.adopted=true;state.proposal=null;state.tab='design';render();status(msg);
}
function generateProposal(){
  state.proposal=propose(state.role,state.draft,state.selected);
  state.tab='design';render();
  status('画面案を提案しました。まだ下書き・保存版には反映していません。');
}
function applyProposal(){
  if(!state.proposal)return;
  markDraft(state.proposal,'画面案を下書きに反映しました。まだ保存していません。');
  focusStage();
}
function save(){
  if(!canSave())return;
  state.saved=validateLayout(state.role,state.draft);
  state.revision++;
  state.runtime.candidate=null;state.runtime.review=null;state.runtime.openedLow=null;
  state.tab='run';render();
  status('保存版 '+state.revision+' を反映しました。架空の業務操作を試せます。');focusStage();
}
function renderGoals(){
  $('catalog-count').textContent=catalog(state.role).length+' 機能';
  const group=$('goals');group.replaceChildren();
  for(const p of allowedPurposes(state.role)){
    const b=btn(p.label,()=>{
      state.selected=p.id;state.proposal=null;state.tab='design';render();
      status('業務目的を選択しました。画面案を作るボタンで提案を確認できます。');
    },'goal');
    b.dataset.goal=p.id;b.setAttribute('aria-pressed',String(state.selected===p.id));
    b.append(node('small',p.description));group.append(b);
  }
  const proposal=$('proposal-info');proposal.hidden=!state.proposal;proposal.replaceChildren();
  if(state.proposal){
    proposal.className='proposal-box';
    const p=allowedPurposes(state.role).find(p=>p.id===state.selected);
    const w=allowedWires(state.role).find(w=>w.id===p.wire);
    const d=wireDetails(w);
    const apply=btn('下書きに反映して確認',applyProposal,'primary wide');apply.id='apply';
    proposal.append(node('h3','提案された画面'),node('p',p.description),node('p',p.ids.map(id=>feature(id).label).join(' → '),'flowline'),
      node('p',d.from+' → '+d.to),node('p','その他の機能は低頻度へ。既存の接続は維持します。'),apply,
      btn('提案を破棄',()=>{state.proposal=null;render();status('提案を破棄しました。下書きは変更されていません。');},'wide'));
  }
}
function renderConfiguration(){
  $('configuration').hidden=!state.settingsOpen;
  $('settings-toggle').setAttribute('aria-expanded',String(state.settingsOpen));
  $('settings-toggle').textContent=state.settingsOpen?'機能の配置・接続を閉じる':'機能の配置・接続を調整';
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
function renderHeader(){
  for(const tab of ['design','run','json'])$(tab+'-tab').setAttribute('aria-pressed',String(state.tab===tab));
  $('run-tab').disabled=!state.saved;
  $('save').disabled=!canSave();
  const mark=$('state-label');
  const unchanged=state.saved&&JSON.stringify(state.saved)===JSON.stringify(state.draft);
  let label=state.proposal?'提案中・未採用':unchanged?'保存版 '+state.revision:state.adopted?'下書き・未保存':'初期構成';
  if(state.tab==='run')label='保存版 '+state.revision+' · 模擬操作';
  mark.textContent=label;mark.classList.toggle('saved',state.tab==='run'||unchanged&&!state.proposal);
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
}
function offerCandidate(f,row){
  const result=makeCandidate(state.role,state.saved,f.id,row);
  if(!result)return;
  state.runtime.candidate=result;
  if(state.saved.slots.lowFrequency.includes(result.target))state.runtime.openedLow=result.target;
  renderStage();status('入力候補を作成しました。連携先で採用してください。');
  const candidate=document.querySelector('.candidate-box');
  if(media.matches&&candidate)candidate.scrollIntoView({block:'center'});
}
function adopt(){
  const c=adoptCandidate(state.role,state.saved,state.runtime.candidate);
  values(c.target)[c.field]=c.value;
  delete state.runtime.results[c.target];delete state.runtime.notices[c.target];
  if(c.target==='leave.request')state.runtime.review=null;
  state.runtime.candidate=null;renderStage();
  status('候補を入力欄に反映しました。照会・申請はまだ行っていません。');
}
function review(){
  state.runtime.review=reviewLeave(state.role,values('leave.request'));renderStage();status('申請の前に日付を確認してください。');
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
      if(live){const b=btn('候補にする',()=>offerCandidate(f,row),'row-action');b.dataset.source=f.id;b.dataset.value=String(row[wire.column]);cell.append(b);}
      else cell.append(node('span','候補にする','muted'));
    }
  }
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=f.columns.length+(wire?1:0);cell.className='muted';cell.textContent=live?'一覧を表示してください。':'表示例なし';}
  wrap.append(table);return wrap;
}
function featureCard(f,live,layout){
  const card=node('article',null,'feature'+(f.kind==='command'?' kind-command':''));
  card.dataset.feature=f.id;
  const head=node('div',null,'feature-head');head.append(node('h3',f.label),node('span',f.kind==='query'?'一覧':'フォーム','feature-kind'));card.append(head);
  if(f.fields.length)card.append(formFields(f,live));
  if(live){
    const c=state.runtime.candidate;
    if(c?.target===f.id){
      const box=node('div',null,'candidate-box');
      box.append(node('strong','入力候補：'+c.value),node('span','利用者が採用すると入力欄に反映します。'),btn('候補を反映',adopt,'action'),btn('取消',()=>{state.runtime.candidate=null;renderStage();},''));
      card.append(box);
    }
    const action=btn(f.kind==='query'?'一覧を表示':'内容を確認',f.kind==='query'?()=>queryFeature(f):review,'action');
    action.dataset.execute=f.id;card.append(action);
  }else card.append(node('span',f.kind==='query'?'一覧を表示':'内容を確認して申請','mock-action'));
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
  const stage=$('stage-content');stage.replaceChildren();
  if(state.tab==='json'){
    const layout=state.proposal??state.draft;
    stage.append(node('p',state.proposal?'提案中の構成定義（未採用）':'下書きの構成定義。登録済み機能ID・接続IDのみを保持します。','json-caption'),node('pre',JSON.stringify(layout,null,2),'json-box'));
    return;
  }
  const live=state.tab==='run',layout=live?state.saved:state.proposal??state.draft;
  if(!layout)return;
  const shell=node('div',null,'app-shell'),bar=node('div',null,'app-bar');
  bar.append(node('span','Adaptive Workspace / '+roleName(state.role)),node('span',live?'操作できる模擬画面':'表示例 · 読み取り専用'));
  const inner=node('div',null,'app-inner');
  const purpose=allowedPurposes(state.role).find(p=>p.ids.every(id=>layout.slots.main.includes(id))&&layout.slots.main.length===p.ids.length);
  inner.append(node('h3',purpose?.label??'業務ワークスペース','app-title'),node('p',live?'一覧を表示し、行から候補を作成。入力欄への反映は自分で確認します。':'架空データによる構造見本。保存後に実際の操作を試せます。','app-caption'));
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
$('reset').addEventListener('click',()=>reset());
$('settings-toggle').addEventListener('click',()=>{state.settingsOpen=!state.settingsOpen;renderConfiguration();});
media.addEventListener('change',event=>{state.settingsOpen=!event.matches;renderConfiguration();});
$('generate').addEventListener('click',()=>safe(generateProposal));
$('save').addEventListener('click',()=>safe(save));
for(const tab of ['design','run','json'])$(tab+'-tab').addEventListener('click',()=>openTab(tab));
reset();
