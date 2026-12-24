import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const root='public/demos/spatial-canvas';
const target=join(root,'verification/vendor');
await mkdir(target,{recursive:true});
for(const file of ['three.module.js','three.core.js']) await copyFile('node_modules/three/build/'+file,join(target,file));
await copyFile('node_modules/three/LICENSE',join(target,'LICENSE-three.txt'));
async function jsFiles(dir){
  const paths=[];
  for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    if(e.isDirectory())paths.push(...await jsFiles(join(dir,e.name)));
    else if(e.isFile()&&e.name.endsWith('.js'))paths.push(join(dir,e.name));
  }
  return paths;
}
const paths=[join(root,'index.html'),join(root,'src/styles.css'),...await jsFiles(join(root,'src'))];
const clean=s=>s.replace(/\?v=spatial-[a-f0-9]{12}/g,'');
const records=await Promise.all(paths.map(async path=>({path,content:clean(await readFile(path,'utf8'))})));
const hash=createHash('sha256');for(const record of records)hash.update(record.path+'\0'+record.content+'\0');
const version='?v=spatial-'+hash.digest('hex').slice(0,12);
for(const {path,content} of records){
  let next=content;
  if(path.endsWith('.js'))next=content.replace(/((?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"])(\.{1,2}\/[^'"]+\.js)(['"])/g,(_,before,url,after)=>before+url+version+after);
  if(path.endsWith('/index.html'))next=content.replace(/((?:href|src)=["'])(\.\/src\/(?:styles\.css|app\.js))(["'])/g,(_,before,url,after)=>before+url+version+after);
  if(next!==content||next!==await readFile(path,'utf8'))await writeFile(path,next);
}
console.log('Prepared spatial demo '+version);
