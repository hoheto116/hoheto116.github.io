// Standalone, entirely fictional portfolio demonstration. Not the product backend.
export const PEOPLE = [
  { id: 'accounting', name: '森 あかり', role: '経理担当', duty: '依頼・業務要件・受入', initial: '森' },
  { id: 'manager', name: '高橋 悠', role: 'チームリーダー', duty: '計画・納期・完了承認', initial: '高' },
  { id: 'reviewer', name: '伊藤 蓮', role: '先輩エンジニア', duty: '技術相談・レビュー', initial: '伊' },
];
export const STAGES = [
  { id: 'discover', label: '業務理解', tasks: [['scope', '依頼内容と集計対象を確認'], ['input', 'サンプル資料を確認']] },
  { id: 'design', label: '設計', tasks: [['rules', '集計方法と例外処理を整理'], ['plan', '作業計画を記録']] },
  { id: 'build', label: '実装・検証', tasks: [['output', 'サンプル成果物を準備'], ['verify', '検証観点を説明']] },
  { id: 'delivery', label: '納品', tasks: [['review', 'レビュー指摘を確認'], ['delivery', '受入と振り返り']] },
];
export const QUESTIONS = [
  { id:'source', actor:'accounting', label:'入力資料を確認したい', reply:'サンプルの売上明細を共有しました。店舗コード・商品名・個数・単価が入っています。資料タブから確認してください。' },
  { id:'scope', actor:'accounting', label:'何を集計すればよいですか？', reply:'まずは店舗別の売上合計が分かるレポートをお願いします。集計対象はこのサンプルの2店舗です。' },
  { id:'exceptions', actor:'accounting', label:'入力に不足があった場合は？', reply:'不明なデータを勝手に補完せず、別に記録して確認できるようにしたいです。' },
  { id:'deadline', actor:'manager', label:'納期と優先度を確認したい', reply:'5日目までに見せてもらえると助かります。まずは何を作るか整理して、共有してください。' },
  { id:'method', actor:'reviewer', label:'設計の相談をしたい', reply:'結果だけでなく、入力をどう検証するか、集計結果をどう照合するかも説明できると安心ですね。' },
];
export const INPUT_ROWS = [
  ['A店','ノート',2,400], ['B店','ペン',3,200], ['A店','ペン',1,200], ['B店','ノート',1,400],
];
export const OUTPUT_ROWS = [['A店',1000], ['B店',1000]];
export const TASK_TRANSITIONS = { todo:['doing'], doing:['todo','done'], done:['doing'] };
const taskIds = STAGES.flatMap(stage => stage.tasks.map(task => task[0]));
export function newDemo() {
  return {
    phase:'discovery', asked:[], plan:null, due:5, deadlineDraft:null, deadlineHistory:[],
    tasks:Object.fromEntries(taskIds.map(id=>[id,'todo'])), artifact:0, reviews:[], acceptance:null, reflection:null,
    events:[{label:'新しい業務相談が届きました', actor:'accounting'}],
    messages:{
      accounting:[{sender:'actor',text:'毎月、店舗から届く明細を手作業で集計しています。店舗ごとの売上がすぐに分かるようにできませんか？'}],
      manager:[{sender:'actor',text:'今回の改善をお願いしたいです。経理の森さんに困っていることを聞いてみてください。'}],
      reviewer:[{sender:'actor',text:'困ったことがあれば相談してください。設計や検証の観点も一緒に確認しましょう。'}],
    },
  };
}
const require = (condition, message) => { if (!condition) throw new Error(message); };
const note = (state, label, actor) => state.events.unshift({label,actor});
const reply = (state, actor, text, sender='actor') => state.messages[actor].push({sender,text});
export const hasQuestion = (s,id) => s.asked.includes(id);
export const canPlan = s => ['source','scope','deadline'].every(id => hasQuestion(s,id));
export const latestReview = s => s.reviews.at(-1);
export const canRequestAcceptance = s => s.phase==='active' && latestReview(s)?.version===s.artifact && latestReview(s)?.status==='approved' && !s.acceptance;
export const canComplete = s => s.phase==='active' && s.acceptance?.version===s.artifact && s.acceptance?.approved;
export function summary(s) {
  const done = Object.values(s.tasks).filter(x=>x==='done').length;
  return {done,total:taskIds.length,percent:Math.round(done/taskIds.length*100), phase:s.phase==='discovery'?'相談中':s.phase==='active'?'進行中':'完了'};
}
export function nextAction(s) {
  if (s.phase==='completed') return s.reflection?{view:'review',label:'振り返り結果を確認',detail:'デモの完了記録と振り返りを確認できます。'}:{view:'review',label:'振り返りを記録する',detail:'今回の業務で学んだ点を選択しましょう。'};
  if (s.phase==='discovery') {
    if (s.plan) return {view:'chat',panel:'details',label:'開始を確定する',detail:'試用の開始承認がそろいました。'};
    if (canPlan(s)) return {view:'chat',panel:'details',label:'開始案を提出する',detail:'確認した依頼内容を開始案にまとめます。'};
    return {view:'chat',actor:hasQuestion(s,'source')&&hasQuestion(s,'scope')?'manager':'accounting',label:'依頼者と相談する',detail:'資料・集計対象・納期を確認しましょう。'};
  }
  if (!s.artifact) return {view:'work',label:'成果物を準備する',detail:'架空の売上集計サンプルを確認し、提出候補にできます。'};
  if (!latestReview(s) || latestReview(s).version!==s.artifact) return {view:'review',label:'レビューを依頼する',detail:'現在の成果物版を指定して提出します。'};
  if (latestReview(s).status==='question') return {view:'review',label:'レビュー質問に回答する',detail:'検証の考え方を説明してみましょう。'};
  if (latestReview(s).status==='changes') return {view:'work',label:'修正版を準備する',detail:'指摘を踏まえた次の版を準備してみましょう。'};
  if (!s.acceptance) return {view:'review',label:'業務受入を依頼する',detail:'承認済みの版を対象として納品します。'};
  return {view:'review',label:'完了を確定する',detail:'受入と完了承認がそろった版を確認してください。'};
}
export function step(state,event) {
  const s=structuredClone(state); const e=event;
  switch(e.type) {
    case 'ask': {
      const q=QUESTIONS.find(q=>q.id===e.id);
      require(q && !hasQuestion(s,q.id) && s.phase!=='completed','選択できる質問ではありません。');
      s.asked.push(q.id);reply(s,q.actor,q.label,'you');reply(s,q.actor,q.reply);
      note(s,q.label,q.actor);break;
    }
    case 'plan': {
      require(s.phase==='discovery'&&!s.plan&&canPlan(s),'依頼内容・資料・納期を先に確認してください。');
      s.plan={version:1,approvals:['accounting','manager']};
      reply(s,'accounting','はい、店舗ごとの売上が確認できれば大丈夫です。よろしくお願いします。');
      reply(s,'manager','認識は合っています。この範囲で進めましょう。');
      note(s,'開始案 v1 の試用承認がそろいました','system');break;
    }
    case 'start': {
      require(s.phase==='discovery'&&s.plan?.approvals.length===2,'開始案の確認が必要です。');
      s.phase='active';note(s,'開始を確定しました。タスクが利用できます。','system');break;
    }
    case 'task': {
      require(s.phase==='active'&&taskIds.includes(e.id)&&TASK_TRANSITIONS[s.tasks[e.id]].includes(e.status),'変更できないタスク状態です。');
      s.tasks[e.id]=e.status;break;
    }
    case 'deadline-draft': {
      require(s.phase==='active'&&!s.deadlineDraft&&[1,2].includes(e.days)&&['検証時間の確保','依頼範囲の再確認'].includes(e.reason),'納期変更案を作れません。');
      s.deadlineDraft={from:s.due,to:s.due+e.days,reason:e.reason};break;
    }
    case 'deadline-cancel': {
      require(s.deadlineDraft,'変更案がありません。');s.deadlineDraft=null;break;
    }
    case 'deadline-confirm': {
      require(s.phase==='active'&&s.deadlineDraft&&s.deadlineDraft.from===s.due,'有効な変更案がありません。');
      s.deadlineHistory.push({...s.deadlineDraft,approvals:['accounting','manager']});s.due=s.deadlineDraft.to;s.deadlineDraft=null;
      note(s,'納期変更の試用承認・反映 Day '+s.due,'system');reply(s,'manager','了解しました。'+s.due+'日目を目安に進めましょう。');break;
    }
    case 'artifact': {
      require(s.phase==='active'&&(!s.artifact||latestReview(s)?.status==='changes')&&!s.acceptance,'成果物を更新できません。');
      s.artifact++;note(s,'サンプル成果物 v'+s.artifact+' を準備','system');break;
    }
    case 'review-submit': {
      require(s.phase==='active'&&s.artifact>0&&!s.reviews.some(r=>r.version===s.artifact),'現在の版は提出できません。');
      s.reviews.push({version:s.artifact,status:'question',answer:null});
      note(s,'v'+s.artifact+' のレビュー質問が届きました','system');break;
    }
    case 'review-answer': {
      const r=latestReview(s);
      require(s.phase==='active'&&r?.status==='question'&&r.version===s.artifact&&['result-only','evidence'].includes(e.answer),'回答するレビューがありません。');
      r.answer=e.answer;r.status=e.answer==='evidence'?'approved':'changes';
      note(s,'v'+r.version+(r.status==='approved'?' は試用承認':' に差し戻し'),'system');break;
    }
    case 'accept': {
      require(canRequestAcceptance(s),'最新の版の試用レビューが必要です。');
      s.acceptance={version:s.artifact,approved:true,actors:['accounting','manager']};
      reply(s,'accounting','店舗ごとの合計が確認できました。これなら集計が楽になりそうです。ありがとうございます！');
      reply(s,'manager','経理の確認も取れました。お疲れさまでした。');
      note(s,'v'+s.artifact+' の試用受入・完了承認がそろいました','system');break;
    }
    case 'complete': {
      require(canComplete(s),'対象版の受入と完了承認が必要です。');
      s.phase='completed';note(s,'業務完了を確定しました','system');break;
    }
    case 'reflect': {
      require(s.phase==='completed'&&!s.reflection&&['requirements','verification','communication'].includes(e.focus),'振り返りを記録できません。');
      s.reflection=e.focus;note(s,'振り返りを記録しました','system');break;
    }
    default: throw new Error('未対応の操作です。');
  }
  return s;
}
