// Independent synthetic portfolio demo — no network, persistence, or real account data.
export const TODAY='2026-12-23', MONTH='2026-12';
export const CATEGORIES=[
 {id:'housing',name:'住居',limit:85000,color:'#486a56'},
 {id:'food',name:'食費',limit:45000,color:'#789779'},
 {id:'utilities',name:'光熱・通信',limit:23000,color:'#bd9566'},
 {id:'transport',name:'交通',limit:15000,color:'#8a9baa'},
 {id:'daily',name:'日用品',limit:20000,color:'#a6b5a1'},
 {id:'leisure',name:'趣味・交際',limit:25000,color:'#bd887a'},
 {id:'other',name:'その他',limit:27000,color:'#9a8f9e'}
];
export const PLANS=[
 {id:'compact',name:'コンパクトな書斎',description:'机を小さくして、読書と学習の場所を整える。',items:[{id:'desk',name:'コンパクトデスク',cost:24000},{id:'chair',name:'ワークチェア',cost:32000},{id:'shelf',name:'本棚',cost:18000}]},
 {id:'wide',name:'ゆとりのある書斎',description:'広い机を使い、作業と学習の両方に対応する。',items:[{id:'desk',name:'ワイドデスク',cost:48000},{id:'chair',name:'ワークチェア',cost:32000},{id:'shelf',name:'本棚',cost:18000}]},
 {id:'unquoted',name:'収納を充実させる書斎',description:'追加の収納家具は価格未確認。',items:[{id:'desk',name:'コンパクトデスク',cost:24000},{id:'chair',name:'ワークチェア',cost:32000},{id:'shelf',name:'大型収納棚',cost:null}]}
];
export const planSummary=p=>({known:p.items.reduce((sum,x)=>sum+(x.cost??0),0),unknown:p.items.filter(x=>x.cost===null).length});
const ID=(prefix,s)=>prefix+'-'+s.serial++;
export function initialState(){
 return {serial:100,income:280000,budget:Object.fromEntries(CATEGORIES.map(c=>[c.id,c.limit])),
  contributions:[],goals:[{id:'room',name:'理想の書斎をつくる',description:'読書と学習に集中できる空間',target:74000,saved:55000,monthly:25000,deadline:'2027-02-28',plan:null},
    {id:'trip',name:'春の旅行',description:'2泊3日の国内旅行',target:120000,saved:45000,monthly:15000,deadline:'2027-04-30',plan:null},
    {id:'study',name:'学習環境を整える',description:'教材と講座の購入',target:30000,saved:12000,monthly:0,deadline:'2027-03-31',plan:null}],
  expenses:[
   {id:'e1',date:'2026-12-01',name:'家賃',category:'housing',amount:85000,source:'budget'},
   {id:'e2',date:'2026-12-07',name:'食料品',category:'food',amount:12400,source:'budget'},
   {id:'e3',date:'2026-12-14',name:'食料品・昼食',category:'food',amount:8900,source:'budget'},
   {id:'e4',date:'2026-12-22',name:'スーパー',category:'food',amount:5500,source:'budget'},
   {id:'e5',date:'2026-12-10',name:'電気・通信料金',category:'utilities',amount:14500,source:'budget'},
   {id:'e6',date:'2026-12-15',name:'交通費',category:'transport',amount:8100,source:'budget'},
   {id:'e7',date:'2026-12-18',name:'生活用品',category:'daily',amount:9600,source:'budget'},
   {id:'e8',date:'2026-12-20',name:'友人と食事・書籍',category:'leisure',amount:7400,source:'budget'},
   {id:'e9',date:'2026-12-21',name:'雑費',category:'other',amount:4500,source:'budget'}],
  tasks:[{id:'t1',title:'今月の支出を振り返る',date:TODAY,status:'doing',goal:null},
   {id:'t2',title:'部屋の寸法を測る',date:TODAY,status:'todo',goal:'room'},
   {id:'t3',title:'旅行先と宿を調べる',date:'2026-12-25',status:'todo',goal:'trip'},
   {id:'t4',title:'読みたい教材を整理する',date:'2026-12-26',status:'done',goal:'study'},
   {id:'t5',title:'来月の予算を見直す',date:'2026-12-28',status:'todo',goal:null}],
  wishes:[{id:'w1',name:'学習用の参考書',cost:4200,goal:'study',status:'planned',plan:null},
   {id:'w2',name:'旅行用の小型バッグ',cost:7800,goal:'trip',status:'planned',plan:null}],
  events:[{id:'c1',title:'生活費の見直し',date:TODAY,time:'19:00',task:'t1'},
   {id:'c2',title:'旅行先を比較',date:'2026-12-25',time:'20:00',task:'t3'}],
  activity:[{text:'12月の生活費予算を設定',at:'12/01'},{text:'書斎づくりの目標を登録',at:'12/15'}]};
}
const require=(condition,message)=>{if(!condition)throw Error(message)};
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000000;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const name=v=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=60;
export const contributed=(s,id)=>s.contributions.filter(x=>x.goal===id&&x.month===MONTH).reduce((n,x)=>n+x.amount,0);
export const reserve=s=>s.goals.reduce((n,g)=>n+g.monthly,0);
export const spending=s=>s.expenses.filter(e=>e.source==='budget'&&e.date.startsWith(MONTH)).reduce((n,e)=>n+e.amount,0);
export const allowance=s=>s.income-reserve(s);
export const categorySpent=(s,id)=>s.expenses.filter(e=>e.category===id&&e.source==='budget'&&e.date.startsWith(MONTH)).reduce((n,e)=>n+e.amount,0);
export const goalPaid=(s,id)=>s.expenses.filter(e=>e.source==='goal'&&e.goal===id).reduce((n,e)=>n+e.amount,0);
export function goalStatus(s,g){const paid=goalPaid(s,g.id),remaining=Math.max(0,g.target-paid),gap=Math.max(0,remaining-g.saved);return {paid,remaining,gap,ratio:g.target?Math.min(100,Math.round((g.saved+paid)/g.target*100)):0,months:gap===0?0:g.monthly?Math.ceil(gap/g.monthly):null}}
export const budgetTotal=s=>Object.values(s.budget).reduce((n,x)=>n+x,0);
function log(s,text){s.activity.unshift({text,at:'12/23'});}
export function apply(state,event){
 const s=structuredClone(state),e=event;
 const goal=id=>s.goals.find(g=>g.id===id);
 switch(e.type){
  case 'expense':{
   require(name(e.name)&&amount(e.amount)&&e.amount>0&&date(e.date)&&e.date.startsWith(MONTH)&&Object.hasOwn(s.budget,e.category),'名称・金額・12月の日付・分類を確認してください。');
   s.expenses.unshift({id:ID('e',s),name:e.name.trim(),amount:e.amount,date:e.date,category:e.category,source:'budget'});log(s,e.name+'の支出を記録');break;
  }
  case 'income':{
   require(amount(e.amount)&&e.amount>=reserve(s)+budgetTotal(s),'収入は積立予定と生活費予算の合計以上にしてください。');s.income=e.amount;log(s,'月の収入予定を更新');break;
  }
  case 'budget':{
   require(Object.hasOwn(s.budget,e.id)&&amount(e.amount),'予算額を確認してください。');
   require(budgetTotal(s)-s.budget[e.id]+e.amount<=allowance(s),'生活費に使える額を超えています。先に他の予算枠を調整してください。');s.budget[e.id]=e.amount;log(s,'予算枠を更新');break;
  }
  case 'goal':{
   require(name(e.name)&&amount(e.target)&&e.target>0&&date(e.date),'目標名・必要額・期日を確認してください。');
   s.goals.push({id:ID('g',s),name:e.name.trim(),description:'新しい生活目標',target:e.target,saved:0,monthly:0,deadline:e.date,plan:null});log(s,e.name+'を計画に追加');break;
  }
  case 'goal-monthly':{
   const g=goal(e.id);require(g&&amount(e.amount)&&e.amount>=contributed(s,e.id),'積立実績より少ない予定額にはできません。');
   require(reserve(s)-g.monthly+e.amount<=s.income,'収入を超える積立予定は設定できません。');
   require(budgetTotal(s)<=s.income-(reserve(s)-g.monthly+e.amount),'生活費予算の枠を先に調整してください。');g.monthly=e.amount;log(s,g.name+'の積立予定を更新');break;
  }
  case 'contribution':{
   const g=goal(e.id);require(g&&amount(e.amount)&&e.amount>0&&e.amount<=g.monthly-contributed(s,g.id),'今月の未記録の積立予定額以内で記録してください。');
   g.saved+=e.amount;s.contributions.push({id:ID('s',s),goal:g.id,amount:e.amount,month:MONTH});log(s,g.name+'の積立実績を記録');break;
  }
  case 'task':{
   require(name(e.title)&&date(e.date)&&(!e.goal||goal(e.goal)),'タスク名・日付を確認してください。');
   s.tasks.push({id:ID('t',s),title:e.title.trim(),date:e.date,status:'todo',goal:e.goal||null});log(s,'タスクを追加：'+e.title);break;
  }
  case 'task-status':{
   const t=s.tasks.find(t=>t.id===e.id);require(t&&['todo','doing','done'].includes(e.status),'タスク状態を確認してください。');t.status=e.status;break;
  }
  case 'event':{
   require(name(e.title)&&date(e.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)&&(!e.task||s.tasks.some(t=>t.id===e.task)),'予定名・日付・時刻を確認してください。');
   s.events.push({id:ID('c',s),title:e.title.trim(),date:e.date,time:e.time,task:e.task||null});log(s,'予定を追加：'+e.title);break;
  }
  case 'wish':{
   require(name(e.name)&&amount(e.cost)&&e.cost>0&&goal(e.goal),'品名・金額・目標を確認してください。');
   s.wishes.push({id:ID('w',s),name:e.name.trim(),cost:e.cost,goal:e.goal,status:'planned',plan:null});if(e.goal==='room'&&goal('room').plan)goal('room').target+=e.cost;log(s,e.name+'をWishlistに追加');break;
  }
  case 'import-plan':{
   const p=PLANS.find(p=>p.id===e.id),g=goal('room');require(p,'配置案を選択してください。');
   require(planSummary(p).unknown===0,'未見積の家具があるため、確定見積として取り込めません。');
   require(!s.wishes.some(w=>w.goal==='room'&&w.plan&&w.status==='purchased'),'購入済みの家具があるため、配置案の変更はできません。');
   require(g.plan!==p.id,'この配置案は取り込み済みです。');
   s.wishes=s.wishes.filter(w=>!(w.goal==='room'&&w.plan&&w.status==='planned'));
   for(const item of p.items)s.wishes.push({id:ID('w',s),name:item.name,cost:item.cost,goal:'room',status:'planned',plan:p.id});
   g.plan=p.id;g.target=planSummary(p).known+s.wishes.filter(w=>w.goal==='room'&&!w.plan).reduce((n,w)=>n+w.cost,0);
   if(!s.tasks.some(t=>t.id==='room-purchase'))s.tasks.push({id:'room-purchase',title:'採用した家具を購入する',date:'2027-01-31',status:'todo',goal:'room'});
   log(s,p.name+'の見積を生活計画に取り込み');break;
  }
  case 'purchase':{
   const w=s.wishes.find(w=>w.id===e.id),g=w&&goal(w.goal);require(w&&g&&w.status==='planned','購入候補を確認してください。');
   require(g.saved>=w.cost,'この目的の準備済み資金が不足しています。');
   g.saved-=w.cost;w.status='purchased';
   s.expenses.unshift({id:ID('e',s),name:w.name,amount:w.cost,date:TODAY,category:'other',source:'goal',goal:g.id,wish:w.id});
   if(g.plan&&s.wishes.filter(x=>x.goal===g.id&&x.plan===g.plan).every(x=>x.status==='purchased')){const t=s.tasks.find(t=>t.id==='room-purchase');if(t)t.status='done'}
   log(s,w.name+'の購入を記録');break;
  }
  default:throw Error('未対応の操作です。');
 }
 return s;
}
