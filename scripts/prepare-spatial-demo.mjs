import {mkdir,copyFile} from 'node:fs/promises';
const target='public/demos/spatial-canvas/verification/vendor';
await mkdir(target,{recursive:true});
for(const file of ['three.module.js','three.core.js']) await copyFile('node_modules/three/build/'+file,target+'/'+file);
await copyFile('node_modules/three/LICENSE',target+'/LICENSE-three.txt');
