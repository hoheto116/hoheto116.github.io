import {components,optionalComponents,roles} from './registry.mjs?v=aw3';
import {newDatabase,queries,commands,events} from './business.mjs?v=aw3';

// 構成・候補・遷移のエンジン。個別業務IDの条件分岐は置かない。
const cp=structuredClone,allComponents=[...components,...optionalComponents],byId=new Map(allComponents.map(c=>[c.id,c]));
const baseIds=components.map(c=>c.id);
const nonblank=v=>v!==undefined&&v!==null&&String(v)!=='';
const permitted=(role,id,registered=baseIds)=>registered.includes(id)&&byId.get(id)?.roles.includes(role);
export const available=(role,registered=baseIds)=>allComponents.filter(c=>permitted(role,c.id,registered));
export const availableFor=s=>available(s.role,s.registered);
const requireComponent=(state,id)=>{if(!permitted(state.role,id,state.registered))throw Error('利用できないコンポーネントです。');return byId.get(id);};
export function validateRegistry(items=components){
  const index=new Map(items.map(c=>[c.id,c]));
  if(index.size!==items.length)throw Error('重複したコンポーネントID');
  for(const c of items){
    if(!['table','form','query'].includes(c.kind)||!c.roles.every(r=>roles.some(x=>x.id===r))||!c.roles.length)throw Error('不正な部品定義');
    if(c.kind==='form'&&!commands[c.command]||c.kind!=='form'&&!queries[c.query])throw Error('未登録の業務処理');
    for(const h of c.helpers??[])if(!index.has(h)||h===c.id)throw Error('不正な関連部品');
    for(const action of c.rowActions??[]){
      const dst=index.get(action.target);if(!dst)throw Error('遷移先が未登録');
      for(const [input,output] of Object.entries(action.bindings)){
        const a=c.columns.find(f=>f.key===output),b=dst.fields.find(f=>f.key===input);
        if(!a||!b||a.type!==b.type)throw Error('接続する型が不一致');
        const dateMapping=action.mapping==='calendar-date'&&a.semantic==='work.date'&&b.semantic==='leave.date';
        if(a.semantic!==b.semantic&&!dateMapping)throw Error('接続する意味が不一致');
      }
    }
    if(c.success&&(!index.has(c.success.target)||c.success.fallback&&!index.has(c.success.fallback)))throw Error('完了時の遷移先が未登録');
    if(c.required&&!queries[c.required.query]||c.success?.when&&!queries[c.success.when.query])throw Error('状態評価の照会が未登録');
  }
  return true;
}
validateRegistry(allComponents);
const blankContext=()=>({instruction:'',matches:[],focus:null,candidate:null,values:{},results:{},review:null,held:null,heldEvents:null,changed:false,notice:'',trace:[],revision:0});
export function initial(role='reviewer'){
  if(!roles.some(r=>r.id===role))throw Error('不明なロール');
  return {role,registered:[...baseIds],db:newDatabase(),contexts:Object.fromEntries(roles.map(r=>[r.id,blankContext()]))};
}
const context=s=>s.contexts[s.role];
const query=(s,key,values={})=>queries[key](s.db,s.role,values);
const condition=(s,rule)=>rule.condition==='nonempty'&&query(s,rule.query).length>0;
const normalize=str=>String(str).normalize('NFKC').toLowerCase().replace(/\s|[。、！？!?]/g,'');
export function resolveInstruction(role,input,registered=baseIds){
  const term=normalize(input);
  if(!term)return [];
  const scored=available(role,registered).map(c=>({id:c.id,len:Math.max(0,...c.terms.filter(t=>term.includes(normalize(t))).map(t=>normalize(t).length))})).filter(x=>x.len>0);
  return scored.map(x=>x.id);
}
export function compose(s){
  const ctx=context(s),list=availableFor(s),placed=[],seen=new Set();
  const add=(id,reason,required=false)=>{
    if(!permitted(s.role,id,s.registered))return;
    if(seen.has(id)){if(required){const item=placed.find(x=>x.id===id);item.required=true;item.reason=reason;}return;}
    seen.add(id);placed.push({id,reason,required});
  };
  const ord=(a,b)=>a.order-b.order||a.id.localeCompare(b.id);
  for(const c of list.filter(c=>c.required&&condition(s,c.required)).sort(ord))add(c.id,'業務ステータス：未対応の必須業務',true);
  if(ctx.focus&&permitted(s.role,ctx.focus,s.registered)){
    add(ctx.focus,'フロー：直前の操作が指定した遷移先');
  }else if(ctx.matches.length){
    const matched=list.filter(c=>ctx.matches.includes(c.id)).sort(ord);
    const helpers=matched.flatMap(c=>list.filter(part=>(part.rowActions??[]).some(route=>route.target===c.id)).map(part=>({id:part.id,via:c.label})));
    for(const c of matched)add(c.id,'指示：登録語彙に一致');
    for(const h of helpers)add(h.id,'接続：'+h.via+'の入力に関連する部品');
  }else for(const c of list.filter(c=>c.home).sort(ord))add(c.id,'通常時：登録済みの業務状況');
  return placed.sort((a,b)=>Number(b.required)-Number(a.required)||byId.get(a.id).order-byId.get(b.id).order);
}
export function workspace(s){return cp(context(s).held??compose(s));}
export function pendingLayout(s){const ctx=context(s);return !!ctx.held&&(ctx.heldEvents!==s.db.eventLog.length||JSON.stringify(ctx.held)!==JSON.stringify(compose(s)));}
export function selectRole(state,role){
  if(!roles.some(r=>r.id===role))throw Error('不明なロール');
  const s=cp(state);s.role=role;return s;
}
function isVisible(s,id){return workspace(s).some(x=>x.id===id);}
function active(s,id){const c=requireComponent(s,id);if(!isVisible(s,id))throw Error('現在の画面にない部品です。');return c;}
function record(s,source){
  const ctx=context(s);ctx.revision++;ctx.trace.push({revision:ctx.revision,source,components:compose(s).map(x=>x.id)});ctx.trace=ctx.trace.slice(-20);
}
function holdLayout(s){const ctx=context(s);if(!ctx.held){ctx.held=compose(s);ctx.heldEvents=s.db.eventLog.length;}}
function clearDraft(ctx){ctx.candidate=null;ctx.held=null;ctx.heldEvents=null;ctx.review=null;ctx.changed=false;}
function change(state,origin,fn){
  const s=cp(state);fn(s,context(s));record(s,origin);return s;
}
function ensureNotEditing(ctx){if(ctx.changed||ctx.review)throw Error('入力中です。完了するか「入力を破棄」を選んでください。');}
export function instruct(state,input){
  const term=String(input).trim().slice(0,120),matches=resolveInstruction(state.role,term,state.registered);
  if(!matches.length)throw Error('登録済みの指示に一致しません。表示されている指示例を試してください。');
  return change(state,'指示：'+term,(s,ctx)=>{ensureNotEditing(ctx);clearDraft(ctx);ctx.instruction=term;ctx.matches=matches;ctx.focus=null;ctx.notice='指示に合う登録コンポーネントを組み合わせました。';});
}
export function home(state){return change(state,'作業面に戻る',(s,ctx)=>{ensureNotEditing(ctx);clearDraft(ctx);ctx.instruction='';ctx.matches=[];ctx.focus=null;ctx.notice='現在の業務状態から画面を構成しました。';});}
export function openComponent(state,id){
  requireComponent(state,id);
  return change(state,'部品の選択：'+id,(s,ctx)=>{ensureNotEditing(ctx);clearDraft(ctx);ctx.focus=id;ctx.notice='登録コンポーネントを開きました。';});
}
export function rows(state,id){
  const c=active(state,id),ctx=context(state);
  if(c.kind==='table')return query(state,c.query);
  if(c.kind==='query')return cp(ctx.results[id]??[]);
  if(c.contextQuery)return query(state,c.contextQuery,ctx.values[id]??{});
  return [];
}
export function fields(state,id){requireComponent(state,id);return cp(context(state).values[id]??{});}
export function viewContext(state,id){const c=active(state,id),ctx=context(state),v=ctx.values[id]??{};return c.contextQuery?query(state,c.contextQuery,v):[];}
export function rowAction(state,id,actionIndex,rowIndex){
  const source=active(state,id),a=source.rowActions?.[actionIndex];if(!a)throw Error('未登録の接続です。');
  const row=rows(state,id)[rowIndex];if(!row)throw Error('該当するデータがありません。');
  requireComponent(state,a.target);
  return change(state,'接続：'+id+' → '+a.target,(s,ctx)=>{
    ensureNotEditing(ctx);clearDraft(ctx);ctx.focus=a.target;ctx.values[a.target]={};
    delete ctx.results[a.target];ctx.candidate={target:a.target,values:Object.fromEntries(Object.entries(a.bindings).map(([to,from])=>[to,row[from]])),source:id};
    ctx.notice='接続定義から遷移先を開き、入力候補を作成しました。';
  });
}
export function adoptCandidate(state,id){
  active(state,id);return change(state,'入力候補の採用',(s,ctx)=>{
    if(ctx.candidate?.target!==id)throw Error('採用できる候補がありません。');
    ctx.values[id]={...ctx.values[id],...ctx.candidate.values};ctx.candidate=null;ctx.review=null;delete ctx.results[id];
    // 照会入力も確定操作までは作業中として保持する。
    holdLayout(s);ctx.changed=true;
    ctx.notice='入力候補を反映しました。業務処理はまだ実行していません。';
  });
}
export function setField(state,id,key,value){
  const c=active(state,id),field=c.fields?.find(f=>f.key===key);
  if(!field||field.readonly)throw Error('この入力欄は変更できません。');
  if(field.options&&nonblank(value)&&!field.options.includes(value))throw Error('登録されていない値です。');
  const s=cp(state),ctx=context(s);holdLayout(s);
  ctx.values[id]={...ctx.values[id],[key]:String(value)};ctx.changed=true;ctx.review=null;delete ctx.results[id];return s;
}
export function discard(state){
  return change(state,'入力の破棄',(s,ctx)=>{ctx.values={};ctx.results={};clearDraft(ctx);ctx.focus=null;ctx.matches=[];ctx.instruction='';ctx.notice='入力を破棄し、最新の業務状態を反映しました。';});
}
export function runQuery(state,id){
  const c=active(state,id);if(c.kind!=='query')throw Error('照会の部品ではありません。');
  return change(state,'照会：'+id,(s,ctx)=>{ctx.results[id]=query(s,c.query,ctx.values[id]??{});clearDraft(ctx);ctx.notice='照会結果 '+ctx.results[id].length+' 件（架空データ）';});
}
export function reviewCommand(state,id){
  const c=active(state,id);if(c.kind!=='form')throw Error('申請の部品ではありません。');
  return change(state,'実行内容の確認',(s,ctx)=>{if(ctx.candidate?.target===id)throw Error('入力候補を反映してください。');const input=commands[c.command].validate(s.db,s.role,ctx.values[id]??{});ctx.review={id,input};holdLayout(s);ctx.changed=true;ctx.notice='内容を確認してください。業務処理は未実行です。';});
}
export function cancelReview(state){return change(state,'確認の取消',(s,ctx)=>{ctx.review=null;ctx.notice='確認を取り消しました。入力は保持しています。';});}
export function confirmCommand(state,id){
  const c=active(state,id);if(c.kind!=='form')throw Error('申請の部品ではありません。');
  return change(state,'明示された業務実行：'+id,(s,ctx)=>{
    const checked=commands[c.command].validate(s.db,s.role,ctx.values[id]??{});
    if(ctx.review?.id!==id||JSON.stringify(ctx.review.input)!==JSON.stringify(checked))throw Error('実行前に内容を確認してください。');
    const result=commands[c.command].run(s.db,s.role,checked);clearDraft(ctx);ctx.values[id]={};
    const dest=c.success&&(c.success.when&&!condition(s,c.success.when)?c.success.fallback:c.success.target);
    ctx.focus=dest&&permitted(s.role,dest,s.registered)?dest:null;ctx.matches=[];ctx.notice=result.message;
  });
}
export function registerComponent(state,id){
  if(!optionalComponents.some(c=>c.id===id)||state.registered.includes(id))throw Error('追加可能な登録部品ではありません。');
  return change(state,'コンポーネント登録：'+id,(s,ctx)=>{
    s.registered.push(id);validateRegistry(s.registered.map(key=>byId.get(key)));
    for(const [role,other] of Object.entries(s.contexts))if(other.instruction)other.matches=resolveInstruction(role,other.instruction,s.registered);
    ctx.notice='部品を追加登録しました。既存の指示と接続から再構成します。画面テンプレートの追加はありません。';
  });
}
export function injectEvent(state,event){
  if(!events[event])throw Error('未登録のイベントです。');
  return change(state,'外部イベントの模擬受信：'+event,(s,ctx)=>{events[event](s.db);ctx.notice=ctx.held?'新しい業務イベントを受信しました。編集中の画面は保持しています。':'架空の業務イベントを受信し、現在の状態から再構成しました。';});
}
export function explain(state){return cp({role:state.role,instruction:context(state).instruction,active:workspace(state),available:availableFor(state).map(c=>c.id),revision:context(state).revision,pending:pendingLayout(state)});}
export function session(state){return cp(context(state));}
