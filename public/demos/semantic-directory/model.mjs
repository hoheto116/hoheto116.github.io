// Independent, synthetic browser concept demo. No model, server, real files or persistent storage.
export const categories = [
 {id:'procurement',name:'調達・契約',short:'調達',color:'#506fa9',terms:['購買','見積','発注','委託','契約','納品']},
 {id:'privacy',name:'情報管理',short:'情報管理',color:'#188173',terms:['個人情報','データ持ち出し','外部共有','機密','暗号化','保管']},
 {id:'audit',name:'監査・統制',short:'監査',color:'#966b32',terms:['監査','承認記録','証跡','内部統制','例外承認','改版']},
 {id:'finance',name:'経理・予算',short:'経理',color:'#8170aa',terms:['予算','精算','支払','請求','経理']},
 {id:'operations',name:'IT運用',short:'IT運用',color:'#537d91',terms:['アクセス権','アカウント','障害','復旧','運用','認証']},
 {id:'people',name:'人事・総務',short:'人事',color:'#a36b7d',terms:['入社','退職','研修','人事','社内規程']}
];
export const documents = [
 {id:'D01',title:'外部委託の個人情報取扱手順',folder:'共有/調達/2025',file:'外部委託の個人情報取扱手順.txt',version:'v3',text:'外部委託先に個人情報を含むデータを持ち出す場合の手順を定める。\n第1条　委託契約の秘密保持条項と利用目的を確認する。\n第2条　データ持ち出しには情報管理担当への事前申請が必要。暗号化し、承認記録を保存する。\n第3条　作業完了後は委託先の削除証跡を受領し、監査に備える。'},
 {id:'D02',title:'緊急購買の手続き',folder:'共有/調達/2024',file:'緊急購買の手続き.txt',version:'v2',text:'緊急購買では通常の見積期間を短縮できる。\n申請者は購買理由と納期、予算を明記する。\n例外承認を得て発注し、納品後に承認記録を保存する。'},
 {id:'D03',title:'見積もり比較の手引き',folder:'共有/調達/2024',file:'見積もり比較の手引き.txt',version:'v1',text:'発注前に複数の見積を比較する。\n価格、納期、保守条件を記録し、選定理由を添付する。\n緊急購買の場合は期間短縮の理由を記載する。'},
 {id:'D04',title:'外部共有のルール',folder:'共有/情報システム/規程',file:'外部共有のルール.txt',version:'v3',text:'外部共有を行う前に文書の機密区分を確認する。\n第三者に渡す文書は共有目的を明記し、承認記録を残す。\n共有期限に合わせてアクセス権を見直す。'},
 {id:'D05',title:'月次精算の確認手順',folder:'共有/経理/2025',file:'月次精算の確認手順.txt',version:'v2',text:'月次精算時は申請額と支払額を照合する。\n発注先の請求と納品記録が一致するか確認する。\n差異がある場合は経理担当者へ報告する。'},
 {id:'D06',title:'予算超過時の処理',folder:'共有/経理/2025',file:'予算超過時の処理.txt',version:'v1',text:'予算を超える支出は追加予算の申請を行う。\n理由、金額、影響範囲を記載し、例外承認を受ける。'},
 {id:'D07',title:'新規利用者の登録',folder:'共有/情報システム/運用',file:'新規利用者の登録.txt',version:'v1',text:'新入社員の入社時にアカウント登録申請を受け付ける。\n所属、アクセス権、利用期限を確認する。\n認証設定後に利用者へ連絡する。'},
 {id:'D08',title:'サービス停止時の連絡',folder:'共有/情報システム/運用',file:'サービス停止時の連絡.txt',version:'v2',text:'サービス障害を検知した場合は影響範囲を確かめる。\n運用担当は復旧状況を記録し関係者へ連絡する。'},
 {id:'D09',title:'委託先監査チェックリスト',folder:'共有/監査/2025',file:'委託先監査チェックリスト.txt',version:'v1',text:'委託先の監査では契約、承認記録、納品記録を確認する。\n個人情報が目的外利用されていないか削除証跡を確認する。\n指摘事項と改善期限を記録する。'},
 {id:'D10',title:'退職時の権限返却',folder:'共有/人事/手続き',file:'退職時の権限返却.txt',version:'v2',text:'退職日までに人事担当が利用中のアカウントを確認する。\n機密文書の返却とアクセス権の停止を行う。\n担当者間で処理完了を確認する。'},
 {id:'D11',title:'情報セキュリティ研修',folder:'共有/人事/研修',file:'情報セキュリティ研修.txt',version:'v1',text:'入社時の研修で個人情報、機密区分、外部共有の基本を学ぶ。\n理解度確認を実施し、研修結果を人事で保管する。'},
 {id:'D12',title:'文書の版管理と監査証跡',folder:'共有/監査/2025',file:'文書の版管理と監査証跡.txt',version:'v1',text:'監査対象の社内規程は改版前後の差分を残す。\n承認記録と原本の参照箇所を確認し、証跡を保管する。'}
];
export const byId = Object.fromEntries(documents.map(d=>[d.id,d]));
export const catById = Object.fromEntries(categories.map(c=>[c.id,c]));
const norm = s=>s.normalize('NFKC').toLowerCase();
export const folders = [...new Set(documents.map(d=>d.folder))].sort();
export function classify(doc) {
 const text=norm(doc.title+'\n'+doc.text);
 return categories.flatMap(c=>{const reasons=c.terms.filter(t=>text.includes(norm(t)));return reasons.length?[{id:c.id,reasons}]:[];});
}
export const initialMemberships = Object.fromEntries(documents.map(d=>[d.id,classify(d).map(c=>c.id)]));
export const getMemberships = (docId,changes={}) => changes[docId]??initialMemberships[docId]??[];
export function inCategory(category,changes={}){return documents.filter(d=>!category||getMemberships(d.id,changes).includes(category));}

