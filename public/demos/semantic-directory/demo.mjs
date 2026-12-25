import {documents,groups,search,related} from './model.mjs';
const $=id=>document.getElementById(id);
const state={query:'緊急購買',group:'',selected:null};
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
function button(text,cls,fn){const b=node('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;}
function setGroup(group,explore=false){if(explore){state.query='';$('query').value='';}state.group=group;state.selected=null;render();if(explore&&innerWidth<=650)$('heading').scrollIntoView({block:'start',behavior:'auto'});}
function setQuery(query){state.query=query;state.group='';state.selected=null;$('query').value=query;render();}
function renderCategories(){
 $('categories').replaceChildren(...['',...groups].map(group=>{const b=button('', 'category',()=>setGroup(group));b.setAttribute('aria-pressed',String(state.group===group));b.append(node('span',group||'すべて'),node('span',String(documents.filter(d=>!group||d.group===group).length)));return b;}));
}
function renderSource(doc){
 const source=$('source');source.replaceChildren();$('related').replaceChildren();
 if(!doc){source.append(node('p','検索結果を選ぶと原文を表示します。','empty'));return;}
 source.append(node('h3',doc.title,'source-title'),node('p',doc.id+' · '+doc.revision+' · '+doc.group,'meta'));
 if(doc.line>=0) source.append(node('p','参照箇所：'+(doc.line+1)+'行目','meta'));
 const body=node('div',undefined,'source-text');
 doc.text.split('\n').forEach((line,i)=>{const p=node('p');p.append(i===doc.line?node('mark',line,'anchor'):document.createTextNode(line));body.append(p);});
 source.append(body);
 $('related').replaceChildren(...related(doc).map(group=>button(group,'',()=>setGroup(group,true))));
}
function render(){
 renderCategories();
 const hits=search(state.query,state.group);
 if(!hits.some(d=>d.id===state.selected))state.selected=hits[0]?.id??null;
 $('heading').textContent=state.query?'検索結果':state.group||'すべての文書';
 $('count').textContent=hits.length+'件の文書'+(state.query?' · 語彙一致':'');
 const list=$('results');list.replaceChildren();
 if(!hits.length)list.append(node('p','一致する合成文書がありません。別の語句でお試しください。','empty'));
 for(const doc of hits){
  const b=button('','result',()=>{state.selected=doc.id;render();if(innerWidth<=650)$('preview').scrollIntoView({block:'start',behavior:'auto'});});
  b.setAttribute('aria-pressed',String(state.selected===doc.id));b.append(node('strong',doc.title),node('span',doc.group+' · '+doc.revision+(doc.line>=0?' · '+(doc.line+1)+'行目':''),'meta'),node('span',doc.line>=0?doc.text.split('\n')[doc.line]:doc.text.split('\n')[0],'excerpt'));list.append(b);
 }
 renderSource(hits.find(d=>d.id===state.selected));
}
$('search').addEventListener('submit',event=>{event.preventDefault();state.query=$('query').value.trim();state.selected=null;render();});
$('reset').addEventListener('click',()=>setQuery(''));
$('examples').replaceChildren(...['緊急購買','承認','外部共有','月次精算'].map(q=>button(q,'',()=>setQuery(q))));
render();
