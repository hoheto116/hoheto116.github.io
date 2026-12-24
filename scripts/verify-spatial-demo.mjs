import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','4173','--bind','127.0.0.1','--directory','out'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://localhost:4173/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 await mkdir('verification-results',{recursive:true});
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:4173/demos/spatial-canvas/index.html?experimentalThree=1');
  await page.locator('[data-view="3d"]').click();
  await page.locator('#experimental-three').click();
  await page.locator('.experimental-three-host canvas').waitFor({timeout:15000});
  await page.screenshot({path:'verification-results/editor-three-'+width+'.png'});
  await page.locator('[data-view="2d"]').click();
  await page.locator('.room-canvas').waitFor();
  if(await page.locator('.experimental-three-host').count())throw Error('viewport not disposed');
  await page.locator('[data-view="3d"]').click();
  await page.locator('.experimental-three-host canvas').waitFor({timeout:15000});
  await page.locator('[data-view="walk"]').click();
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
  const hud=page.locator('.walk-hud');
  const state=async()=>hud.evaluate(e=>[e.dataset.walkX,e.dataset.walkZ,e.dataset.walkPose]);
  const initial=await state();
  assert.ok(initial.slice(0,2).every(v=>v!==undefined&&Number.isFinite(Number(v))),'HUD coordinates must be present');
  assert.ok(initial[2],'HUD pose must be present');
  for(const id of ['#walk-view-tps','#walk-view-2d','#walk-view-fps']){
   await page.locator(id).click();
   await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
   assert.deepEqual(await state(),initial,'view change must preserve body state');
   await page.screenshot({path:'verification-results/experience-'+width+'-'+id.slice(1)+'.png'});
  }
  await page.locator('#walk-view-2d').click();
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
  const pad=page.locator('#walk-joystick');
  const press=async(dx,dy)=>{const b=await pad.boundingBox();assert.ok(b);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();try{await page.mouse.move(b.x+b.width*(.5+dx*.35),b.y+b.height*(.5+dy*.35));await page.waitForTimeout(220);}finally{await page.mouse.up();}};
  const coords=async()=>(await state()).slice(0,2).map(Number);
  const a=await coords();await press(1,0);const b=await coords();
  assert.ok(b[0]>=a[0]&&Math.abs(b[1]-a[1])<1,'TOP right must not move left or change Z');
  await press(-1,0);const c=await coords();
  assert.ok(c[0]<=b[0]&&Math.abs(c[1]-b[1])<1,'TOP left must not move right or change Z');
  assert.ok(b[0]>a[0]||c[0]<b[0],'at least one horizontal direction must move');
  await press(0,-1);const d=await coords();assert.ok(d[1]>=c[1]&&Math.abs(d[0]-c[0])<1,'TOP up must move +Z');
  await press(0,1);const e=await coords();assert.ok(e[1]<=d[1]&&Math.abs(e[0]-d[0])<1,'TOP down must move -Z');
  assert.ok(d[1]>c[1]||e[1]<d[1],'at least one vertical direction must move');
  await page.locator('#walk-household').click();
  await page.locator('#hh-mode').selectOption('living');
  await page.locator('#hh-pose').waitFor();
  await page.locator('#hh-target').selectOption('2');
  await page.locator('#hh-pose').click();
  await page.screenshot({path:'verification-results/household-living-'+width+'.png'});
  await page.locator('#hh-close').click();
  await page.locator('#walk-exit').click();
  await page.locator('.unified-editor').waitFor();
  await page.locator('[data-view="3d"]').click();
  await page.locator('.experimental-three-host canvas').waitFor({timeout:15000});
  await page.locator('.experimental-three-host canvas').evaluate(canvas=>canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await page.locator('.experimental-three-host').waitFor({state:'detached'});
  await page.locator('.room-canvas').waitFor({state:'visible'});
  await page.locator('[data-view="2d"]').click();
  await page.locator('.room-canvas').waitFor({state:'visible'});
  await page.screenshot({path:'verification-results/fallback-'+width+'.png'});
  if(errors.length)throw Error(errors.join('\\n'));
  await page.close();
 }
}finally{await browser?.close();server.kill();}
