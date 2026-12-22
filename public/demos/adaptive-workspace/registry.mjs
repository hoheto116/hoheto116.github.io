// 公開デモ専用の架空の業務機能定義。ページ単位のテンプレートは持たない。
// 各部品が型・意味・役割・操作・接続を宣言し、汎用構成器が解決する。
const all=['employee','reviewer'], reviewers=['reviewer'];
const field=(key,label,type,semantic,extra={})=>({key,label,type,semantic,...extra});
export const components=[
  {id:'work.status',label:'業務の状況',kind:'table',roles:all,query:'status',home:true,order:1,
   terms:['状況','今日やること','申請の履歴','進捗'],columns:[field('title','業務','text','work.title'),field('status','状態','status','work.status'),field('detail','内容','text','work.detail')]},
  {id:'attendance.list',label:'勤怠一覧',kind:'table',roles:all,query:'attendance',order:10,
   terms:['勤怠','勤務実績','勤務日','出勤日'],columns:[field('workDate','勤務日','date','work.date'),field('status','勤務状況','status','attendance.status')],
   rowActions:[{label:'この日を申請候補に',target:'leave.request',bindings:{startDate:'workDate'},mapping:'calendar-date'}]},
  {id:'leave.request',label:'有給休暇申請',kind:'form',roles:all,command:'submitLeave',order:20,
   terms:['休み','休暇','有給','年休'],fields:[field('startDate','開始日','date','leave.date'),field('endDate','終了日','date','leave.date')],
   actionLabel:'申請内容を確認',confirmLabel:'架空の申請を確定',success:{target:'work.status'}},
  {id:'leave.pending',label:'承認待ちの休暇申請',kind:'table',roles:reviewers,query:'pending',order:5,
   terms:['未処理','承認待ち','承認する','決裁'],required:{query:'pending',condition:'nonempty'},
   columns:[field('requestId','申請ID','text','leave.id'),field('applicant','申請者','text','actor.name'),field('startDate','開始日','date','leave.date'),field('endDate','終了日','date','leave.date'),field('version','版','integer','leave.version',{hidden:true})],
   rowActions:[{label:'承認を開く',target:'leave.approve',bindings:{requestId:'requestId',expectedVersion:'version'},mapping:'identity'}]},
  {id:'leave.approve',label:'休暇申請の承認',kind:'form',roles:reviewers,command:'approveLeave',order:8,
   terms:[],fields:[field('requestId','申請ID','text','leave.id',{readonly:true}),field('expectedVersion','確認時の版','integer','leave.version',{readonly:true})],
   contextQuery:'approvalDetail',contextColumns:[field('applicant','申請者','text','actor.name'),field('startDate','開始日','date','leave.date'),field('endDate','終了日','date','leave.date'),field('status','現在の状態','status','leave.status')],
   actionLabel:'承認内容を確認',confirmLabel:'架空の承認を確定',
   success:{target:'leave.pending',when:{query:'pending',condition:'nonempty'},fallback:'work.status'}},
  {id:'orders.list',label:'受注一覧',kind:'table',roles:reviewers,query:'orders',order:30,
   terms:['受注','注文','注文履歴','オーダー'],columns:[field('orderId','受注番号','text','order.id'),field('sku','商品コード','text','product.sku'),field('quantity','注文数','integer','order.quantity')],
   rowActions:[{label:'在庫を確認',target:'inventory.lookup',bindings:{sku:'sku'},mapping:'identity'}]},
  {id:'inventory.lookup',label:'在庫照会',kind:'query',roles:reviewers,query:'inventory',order:40,
   terms:['在庫','商品コード','引当可能数','棚の残数'],
   fields:[field('sku','商品コード','text','product.sku',{options:['DEMO-LAMP','DEMO-TRAY','DEMO-CHAIR']})],columns:[field('sku','商品コード','text','product.sku'),field('available','引当可能数','integer','inventory.available')],actionLabel:'在庫を照会'}
];
// 後付け可能な登録例：既存の接続先と型・意味を共有するため、ページの追加は不要。
export const optionalComponents=[
  {id:'attendance.exceptions',label:'勤怠例外一覧',kind:'table',roles:reviewers,query:'exceptions',order:11,
   terms:['打刻漏れ','遅刻','勤怠例外'],columns:[field('workDate','勤務日','date','work.date'),field('status','勤務状況','status','attendance.status')],
   rowActions:[{label:'この日を申請候補に',target:'leave.request',bindings:{startDate:'workDate'},mapping:'calendar-date'}]}
];
export const componentType={table:'一覧',form:'フォーム',query:'照会'};
export const roles=[{id:'employee',label:'従業員・デモA'},{id:'reviewer',label:'承認担当・デモB'}];
export const suggestions=[
  {label:'今日やること',text:'今日やること',roles:all},
  {label:'休みを取りたい',text:'休みを取りたい',roles:all},
  {label:'承認待ちを確認',text:'承認待ちを確認',roles:reviewers},
  {label:'受注から在庫を確認',text:'受注から在庫を確認',roles:reviewers}
];
