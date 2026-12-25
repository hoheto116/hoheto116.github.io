import {documents,categories,catById,byId,folders,classify,getMemberships,inCategory,search,graph,hitCounts,toggleMembership} from './model.mjs?v=sd03';
const $=id=>document.getElementById(id);
const EXAMPLE='委託先からのデータ持ち出し承認';
let state={category:'',folder:'',query:'',selected:'D01',mode:'map',expanded:false,changes:{}};
const history=[];
const node=(tag,content,cls)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;if(cls)el.className=cls;return el;};
const btn=(label,cls,fn)=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
const svg=(tag,attrs={})=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
function push(next){history.push({...state,scrollY:window.scrollY});state={...state,...next};render();}
function chooseCategory(id,fromMini=false){
 const same=getMemberships(state.selected,state.changes).includes(id);
 push({category:id,folder:'',mode:'map',selected:same?state.selected:null});
 if(fromMini&&innerWidth<=850)$('map-canvas').scrollIntoView({block:'start'});
}
function chooseFolder(folder){const same=byId[state.selected]?.folder===folder;push({folder,category:'',mode:'tree',selected:same?state.selected:null});}
function chooseDoc(id,scroll=false){push({selected:id});if(scroll&&innerWidth<=850)$('preview').scrollIntoView({block:'start'});}
function setQuery(query){push({query:query.trim(),selected:null});}
function reset(){history.length=0;state={category:'',folder:'',query:'',selected:'D01',mode:'map',expanded:false,changes:{}};render();window.scrollTo(0,0);}
function chips(docId,clickable=false){const wrap=node('div',undefined,'chips');for(const id of getMemberships(docId,state.changes)){
 const c=catById[id];const item=clickable?btn(c.name,'category-chip',()=>chooseCategory(id,true)):node('span',c.name,'category-chip');item.style.setProperty('--cat',c.color);wrap.append(item);
 }if(!wrap.children.length)wrap.append(node('span','未分類','category-chip'));return wrap;}