// A deliberately limited, deterministic synonym dictionary; not an Embedding or an AI model.
const concepts = [
 ['委託','外部委託','委託先','業者','取引先','外注'],
 ['データ持ち出し','持ち出し','持出','外部共有','第三者に渡','情報提供','データを渡'],
 ['個人情報','個人データ','機密','機微情報'],
 ['承認','申請','許可','認可','事前申請','例外承認','承認記録'],
 ['購買','購入','発注','買い物','見積'],
 ['精算','支払','請求','経理'],
 ['認証','ログイン','アカウント','アクセス権','権限'],
 ['退職','離職','入社'],
 ['監査','証跡','チェックリスト','内部統制'],
 ['障害','停止','復旧']
];
function signals(text){const n=norm(text);return concepts.map((list,i)=>list.some(t=>n.includes(norm(t)))?i:null).filter(x=>x!==null);}
function queryTerms(q){const n=norm(q.trim());return [...new Set(n.split(/[\s、。？！?！・]+/u).filter(Boolean))];}
function scores(doc,query){
 const terms=queryTerms(query), cues=signals(query);
 const rows=doc.text.split('\n');const rowScores=rows.map(row=>{
   const n=norm(row);const literal=terms.reduce((a,t)=>a+(n.includes(t)?8:0),0);
   const concept=signals(row).filter(x=>cues.includes(x)).length;
   return literal+concept*2;
 });
 const title=norm(doc.title),titleScore=terms.reduce((a,t)=>a+(title.includes(t)?12:0),0);
 const all=signals(doc.title+'\n'+doc.text).filter(x=>cues.includes(x));
 // Reward coverage across distinct concepts so longer, multi-concept questions rank coherently.
 const exact=titleScore>0||rowScores.some(v=>v>=8);
 const sufficient=cues.length<2||all.length>=Math.ceil(cues.length/2)||exact;
 const score=sufficient?titleScore+Math.max(0,...rowScores)+all.length*5:0;
 const line=rowScores.indexOf(Math.max(...rowScores));
 return {score,line:score>0&&rowScores[line]>0?line:-1,matches:all.map(i=>concepts[i][0])};
}
export function search(query,{category='',folder='',changes={}}={}){
 const q=query.trim();
 return documents.filter(d=>(!category||getMemberships(d.id,changes).includes(category))&&(!folder||d.folder===folder))
  .map(d=>({...d,...(q?scores(d,q):{score:0,line:-1,matches:[]})}))
  .filter(d=>!q||d.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
// Graph edges from actual memberships, plus illustrative topic overlap from a distinct fixed taxonomy.
// Structural edges count unique documents. Topic edges represent dictionary overlap, never model distances.
export function graph(changes={}){
 const topics=Object.fromEntries(categories.map(c=>[c.id,new Set(inCategory(c.id,changes).flatMap(d=>signals(d.title+'\n'+d.text)))]));
 const edges=[];
 for(let i=0;i<categories.length;i++)for(let j=i+1;j<categories.length;j++){
  const a=categories[i].id,b=categories[j].id;
  const shared=documents.filter(d=>{const m=getMemberships(d.id,changes);return m.includes(a)&&m.includes(b);}).map(d=>d.id);
  const overlap=[...topics[a]].filter(t=>topics[b].has(t));
  const union=new Set([...topics[a],...topics[b]]);
  // An illustrative rule: at least two shared vocabulary concepts and a 0.25 Jaccard score.
  const semantic=overlap.length>=2&&overlap.length/Math.max(1,union.size)>=.25;
  if(shared.length||semantic)edges.push({a,b,shared,semantic,topics:overlap.map(t=>concepts[t][0])});
 }
 return edges;
}
export function hitCounts(query,changes={}){
 const counts=Object.fromEntries(categories.map(c=>[c.id,0]));
 if(!query.trim())return counts;
 for(const d of search(query,{changes}))for(const id of getMemberships(d.id,changes))counts[id]++;
 return counts;
}
export function toggleMembership(changes,docId,category,enabled){
 if(!byId[docId]||!catById[category])return changes;
 const before=getMemberships(docId,changes);const next=enabled?[...new Set([...before,category])]:before.filter(id=>id!==category);
 return {...changes,[docId]:next};
}
