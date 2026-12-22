// デモ専用の業務アダプター。架空データだけをメモリー内で処理。
const attendance=[
  {workDate:'2026-11-02',status:'出勤'},{workDate:'2026-11-06',status:'出勤'},{workDate:'2026-11-13',status:'出勤'}
];
const orders=[{orderId:'ORD-101',sku:'DEMO-LAMP',quantity:2},{orderId:'ORD-102',sku:'DEMO-TRAY',quantity:4},{orderId:'ORD-103',sku:'DEMO-CHAIR',quantity:1}];
const stock=[{sku:'DEMO-LAMP',available:8},{sku:'DEMO-TRAY',available:0},{sku:'DEMO-CHAIR',available:3}];
const copy=structuredClone;
const validDate=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export const newDatabase=()=>({requests:[],sequence:0,eventLog:[]});
const names={employee:'デモA',reviewer:'デモB'};
const isReviewer=role=>{if(role!=='reviewer')throw Error('この業務は承認担当のみ利用できます。');};
function pending(db,role){isReviewer(role);return db.requests.filter(r=>r.status==='submitted'&&r.role==='employee');}
function append(db,role,dates,source='user'){
  if(!validDate(dates.startDate)||!validDate(dates.endDate)||dates.startDate>dates.endDate)throw Error('開始日と終了日を確認してください。');
  const r={requestId:'DEMO-'+String(++db.sequence).padStart(3,'0'),role,applicant:names[role],startDate:dates.startDate,endDate:dates.endDate,status:'submitted',version:1};
  db.requests.push(r);db.eventLog.push({type:'leave.submitted',requestId:r.requestId,source});
  return {message:r.requestId+' の架空の休暇申請を受け付けました。',record:copy(r)};
}
export const queries={
  status:(db,role)=>db.requests.filter(r=>role==='reviewer'||r.role===role).map(r=>({title:r.requestId+' · 休暇申請',status:r.status==='submitted'?'承認待ち':'承認済み',detail:r.startDate+' 〜 '+r.endDate})),
  attendance:(_db,_role)=>copy(attendance),
  exceptions:(_db,role)=>{isReviewer(role);return [{workDate:'2026-11-05',status:'打刻漏れ'}];},
  pending:(db,role)=>copy(pending(db,role)),
  approvalDetail:(db,role,values)=>{const r=pending(db,role).find(r=>r.requestId===values.requestId);return r?[{...r,status:'承認待ち'}]:[];},
  orders:(_db,role)=>{isReviewer(role);return copy(orders);},
  inventory:(_db,role,values)=>{isReviewer(role);if(!stock.some(r=>r.sku===values.sku))throw Error('商品コードを選択してください。');return copy(stock.filter(r=>r.sku===values.sku));}
};
export const commands={
  submitLeave:{validate:(_db,_role,values)=>{if(!validDate(values.startDate)||!validDate(values.endDate)||values.startDate>values.endDate)throw Error('開始日と終了日を確認してください。');return {startDate:values.startDate,endDate:values.endDate};},
   run:(db,role,values)=>append(db,role,values)},
  approveLeave:{validate:(db,role,values)=>{const r=pending(db,role).find(r=>r.requestId===values.requestId);if(!r||r.version!==Number(values.expectedVersion))throw Error('対象の状態が変わりました。承認待ち一覧から選び直してください。');return {requestId:r.requestId,expectedVersion:r.version};},
   run:(db,role,values)=>{const checked=commands.approveLeave.validate(db,role,values),r=db.requests.find(r=>r.requestId===checked.requestId);r.status='approved';r.version++;db.eventLog.push({type:'leave.approved',requestId:r.requestId,source:'user'});return {message:r.requestId+' の模擬承認が完了しました。',record:copy(r)};}}
};
// 開発者が登録する架空イベント。実際の外部通信は行わない。
export const events={
  'leave.received':db=>append(db,'employee',{startDate:'2026-11-16',endDate:'2026-11-16'},'demo-event')
};