function sidebar(){
 $('categories').replaceChildren();
 const all=btn('すべて','nav-item',()=>push({category:'',folder:'',mode:'map',selected:null}));all.setAttribute('aria-pressed',String(!state.category&&!state.folder));all.append(node('span',String(documents.length),'nav-count'));$('categories').append(all);
 for(const c of categories){const b=btn(c.name,'nav-item',()=>chooseCategory(c.id));b.setAttribute('aria-pressed',String(state.category===c.id));b.style.setProperty('--cat',c.color);const dots=node('i',undefined,'nav-dot');b.prepend(dots);b.append(node('span',String(inCategory(c.id,state.changes).length),'nav-count'));$('categories').append(b);}
 $('folders').replaceChildren(...folders.map(f=>{const b=btn(f.replace('共有/',''),'folder-nav',()=>chooseFolder(f));b.setAttribute('aria-pressed',String(state.folder===f));return b;}));
}
const coords={procurement:[28,23],privacy:[73,23],audit:[50,55],finance:[15,69],operations:[85,69],people:[50,88]};
function line(layer,x1,y1,x2,y2,cls,weight=1){layer.append(svg('line',{x1,y1,x2,y2,class:cls,'stroke-width':weight,'vector-effect':'non-scaling-stroke'}));}
function categoryGraph(target,mini=false){
 const canvas=node('div',undefined,mini?'graph-inner mini':'graph-inner');const layer=svg('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':'true',class:'graph-lines'});
 const counts=hitCounts(state.query,state.changes),members=getMemberships(state.selected,state.changes);
 for(const e of graph(state.changes)){
  const [x1,y1]=coords[e.a],[x2,y2]=coords[e.b];const isActive=(state.category===e.a||state.category===e.b)||members.includes(e.a)&&members.includes(e.b);
  if(e.semantic&&!e.shared.length)line(layer,x1,y1,x2,y2,'edge-topic'+(isActive?' edge-focus':''),mini?1:1.5);
  if(e.shared.length)line(layer,x1,y1,x2,y2,'edge-shared'+(isActive?' edge-focus':''),mini?1:e.shared.length>2?3:2);
 }
 canvas.append(layer);
 for(const c of categories){
  const b=btn('', 'graph-node',()=>chooseCategory(c.id,mini));b.style.setProperty('--x',coords[c.id][0]+'%');b.style.setProperty('--y',coords[c.id][1]+'%');b.style.setProperty('--cat',c.color);
  const count=inCategory(c.id,state.changes).length;const active=state.category===c.id;const hit=state.query&&counts[c.id]>0;
  b.classList.toggle('active',active);b.classList.toggle('hit',Boolean(hit));b.classList.toggle('member',members.includes(c.id));
  b.classList.toggle('dim',Boolean(state.query&&!hit));b.setAttribute('aria-pressed',String(active));
  b.setAttribute('aria-label',c.name+' '+count+'件'+(hit?' 検索ヒット'+counts[c.id]+'件':''));
  b.append(node('span',mini?c.short:c.name,'node-name'));
  if(!mini){b.append(node('span',hit?counts[c.id]+'件ヒット':count+'件の原本','node-count'));if(members.includes(c.id))b.append(node('span','原本の所属先','member-label'));}
  canvas.append(b);
 }
 target.replaceChildren(canvas);
}
function edgeInfo(){
 const box=$('edge-info');box.replaceChildren();
 if(!state.category){
  const m=getMemberships(state.selected,state.changes);
  const selected=state.selected&&byId[state.selected];
  box.append(node('strong',selected?'選択中の原本：'+selected.title:'カテゴリを選んで関連をたどる'));
  box.append(node('p',selected?'同じ原本が '+m.length+' つのカテゴリに所属しています。色の付いた枠が所属先です。':'線は共有原本の存在、点線は固定語彙による関連を表します。'));
  return;
 }
 const current=catById[state.category];box.append(node('strong',current.name+'とつながるカテゴリ'));
 const rel=graph(state.changes).filter(e=>e.a===current.id||e.b===current.id);
 let list=node('div',undefined,'relation-list');
 for(const e of rel){const other=catById[e.a===current.id?e.b:e.a];const b=btn('', 'relation',()=>chooseCategory(other.id));b.append(node('strong',other.name),node('small',e.shared.length?'共有原本 '+e.shared.length+'件'+(e.semantic?'・語彙関連':''):'語彙の関連のみ'));b.title=e.shared.length?e.shared.map(id=>byId[id].title).join('、'):e.topics.join('、');list.append(b);}
 if(!rel.length)list.append(node('p','関連カテゴリはありません。','hint'));
 box.append(list);
}
function fileMap(hits){
 const box=$('file-map');box.replaceChildren();box.hidden=!state.category||state.mode!=='map';
 if(box.hidden)return;
 const category=catById[state.category];box.append(node('h2','カテゴリ内のファイルマップ'));
 const map=node('div',undefined,'file-network');const center=node('div',undefined,'file-center');center.style.setProperty('--cat',category.color);center.append(node('strong',category.name),node('small',hits.length+'件の原本'));
 const branches=node('div',undefined,'file-branches');
 for(const doc of hits){const b=btn('', 'file-node',()=>chooseDoc(doc.id,true));b.setAttribute('aria-pressed',String(state.selected===doc.id));b.dataset.fileMapId=doc.id;b.append(node('strong',doc.title),node('small',doc.id+' · 他 '+Math.max(0,getMemberships(doc.id,state.changes).length-1)+'カテゴリ'));branches.append(b);}
 if(!hits.length)branches.append(node('p','検索条件に一致するファイルなし','hint'));
 map.append(center,branches);box.append(map);
}
function tree(){
 const box=$('folder-tree');box.replaceChildren();
 for(const f of folders){const item=node('section',undefined,'tree-folder');const b=btn('▸ '+f,'tree-folder-button',()=>chooseFolder(f));b.setAttribute('aria-pressed',String(state.folder===f));item.append(b);if(!state.folder||state.folder===f){const docs=documents.filter(d=>d.folder===f);for(const d of docs){const b=btn('▤ '+d.file,'tree-file',()=>{push({folder:f,category:'',mode:'tree',selected:d.id});if(innerWidth<=850)$('preview').scrollIntoView({block:'start'});});b.setAttribute('aria-pressed',String(state.selected===d.id));item.append(b);}}box.append(item);}
}
function source(doc){
 const box=$('source');box.replaceChildren();
 if(!doc){box.append(node('p','文書を選ぶと、その原本と所属先が表示されます。','empty'));return;}
 box.append(node('h3',doc.title,'source-title'),node('p','原本ID '+doc.id+'  /  '+doc.version,'source-id'),node('p',doc.folder+'/'+doc.file,'path'));
 const membership=node('section',undefined,'membership');membership.append(node('h3','意味カテゴリ（同じ原本）'),chips(doc.id,true));const reasons=classify(doc);
 const reason=node('details');reason.open=state.adjustOpen===doc.id;reason.addEventListener('toggle',()=>{if(reason.isConnected)state.adjustOpen=reason.open?doc.id:null;});reason.append(node('summary','分類の根拠・調整'));
 for(const c of categories){
  const label=node('label',undefined,'adjust-row');const input=node('input');input.type='checkbox';input.checked=getMemberships(doc.id,state.changes).includes(c.id);input.setAttribute('aria-label',c.name+'への所属');input.addEventListener('change',()=>push({changes:toggleMembership(state.changes,doc.id,c.id,input.checked),adjustOpen:doc.id}));
  const desc=node('span');desc.append(node('strong',c.name),node('small',reasons.find(r=>r.id===c.id)?.reasons.join('、')||'ルール一致なし'));label.append(input,desc);reason.append(label);
 }
 reason.append(node('p','調整によりカテゴリ件数・共有原本の線が再計算されます。ファイルの場所とIDは変わりません。','hint'));membership.append(reason);box.append(membership);
 const rows=doc.text.split('\n');const body=node('section',undefined,'source-text');body.append(node('h3','原文'));
 if(doc.line>=0)body.append(node('p','参照箇所：'+(doc.line+1)+'行目','source-id'));
 for(let i=0;i<rows.length;i++){const p=node('p');p.append(node('span',String(i+1),'line-no'));p.append(i===doc.line?node('mark',rows[i]):node('span',rows[i]));body.append(p);}
 box.append(body);
}
function render(){
 $('query').value=state.query;$('back-step').disabled=!history.length;
 $('breadcrumb').textContent=state.folder?state.folder:state.category?catById[state.category].name:'情報の地図';
 $('map-mode').setAttribute('aria-pressed',String(state.mode==='map'));$('tree-mode').setAttribute('aria-pressed',String(state.mode==='tree'));
 $('map-content').hidden=state.mode!=='map';$('tree-content').hidden=state.mode!=='tree';
 $('map-canvas').classList.toggle('expanded',state.expanded);$('expand').setAttribute('aria-pressed',String(state.expanded));$('expand').textContent=state.expanded?'標準サイズ':'全体図を拡大';
 $('map-hint').textContent=state.query?'検索に合う原本を含むカテゴリが黄色で強調されています。':state.category?'地図のノードを選び、別のカテゴリに移動できます。':'カテゴリを選んで、関連する文書を探索します。';
 const hits=search(state.query,{category:state.category,folder:state.folder,changes:state.changes});
 if(!hits.some(d=>d.id===state.selected))state.selected=hits[0]?.id??null;
 sidebar();categoryGraph($('graph'));categoryGraph($('mini-graph'),true);edgeInfo();fileMap(hits);if(state.mode==='tree')tree();
 $('results-title').textContent=state.category?catById[state.category].name:state.folder?state.folder.split('/').slice(-2).join(' / '):state.query?'探索結果':'すべての文書';
 $('count').textContent=hits.length+'件の原本'+(state.query?' · 簡易語彙検索':'')+'（重複なし）';
 const list=$('results');list.replaceChildren();
 if(!hits.length)list.append(node('p','この条件で一致する原本はありません。検索を解除するか別のカテゴリを選択してください。','empty'));
 for(const d of hits){const b=btn('', 'result',()=>chooseDoc(d.id,true));b.setAttribute('aria-pressed',String(state.selected===d.id));b.dataset.docId=d.id;
  const icon=node('span','▤','file-icon');const content=node('span',undefined,'result-body');content.append(node('strong',d.title),node('small',d.folder+' / '+d.version,'result-path'),node('span',d.line>=0?d.text.split('\n')[d.line]:d.text.split('\n')[0],'excerpt'),chips(d.id));b.append(icon,content);list.append(b);
 }
 source(hits.find(d=>d.id===state.selected));
}
$('search').addEventListener('submit',e=>{e.preventDefault();setQuery($('query').value);});
$('clear-search').addEventListener('click',()=>setQuery(''));
$('try-example').addEventListener('click',()=>{push({query:EXAMPLE,category:'',folder:'',mode:'map',selected:null});$('map-canvas').scrollIntoView({block:'start'});});
$('reset').addEventListener('click',reset);
$('all-docs').addEventListener('click',()=>push({category:'',folder:'',query:'',selected:null,mode:state.mode}));
$('back-step').addEventListener('click',()=>{if(history.length){state=history.pop();const y=state.scrollY;render();window.scrollTo(0,y??0);}});
$('map-mode').addEventListener('click',()=>push({mode:'map',folder:'',category:'',selected:state.selected}));
$('tree-mode').addEventListener('click',()=>push({mode:'tree',category:'',folder:byId[state.selected]?.folder??'',selected:state.selected}));
$('expand').addEventListener('click',()=>{state.expanded=!state.expanded;render();});
$('show-full').addEventListener('click',()=>{push({mode:'map',folder:'',expanded:true});$('map-canvas').scrollIntoView({block:'start'});});
render();
