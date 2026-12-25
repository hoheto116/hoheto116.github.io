// Standalone portfolio demonstration. All texts below are fictional.
export const documents = [
 {id:'DOC-01',title:'緊急購買の手続き',group:'調達',revision:'サンプル v2',text:'緊急購買では、通常の見積もり期間を短縮できます。\n第1条　申請者は購買の理由と必要な納期を明記します。\n第2条　購買担当者が申請内容と予算を確認し、責任者の承認を受けます。\n第3条　納品後は受領記録を保存します。'},
 {id:'DOC-02',title:'見積もり比較の手引き',group:'調達',revision:'サンプル v1',text:'発注前に複数の候補を比較します。\n価格、納期、保守条件を記録し、選定理由を添付します。\n緊急購買の場合は期限短縮の理由を記載します。'},
 {id:'DOC-03',title:'外部共有のルール',group:'情報管理',revision:'サンプル v3',text:'外部共有を行う前に資料の公開範囲を確認します。\n第三者に渡す文書は、共有目的と承認記録を残します。\n共有後は期限に合わせてアクセス権を見直します。'},
 {id:'DOC-04',title:'保管と廃棄のガイド',group:'情報管理',revision:'サンプル v1',text:'文書の保管期間は資料の種類に応じて設定します。\n期限終了後は対象を確認し、責任者の承認を受けて廃棄します。'},
 {id:'DOC-05',title:'月次精算の確認手順',group:'経理',revision:'サンプル v2',text:'月次精算時には申請額と支払額を照合します。\n発注先と納品記録が一致するか確認します。\n差異がある場合は購買担当者へ確認してください。'},
 {id:'DOC-06',title:'予算超過時の処理',group:'経理',revision:'サンプル v1',text:'予算を超える支出が必要な場合は追加予算の申請を行います。\n理由、金額、影響範囲を記載し、予算管理者の承認を受けます。'},
 {id:'DOC-07',title:'新規利用者の登録',group:'IT運用',revision:'サンプル v1',text:'利用者の登録申請を受け付けます。\n担当者は所属、権限の範囲と利用期限を確認します。\n承認後にアカウントを発行します。'},
 {id:'DOC-08',title:'サービス停止時の連絡',group:'IT運用',revision:'サンプル v2',text:'サービス停止を検知した場合は影響範囲を確認します。\n担当者は復旧状況を記録し、関係者へ連絡します。'},
 {id:'DOC-09',title:'監査資料の準備',group:'監査',revision:'サンプル v1',text:'監査の対象期間と確認項目を整理します。\n購買の承認記録、納品記録、月次精算の資料を確認します。\n原文の参照箇所を記録し、確認結果をまとめます。'},
 {id:'DOC-10',title:'内部確認の記録',group:'監査',revision:'サンプル v2',text:'確認結果には対象文書の版と該当箇所を記録します。\n修正が必要な場合は担当者に通知し、対応結果を確認します。'}
];
export const groups = [...new Set(documents.map(d=>d.group))];
const norm=s=>s.normalize('NFKC').toLocaleLowerCase('ja');
export function search(query,group=''){
 const terms=[...new Set(norm(query.trim()).split(/\s+/u).filter(Boolean))];
 return documents.filter(d=>!group||d.group===group).map(d=>{
  const lines=d.text.split('\n');const title=norm(d.title);
  const score=terms.reduce((sum,t)=>sum+(title.includes(t)?4:0)+lines.reduce((n,line)=>n+(norm(line).includes(t)?1:0),0),0);
  const line=lines.findIndex(l=>terms.some(t=>norm(l).includes(t)));
  return {...d,score,line};
 }).filter(d=>!terms.length||d.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
export function related(doc) {
 return groups.filter(g=>g!==doc.group && documents.some(d=>d.group===g && ['承認','購買','記録','納品','予算','権限'].some(t=>doc.text.includes(t)&&d.text.includes(t))));
}
