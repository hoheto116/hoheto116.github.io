import { PEOPLE, STAGES, QUESTIONS, INPUT_ROWS, OUTPUT_ROWS, TASK_TRANSITIONS, newDemo, hasQuestion, canPlan, latestReview, canRequestAcceptance, canComplete, summary, nextAction, step } from './model.mjs?v=es2';
const $ = id => document.getElementById(id);
const labels = {home:'ホーム',chat:'チャット',tasks:'タスク',work:'成果物',review:'提出・レビュー'};
const taskLabels = {todo:'未着手',doing:'進行中',done:'完了'};
let state = newDemo(), view='home', actor='accounting', panel='main', filter='all';
let pending=null, pendingTimer, unread={}, mentorSeen=new Set(), nextMentorAt=Date.now()+12000, lastMentorAt=0;
const toastTimers=new Map();
function el(tag,text,cls) {
  const e=document.createElement(tag);
  if(text!==undefined) e.textContent=text;
  if(cls) e.className=cls;
  return e;
}
function block(cls,...children) {const n=el('div',undefined,cls);n.append(...children);return n;}
function card(...children) {return block('panel stack',...children);}
function button(text,action,{id,cls,disabled=false}={}) {
  const b=el('button',text,cls);b.type='button';b.disabled=disabled;
  if(id)b.id=id;b.addEventListener('click',action);return b;
}
function tagged(text,kind='') {return el('span',text,'tag '+kind);}
function person(id) {return PEOPLE.find(p=>p.id===id)??{id:'system',name:'システム',role:'システム',initial:'S'};}
function avatar(id) {const p=person(id);const a=el('span',p.initial,'avatar '+p.id);a.setAttribute('aria-hidden','true');return a;}
function clearToast(node) {clearTimeout(toastTimers.get(node));toastTimers.delete(node);node.remove();}
function clearToasts(){for(const node of [...toastTimers.keys()])clearToast(node);$('notice-status').textContent='';}
function toast(message,{kind='system',title='システム',target,senderId}={}) {
  const root=$('notifications'), node=block('toast '+kind);
  if(senderId)node.dataset.sender=senderId;
  const content=block('toast-content',el('strong',title),el('p',message));
  if(target)content.append(button('開く',()=>{clearToast(node);navigate(target.view,target);},{cls:'toast-open'}));
  const close=button('×',()=>clearToast(node),{cls:'toast-close'});close.setAttribute('aria-label','通知を閉じる');
  node.append(content,close);
  while(root.children.length>=3)clearToast(root.firstElementChild);
  root.append(node);$('notice-status').textContent=title+'：'+message;
  toastTimers.set(node,setTimeout(()=>clearToast(node),target?7500:5500));
}
function alertNote(message,error=false) {toast(message,{kind:error?'error':'system',title:error?'操作できません':'システム'});}
function conversationVisible(id) {return view==='chat'&&actor===id&&(panel==='main'||window.innerWidth>1200);}
function notifyChat(id,text) {
  if(conversationVisible(id))return;
  unread[id]=(unread[id]??0)+1;
  toast(text,{kind:'chat',senderId:id,title:person(id).name+' · '+person(id).role,target:{view:'chat',actor:id}});
}
function navigate(next,opts={}) {
  if(!labels[next])return;view=next;
  if(opts.actor)actor=opts.actor;
  panel=opts.panel??'main';
  render();window.scrollTo(0,0);
}
function mentorHint(s) {
  const r=latestReview(s);
  if(s.phase==='completed')return s.reflection?null:['finished','お疲れさま。今回うまくいったことと、次回工夫したいことを振り返ってみよう。'];
  if(s.phase==='discovery')return s.plan?['plan','関係者の認識がそろったら、合意した範囲を忘れずに記録しておこう。']:['discover','最初はすぐ実装しなくても大丈夫。相手の困りごとや、普段使っている資料から聞いてみると整理しやすいよ。'];
  if(!s.artifact)return ['build','作業を始めたら、あとから結果が正しいと言えるように、確認の方法も考えてみよう。'];
  if(!r||r.version!==s.artifact)return ['submit','一人で判断しきれないところは、作ったものを見せながら相談してね。'];
  if(r.status==='question')return ['question','レビューは正解当てではないよ。なぜそう判断したか、自分の言葉で伝えてみよう。'];
  if(r.status==='changes')return ['changes','指摘は品質を上げる機会だよ。何が不足していたか整理してから手を動かそう。'];
  return ['delivery','技術的に問題がなくても、依頼者が使いやすいかどうかは別の視点だよ。最後まで確認しよう。'];
}
function mentorTick(){
  if(pending||Date.now()<nextMentorAt||Date.now()-lastMentorAt<16000)return;
  const hint=mentorHint(state);
  if(!hint||mentorSeen.has(hint[0]))return;
  mentorSeen.add(hint[0]);lastMentorAt=Date.now();nextMentorAt=lastMentorAt+20000;
  state.messages.reviewer.push({sender:'actor',text:hint[1]});
  state.events.unshift({label:'先輩エンジニアからメッセージ',actor:'reviewer'});
  notifyChat('reviewer',hint[1]);refreshAsync();
}
function refreshAsync(){
  // Not changing screens preserves any in-progress task/deadline selection.
  updateBadges();
  if(view==='chat'&&conversationVisible(actor)) {
    const old=$('messages');if(old){old.replaceChildren(...messageNodes(actor));old.scrollTop=old.scrollHeight;}
  }
  if(view==='home'){const old=$('recent-events');if(old)old.replaceWith(recentEvents());}
}
function updateBadges(){
  if(conversationVisible(actor)){
    delete unread[actor];
    for(const node of [...toastTimers.keys()])if(node.dataset.sender===actor)clearToast(node);
  }
  const total=Object.values(unread).reduce((a,b)=>a+b,0);
  const nav=document.querySelector('[data-view=chat]');
  const prev=nav.querySelector('.unread');prev?.remove();
  if(total)nav.append(unreadBadge(total));
  for(const p of PEOPLE){
    const b=$('actor-'+p.id);if(!b)continue;b.querySelector('.unread')?.remove();
    if(unread[p.id])b.append(unreadBadge(unread[p.id]));
  }
}
function unreadBadge(n){const b=el('span',String(n),'unread');b.setAttribute('aria-label','未読 '+n+'件');return b;}
function pendingActors(event){
  if(event.type==='ask')return [QUESTIONS.find(q=>q.id===event.id)?.actor].filter(Boolean);
  if(event.type==='plan'||event.type==='accept')return ['accounting','manager'];
  if(event.type==='deadline-confirm')return ['manager'];
  return [];
}
function commit(event,options={}){
  const previous=document.activeElement?.id, before=state, oldHint=mentorHint(state)?.[0];
  state=step(state,event);
  if(options.view)view=options.view;
  if(options.panel)panel=options.panel;
  if(options.actor)actor=options.actor;
  for(const p of PEOPLE)for(const m of state.messages[p.id].slice(before.messages[p.id].length))if(m.sender==='actor')notifyChat(p.id,m.text);
  const change=state.events[0]!==before.events[0]&&state.events.length>before.events.length;
  if(event.type!=='ask'&&(change||options.message)) {
    const message=change?state.events[0].label:options.message;
    const next=nextAction(state);
    toast(message,{target:next.view===view?undefined:next});
  }
  if(oldHint!==mentorHint(state)?.[0])nextMentorAt=Math.max(Date.now()+8000,lastMentorAt+16000);
  render();
  if(previous&&$(previous)&&!$(previous).disabled)$(previous).focus({preventScroll:true});
}
function dispatch(event,options={}) {
  if(pending){alertNote('返信を待っています。少しお待ちください。');return;}
  try {
    const actors=pendingActors(event);
    if(!actors.length){commit(event,options);return;}
    step(state,event); // Validate without committing. Commit exactly once after delay.
    const q=event.type==='ask'?QUESTIONS.find(q=>q.id===event.id):null;
    pending={actors,event,q};
    render();
    const delay=q?Math.min(2400,Math.max(1200,850+q.reply.length*15)):1800;
    pendingTimer=setTimeout(()=>{
      pending=null;
      try{commit(event,options);}catch(error){render();alertNote(error.message,true);}
    },delay);
  }catch(error){alertNote(error.message,true);}
}
function typingBubble(id){
  const dots=block('typing-dots',el('i'),el('i'),el('i'));dots.setAttribute('aria-hidden','true');
  const bubble=block('bubble typing',el('strong',person(id).name),block('typing-row',dots,el('span','入力中…')));
  bubble.setAttribute('aria-label',person(id).name+'が入力中');return bubble;
}
function messageNodes(id){
  const p=person(id), nodes=state.messages[id].map(msg=>block('bubble'+(msg.sender==='you'?' you':''),el('strong',msg.sender==='you'?'あなた':p.name),el('span',msg.text)));
  if(pending?.actors.includes(id)){
    if(pending.q)nodes.push(block('bubble you',el('strong','あなた'),el('span',pending.q.label)));
    nodes.push(typingBubble(id));
  }
  return nodes;
}
function progress(value,max) {const p=el('progress');p.max=max;p.value=value;p.setAttribute('aria-label',value+' / '+max+' 完了');return p;}
function table(head,rows) {
  const t=el('table',undefined,'sample-table');const h=el('thead');const tr=el('tr');
  for(const x of head){const th=el('th',x);th.scope='col';tr.append(th);}h.append(tr);
  const body=el('tbody');for(const row of rows){const r=el('tr');for(const x of row)r.append(el('td',String(x)));body.append(r);}
  t.append(h,body);return block('table-wrap',t);
}
function teamButton(id) {
  const p=person(id), b=button('',()=>navigate('chat',{actor:id}),{cls:'person-button'});
  b.append(avatar(id),block('',el('strong',p.name),el('small',p.role+' / '+p.duty)));b.dataset.person=id;if(unread[id])b.append(unreadBadge(unread[id]));
  return b;
}
function goNext() {const next=nextAction(state);navigate(next.view,next);}
function stageSummary() {
  return block('steps',...STAGES.map(stage=>{
    const done=stage.tasks.filter(([id])=>state.tasks[id]==='done').length;
    return block('mini',el('strong',stage.label),el('small',done+' / '+stage.tasks.length+' 完了'),progress(done,stage.tasks.length));
  }));
}
function recentEvents(){const c=card(el('h2','最近の動き'),block('event-list',...state.events.slice(0,5).map(e=>block('event',avatar(e.actor),block('',el('small',person(e.actor).role),el('p',e.label))))));c.id='recent-events';return c;}
function home(){
  const a=summary(state), next=nextAction(state);
  const intro=card(
    block('title-row',block('',el('div','業務改善ミッション','eyebrow'),el('h2','店舗売上の集計を自動化しよう')),tagged('M-DEMO')),
    el('p','架空企業の新人エンジニアとして、依頼者の困りごとを聞き、サンプル成果物を準備して納品まで進めます。','muted'),
    block('metrics',
      block('metric',el('small','プロジェクト状態'),el('strong',a.phase)),
      block('metric',el('small','シナリオ納期'),el('strong','Day '+state.due)),
      block('metric',el('small','手動タスク進捗'),el('strong',state.phase==='discovery'?'開始前':a.done+' / '+a.total+' 件'),progress(a.done,a.total))),
    block('next-box',el('div','システムの案内','eyebrow'),el('strong',next.label),el('p',next.detail,'muted'),button(state.phase==='discovery'&&state.asked.length===0?'業務体験を始める':next.label,goNext,{id:'next-action',cls:'primary'})),
    stageSummary(),
    el('p','タスクの更新は任意の記録です。業務完了はレビューと受入で判定します。','muted')
  );intro.classList.add('intro-panel');
  const events=recentEvents();
  const members=card(el('h2','プロジェクトのメンバー'),...PEOPLE.map(p=>teamButton(p.id)));
  return block('home-grid',block('stack',intro,events),block('stack',members,card(el('h2','体験できること'),el('p','ヒアリング → 開始合意 → 成果物の提出 → 対話レビュー → 納品・振り返り','muted'))));
}
function checkRow(label,done){return block('check-row',el('span',done?'✓':'○','check-dot'+(done?' done':'')),el('span',label));}
function details(){
  const d=el('aside',undefined,'panel chat-details');d.id='chat-details';
  const material=el('section');
  material.append(el('h3','業務資料'),hasQuestion(state,'source')?
    block('stack',tagged('開示済み','good'),el('p','架空の売上明細（4件）','muted'),table(['店','商品','個数','単価'],INPUT_ROWS)):
    block('stack',tagged('未開示','neutral'),el('p','経理担当に資料を確認すると、合成データが表示されます。','muted')));
  const plan=el('section');plan.append(el('h3','開始合意'));
  if(state.phase==='discovery'){
    plan.append(block('checklist',checkRow('入力資料を確認',hasQuestion(state,'source')),checkRow('集計対象を確認',hasQuestion(state,'scope')),checkRow('納期・優先度を確認',hasQuestion(state,'deadline'))));
    if(state.plan){
      plan.append(el('p','店舗別集計の開始案 v1','muted'),block('checklist',checkRow('経理の試用承認',true),checkRow('上司の試用承認',true)),button('開始を確定',()=>dispatch({type:'start'},{view:'tasks',message:'業務を開始しました。'}),{id:'confirm-start',cls:'wide'}));
    }else{
      plan.append(el('p','確認事項をそろえてから開始案を提出します。','muted'),button('開始案 v1 を提出',()=>dispatch({type:'plan'},{message:'固定シナリオの両承認を記録しました。'}),{id:'submit-plan',disabled:!canPlan(state)||!!pending,cls:'wide'}));
    }
  }else{plan.append(tagged('開始合意 v1 · 承認済み','good'),el('p','現在の納期：Day '+state.due,'muted'));}
  d.append(material,plan);
  if(state.phase==='active'){
    const deadline=el('section');deadline.append(el('h3','納期調整'));
    if(state.deadlineDraft){
      deadline.append(block('decision-box',el('strong','Day '+state.deadlineDraft.from+' → Day '+state.deadlineDraft.to),el('p',state.deadlineDraft.reason,'muted'),
        button('内容を確認して申請',()=>dispatch({type:'deadline-confirm'},{message:'デモの両承認後、納期を更新しました。'}),{id:'confirm-deadline',disabled:!!pending}),
        button('取り消す',()=>dispatch({type:'deadline-cancel'}),{id:'cancel-deadline',cls:'quiet'})));
    }else{
      const days=el('select');days.id='deadline-days';days.setAttribute('aria-label','希望日数');
      for(const x of [1,2])days.add(new Option('+'+x+'日',x));
      const reason=el('select');reason.id='deadline-reason';reason.setAttribute('aria-label','変更理由');
      for(const x of ['検証時間の確保','依頼範囲の再確認'])reason.add(new Option(x,x));
      deadline.append(block('stack',block('form-group',el('label','希望する延長日数'),days),block('form-group',el('label','理由'),reason),
        button('変更案を作る',()=>dispatch({type:'deadline-draft',days:Number(days.value),reason:reason.value}),{id:'draft-deadline',cls:'quiet'})));
    }
    if(state.deadlineHistory.length)deadline.append(el('p','反映済み：'+state.deadlineHistory.map(x=>'Day '+x.from+' → '+x.to).join('、'),'muted'));
    d.append(deadline);
  }
  return d;
}
function chat(){
  const tab=block('chat-panel-nav');
  for(const [id,text] of [['people','相談相手'],['main','会話'],['details','資料・合意']]){
    const b=button(text,()=>{panel=id;render();},{id:'panel-'+id});
    b.setAttribute('aria-pressed',String(panel===id));tab.append(b);
  }
  const people=block('panel chat-people',el('h3','相談相手'));people.id='chat-people';
  for(const p of PEOPLE){
    const item=button('',()=>{actor=p.id;panel='main';render();},{id:'actor-'+p.id,cls:'person-button'});
    item.setAttribute('aria-pressed',String(actor===p.id));item.append(avatar(p.id),block('',el('strong',p.name),el('small',p.role)));people.append(item);
  }
  const p=person(actor), messages=block('messages');
  messages.id='messages';messages.setAttribute('role','log');messages.setAttribute('aria-label','会話履歴');
  messages.append(...messageNodes(actor));
  const prompts=block('chips');
  for(const q of QUESTIONS.filter(q=>q.actor===actor&&!hasQuestion(state,q.id)&&state.phase!=='completed')){
    prompts.append(button(q.label,()=>dispatch({type:'ask',id:q.id}),{id:'ask-'+q.id,disabled:!!pending}));
  }
  if(actor==='accounting'&&hasQuestion(state,'source'))prompts.append(button('業務資料を見る',()=>{panel='details';render();},{id:'open-material'}));
  if(state.phase==='active')prompts.append(button('納期調整を確認',()=>{panel='details';render();},{id:'open-deadline'}));
  if(actor==='reviewer'&&state.phase!=='discovery')prompts.append(button('提出・レビューへ',()=>navigate('review'),{id:'open-review-chat'}));
  const next=nextAction(state);
  if(state.phase==='discovery'&&next.actor&&next.actor!==actor)prompts.append(button(person(next.actor).role+'と相談する',()=>{actor=next.actor;panel='main';render();},{id:'next-contact'}));
  if(state.phase==='discovery'&&canPlan(state))prompts.append(button('開始合意を確認',()=>{panel='details';render();},{id:'open-plan'}));
  const conversation=block('panel conversation',block('chat-heading',avatar(actor),block('',el('h2',p.name+'（'+p.role+'）'),el('small',p.duty))),messages,
    block('actions-box',el('p',pending?.actors.includes(actor)?'相手が返信を入力しています…':prompts.children.length?'質問や次の操作を選んで会話を進めます。':'この会話に新しい質問はありません。'),prompts));
  conversation.id='conversation';
  const grid=block('chat-grid',people,conversation,details());grid.dataset.panel=panel;
  return block('',tab,grid);
}
function taskView(){
  const a=summary(state);
  if(state.phase==='discovery')return card(el('h2','タスクボード'),el('p','開始案が承認され、開始を確定するとタスクが表示されます。','muted'),button('相談へ',()=>navigate('chat'),{cls:'quiet',id:'tasks-to-chat'}));
  const select=el('select');select.id='task-filter';select.setAttribute('aria-label','タスクの表示');
  for(const [id,label]of [['all','すべて'],['unfinished','未完了'],['doing','進行中'],['done','完了']])select.add(new Option(label,id));select.value=filter;
  select.onchange=()=>{filter=select.value;render();$('task-filter')?.focus({preventScroll:true});};
  const match=id=>filter==='all'||(filter==='unfinished'?state.tasks[id]!=='done':state.tasks[id]===filter);
  const grid=block('task-grid');
  for(const stage of STAGES){
    const count=stage.tasks.filter(([id])=>state.tasks[id]==='done').length;
    const title=el('h3',stage.label);title.append(el('small',count+' / '+stage.tasks.length));
    const box=block('task-stage',title);
    for(const [id,name]of stage.tasks.filter(([id])=>match(id))){
      const status=state.tasks[id], field=el('select');field.id='task-'+id;field.setAttribute('aria-label',name+'の進捗');
      for(const x of [status,...TASK_TRANSITIONS[status]])field.add(new Option(taskLabels[x],x));
      field.disabled=state.phase==='completed';field.onchange=()=>dispatch({type:'task',id,status:field.value});
      const c=block('task-card',el('p',name),field);c.dataset.status=status;box.append(c);
    }
    if(!stage.tasks.some(([id])=>match(id)))box.append(el('p','該当するタスクなし','muted'));grid.append(box);
  }
  return card(block('title-row',block('',el('h2','タスクボード'),el('p','作業の進捗は自分で更新します。','muted')),tagged(a.done+' / '+a.total+' 完了')),progress(a.done,a.total),
    block('task-toolbar',block('',el('label','表示 '),select),el('p',STAGES.flatMap(s=>s.tasks).filter(([id])=>match(id)).length+' 件','muted')),grid,
    button('次の行動を確認',goNext,{id:'task-next',cls:'quiet'}));
}
function workView(){
  if(state.phase==='discovery')return card(el('h2','成果物'),el('p','開始合意を完了するとサンプル成果物を利用できます。','muted'),button('相談へ',()=>navigate('chat'),{cls:'quiet'}));
  const r=latestReview(state);
  const main=card(block('title-row',el('h2','サンプル集計レポート'),tagged(state.artifact?'v'+state.artifact:'未準備',state.artifact?'good':'neutral')),
    el('p','架空の入力データを店舗別に集計した表示例です。実際のコード実行・アップロードは行いません。','muted'),
    table(['店舗','売上合計（円）'],OUTPUT_ROWS.map(([store,total])=>[store,total.toLocaleString('ja-JP')])),
    block('explain',el('p','検証観点：集計対象の確認・明細と合計の照合・入力例外の記録。')));
  if(state.phase==='active'&&(!state.artifact||r?.status==='changes')){
    if(r?.status==='changes')main.append(el('p','差し戻し：結果だけでなく、元データと照合した根拠を説明してください。','muted'));
    main.append(button(state.artifact?'修正版 v'+(state.artifact+1)+' を準備':'サンプル成果物 v1 を準備',()=>dispatch({type:'artifact'},{message:'架空の成果物版を記録しました。'}),{id:'prepare-artifact'}));
  }
  if(state.artifact>0)main.append(button('提出・レビューへ',()=>navigate('review'),{id:'work-to-review',cls:'quiet'}));
  return block('two-cols',main,card(el('h2','入力明細'),el('p','経理担当から開示された合成データです。','muted'),table(['店','商品','個数','単価'],INPUT_ROWS)));
}
function reviewView(){
  if(state.phase==='discovery')return card(el('h2','提出・レビュー'),el('p','業務開始後に成果物を提出できます。','muted'),button('相談へ',()=>navigate('chat'),{cls:'quiet'}));
  const r=latestReview(state), flow=block('review-flow');
  for(const [label,done,current]of [['成果物',!!state.artifact,!state.artifact],['提出・回答',r?.status==='approved',!!state.artifact&&r?.status!=='approved'],['受入',!!state.acceptance,r?.status==='approved'&&!state.acceptance],['完了',state.phase==='completed',!!state.acceptance&&state.phase!=='completed']]){
    flow.append(el('span',label,done?'done':current?'current':''));
  }
  const main=card(el('h2','提出・レビュー'),flow,el('p','固定シナリオで版ごとのレビューを体験します。正式な判定ではありません。','muted'));
  if(!state.artifact){main.append(block('empty',el('p','成果物を準備すると提出できます。')),button('成果物へ',()=>navigate('work'),{id:'review-to-work'}));}
  else if(!r||r.version!==state.artifact)main.append(block('review-card',el('h3','提出候補 v'+state.artifact),el('p','準備した売上レポートの版を固定してレビューを依頼します。'),button('v'+state.artifact+' を提出する',()=>dispatch({type:'review-submit'}),{id:'submit-review'})));
  if(r&&r.version===state.artifact){
    const active=block('review-card',block('title-row',el('h3','技術レビュー v'+r.version),tagged(r.status==='question'?'回答待ち':r.status==='changes'?'差し戻し':'試用承認',r.status==='changes'?'warn':r.status==='approved'?'good':'')),
      block('event',avatar('reviewer'),block('',el('small','伊藤 蓮 / 先輩エンジニア'),el('p','この集計が正しいと、どのように確認しましたか？'))));
    if(r.status==='question'){
      active.append(el('p','回答例を選択してください。','muted'),button('合計値が表示されることを確認した',()=>dispatch({type:'review-answer',answer:'result-only'}),{id:'answer-result',cls:'quiet'}),button('明細と合計を照合し、入力例外も確認した',()=>dispatch({type:'review-answer',answer:'evidence'}),{id:'answer-evidence',cls:'quiet'}));
    }else if(r.status==='changes'){
      active.append(block('decision-box',el('strong','修正の依頼'),el('p','結果だけでは検証根拠が十分に伝わりません。明細との照合や例外の確認を説明しましょう。')),button('成果物の修正版を準備',()=>navigate('work'),{id:'revise-review'}));
    }else{
      active.append(block('success-box',el('strong','試用レビューの承認'),el('p','照合と例外確認の説明が含まれる回答例を選択しました。')));
      if(canRequestAcceptance(state))active.append(button('業務受入を依頼する',()=>dispatch({type:'accept'},{message:'対象版の試用受入・完了承認を記録しました。'}),{id:'request-accept',disabled:!!pending}));
    }
    main.append(active);
  }
  if(state.acceptance){
    const acceptance=block('review-card',el('h3','業務受入 v'+state.acceptance.version),checkRow('経理担当の試用受入',true),checkRow('上司の試用完了承認',true));
    if(canComplete(state))acceptance.append(button('完了を確定する',()=>dispatch({type:'complete'},{message:'業務完了を確定しました。'}),{id:'complete'}));
    main.append(acceptance);
  }
  if(state.phase==='completed'){
    const finish=block('success-box',el('h2','業務完了'),el('p','対象版の試用受入と完了承認がそろい、完了を確定しました。手動タスクの進捗とは別の状態です。'));
    if(!state.reflection)finish.append(el('strong','今回の体験で意識したことは？'),
      ...[['requirements','依頼内容を明確にする'],['verification','品質を根拠で説明する'],['communication','関係者と合意を残す']].map(([focus,text])=>button(text,()=>dispatch({type:'reflect',focus}),{id:'reflect-'+focus,cls:'quiet'})));
    else finish.append(el('strong','振り返り記録済み'),el('p',({requirements:'依頼内容を明確にする',verification:'品質を根拠で説明する',communication:'関係者と合意を残す'})[state.reflection]),button('ホームへ',()=>navigate('home'),{id:'finished-home',cls:'quiet'}));
    main.append(finish);
  }
  const history=card(el('h2','レビュー履歴'));
  if(!state.reviews.length)history.append(el('p','提出すると版ごとの判定が残ります。','muted'));
  for(const x of [...state.reviews].reverse())history.append(block('review-card',block('title-row',el('h3','成果物 v'+x.version),tagged(x.status==='question'?'回答待ち':x.status==='changes'?'差し戻し':'試用承認',x.status==='changes'?'warn':x.status==='approved'?'good':'')),el('p',x.answer?x.answer==='evidence'?'明細との照合・入力例外の説明':'結果のみの確認':'未回答','muted')));
  return block('two-cols',main,history);
}
function showSystemHint(){
  const next=nextAction(state), hint=$('system-hint');
  hint.hidden=view==='home'||!!state.reflection;
  const label=el('strong',pending?'返信を待っています':next.label);
  const copy=block('hint-copy',el('small','システムからのヒント'),label);
  if(!pending)copy.append(el('span',next.detail));
  hint.replaceChildren(el('span','✦','hint-icon'),copy);
  if(!pending&&(view!==next.view||(next.actor&&actor!==next.actor)||(next.panel&&panel!==next.panel)))hint.append(button('確認する',goNext,{cls:'hint-link'}));
  const id=pending?null:state.phase==='discovery'?(state.plan?'confirm-start':canPlan(state)?'submit-plan':null):state.phase==='completed'&&!state.reflection?'reflect-requirements':!state.artifact?'prepare-artifact':!latestReview(state)||latestReview(state).version!==state.artifact?'submit-review':latestReview(state).status==='changes'?'prepare-artifact':latestReview(state).status==='approved'?(state.acceptance?'complete':'request-accept'):null;
  // Only indicate the next navigation/action, never the answer to a review question.
  if(id&&id!=='reflect-requirements')$(id)?.classList.add('hint-target');
  if(!pending&&next.view!==view)document.querySelector('[data-view='+next.view+']')?.classList.add('hint-nav');
}
function render(){
  $('view-name').textContent=labels[view];
  $('due-label').textContent='納期 Day '+state.due;
  $('phase-label').textContent=summary(state).phase;
  $('phase-label').className='tag'+(state.phase==='completed'?' good':'');
  for(const b of document.querySelectorAll('[data-view]')){b.setAttribute('aria-pressed',String(b.dataset.view===view));b.classList.remove('hint-nav');}
  const pages={home,chat,tasks:taskView,work:workView,review:reviewView};
  $('screen').replaceChildren(pages[view]());
  if(view==='chat'){const m=$('messages');m.scrollTop=m.scrollHeight;}
  showSystemHint();updateBadges();
}
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>navigate(b.dataset.view));
$('reset').addEventListener('click',()=>{clearTimeout(pendingTimer);pending=null;clearToasts();unread={};mentorSeen.clear();nextMentorAt=Date.now()+12000;lastMentorAt=0;state=newDemo();actor='accounting';filter='all';navigate('home');alertNote('体験デモを初期化しました。');});
render();
window.addEventListener('resize',updateBadges);
setInterval(mentorTick,1000);
