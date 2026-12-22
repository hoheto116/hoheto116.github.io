// Standalone portfolio demonstration. No real identities, tokens, API, or storage.
const field = (key,label,type,semantic) => ({key,label,type,...(semantic ? {semantic} : {})});
export const features = Object.freeze([
  {id:'attendance.list',label:'勤怠一覧',kind:'query',roles:['employee','reviewer'],fields:[field('month','対象月','month')],columns:[field('workDate','勤務日','date','work.date'),field('status','勤務状況','text')]},
  {id:'leave.request',label:'有給休暇申請',kind:'command',roles:['employee','reviewer'],fields:[field('startDate','開始日','date','leave.date'),field('endDate','終了日','date','leave.date')],columns:[]},
  {id:'orders.list',label:'受注一覧',kind:'query',roles:['reviewer'],fields:[],columns:[field('orderId','受注番号','text'),field('sku','商品コード','text','product.sku'),field('quantity','注文数','integer')]},
  {id:'inventory.lookup',label:'在庫照会',kind:'query',roles:['reviewer'],fields:[{...field('sku','商品コード','text','product.sku'),options:['DEMO-LAMP','DEMO-TRAY','DEMO-CHAIR']}],columns:[field('sku','商品コード','text','product.sku'),field('available','引当可能数','integer')]}
]);
export const wires = Object.freeze([
  {id:'attendance.list:workDate>leave.request:startDate',source:'attendance.list',column:'workDate',target:'leave.request',field:'startDate',outputType:'date',inputType:'date',outputMeaning:'work.date',inputMeaning:'leave.date',mapping:'calendar-date'},
  {id:'orders.list:sku>inventory.lookup:sku',source:'orders.list',column:'sku',target:'inventory.lookup',field:'sku',outputType:'text',inputType:'text',outputMeaning:'product.sku',inputMeaning:'product.sku',mapping:'identity'}
]);
export const purposes = Object.freeze([
  {id:'attendance-to-leave',label:'勤怠から休暇を申請',description:'勤務日を確認し、開始日を候補として申請フォームへ渡す。',ids:['attendance.list','leave.request'],wire:wires[0].id},
  {id:'orders-to-inventory',label:'受注から在庫を確認',description:'受注の商品コードを受け取り、引当可能数を照会する。',ids:['orders.list','inventory.lookup'],wire:wires[1].id}
]);
const roles = ['employee','reviewer'];
export const catalog = role => {
  if(!roles.includes(role)) throw Error('不明なデモロール');
  return features.filter(f=>f.roles.includes(role));
};
export const allowedWires = role => {
  const ids = new Set(catalog(role).map(f=>f.id));
  return wires.filter(w=>ids.has(w.source)&&ids.has(w.target));
};
export const allowedPurposes = role => {
  const ids = new Set(catalog(role).map(f=>f.id));
  return purposes.filter(p=>p.ids.every(id=>ids.has(id))&&allowedWires(role).some(w=>w.id===p.wire));
};
const shape = (obj,keys) => obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
export function validateLayout(role,layout) {
  if(!shape(layout,['version','slots','connections'])||layout.version!==1||!shape(layout.slots,['main','lowFrequency'])||
    ![layout.slots.main,layout.slots.lowFrequency,layout.connections].every(Array.isArray)) throw Error('構成が不正です');
  const all=[...layout.slots.main,...layout.slots.lowFrequency], permitted=catalog(role).map(f=>f.id), allowed=allowedWires(role).map(w=>w.id);
  if(all.length!==permitted.length||new Set(all).size!==all.length||all.some(id=>!permitted.includes(id))||
    new Set(layout.connections).size!==layout.connections.length||layout.connections.some(id=>!allowed.includes(id))) throw Error('未登録または利用できない機能・接続です');
  return structuredClone(layout);
}
export function defaultLayout(role) {
  const ids=catalog(role).map(f=>f.id);
  return {version:1,slots:{main:ids,lowFrequency:[]},connections:allowedWires(role).map(w=>w.id)};
}
export function propose(role,layout,id) {
  const initial=validateLayout(role,layout), purpose=allowedPurposes(role).find(p=>p.id===id);
  if(!purpose) throw Error('このロールでは目的を利用できません');
  const main=[...purpose.ids], other=[...initial.slots.main,...initial.slots.lowFrequency].filter(id=>!main.includes(id));
  const connections=allowedWires(role).filter(w=>initial.connections.includes(w.id)||w.id===purpose.wire).map(w=>w.id);
  return validateLayout(role,{version:1,slots:{main,lowFrequency:other},connections});
}
export function move(role,layout,id,destination,offset=0) {
  const next=validateLayout(role,layout), from=Object.keys(next.slots).find(slot=>next.slots[slot].includes(id));
  if(!from||!Object.hasOwn(next.slots,destination)) throw Error('配置先が不正です');
  const index=next.slots[from].indexOf(id);
  if(from===destination) {
    const position=index+offset;
    if(!Number.isInteger(offset)||position<0||position>=next.slots[from].length) return next;
    next.slots[from].splice(index,1);next.slots[from].splice(position,0,id);
  } else {next.slots[from].splice(index,1);next.slots[destination].push(id);}
  return validateLayout(role,next);
}
export function setConnection(role,layout,id,enabled) {
  const next=validateLayout(role,layout);
  if(!allowedWires(role).some(w=>w.id===id)) throw Error('未登録の接続');
  next.connections=allowedWires(role).filter(w=>w.id===id?enabled:next.connections.includes(w.id)).map(w=>w.id);
  return validateLayout(role,next);
}
const attendance = [
  {workDate:'2026-11-02',status:'出勤'},{workDate:'2026-11-06',status:'遅刻'},{workDate:'2026-11-13',status:'出勤'}
];
const orders = [
  {orderId:'ORD-101',sku:'DEMO-LAMP',quantity:2},{orderId:'ORD-102',sku:'DEMO-TRAY',quantity:4},{orderId:'ORD-103',sku:'DEMO-CHAIR',quantity:1}
];
const stock = [{sku:'DEMO-LAMP',available:8},{sku:'DEMO-TRAY',available:0},{sku:'DEMO-CHAIR',available:3}];
export const skuOptions=stock.map(row=>row.sku);
export function query(role,id,input={}) {
  if(!catalog(role).some(f=>f.id===id&&f.kind==='query')) throw Error('この機能は利用できません');
  if(id==='attendance.list') {
    if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(input.month??'')) throw Error('対象月を選んでください');
    return structuredClone(attendance.filter(row=>row.workDate.startsWith(input.month)));
  }
  if(id==='orders.list') return structuredClone(orders);
  if(id==='inventory.lookup') {
    if(!skuOptions.includes(input.sku)) throw Error('商品コードを選んでください');
    return structuredClone(stock.filter(row=>row.sku===input.sku));
  }
  throw Error('未知の照会');
}
export function makeCandidate(role,layout,source,row) {
  const checked=validateLayout(role,layout);
  const wire=allowedWires(role).find(w=>checked.connections.includes(w.id)&&w.source===source);
  if(!wire) return null;
  const known=source==='attendance.list'?attendance:source==='orders.list'?orders:[];
  if(!known.some(item=>Object.keys(item).every(key=>item[key]===row?.[key]))) throw Error('未登録データ');
  return {wireId:wire.id,target:wire.target,field:wire.field,value:row[wire.column]};
}
export function adoptCandidate(role,layout,candidate) {
  const checked=validateLayout(role,layout);
  const w=allowedWires(role).find(w=>w.id===candidate?.wireId&&checked.connections.includes(w.id));
  if(!w||w.target!==candidate.target||w.field!==candidate.field) throw Error('利用できない接続候補');
  const valid=w.source==='attendance.list'?attendance.some(r=>r.workDate===candidate.value):skuOptions.includes(candidate.value);
  if(!valid) throw Error('候補値が不正です');
  return {target:w.target,field:w.field,value:candidate.value};
}
const validDate=value=>typeof value==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function reviewLeave(role,values) {
  if(!catalog(role).some(f=>f.id==='leave.request')) throw Error('利用できない申請');
  if(!validDate(values.startDate)||!validDate(values.endDate)||values.startDate>values.endDate) throw Error('開始日と終了日を確認してください');
  return {startDate:values.startDate,endDate:values.endDate};
}
export function confirmLeave(role,review,values,existing) {
  const checked=reviewLeave(role,values);
  if(!review||review.startDate!==checked.startDate||review.endDate!==checked.endDate) throw Error('申請内容を再確認してください');
  return [...existing,{id:'DEMO-'+String(existing.length+1).padStart(3,'0'),...checked,status:'申請済み（模擬）'}];
}
