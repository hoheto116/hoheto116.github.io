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
  // Verify that the built Pages demo contains the new 2D edit controls.
  await page.locator('.room-canvas').waitFor();
  const count=await page.locator('.room-canvas .furniture[data-slot]').count();
  await page.locator('[data-panel="furniture"]').click();
  await page.locator('[data-add="chair"]').click();
  await page.locator('#place-center').click();
  const frame=page.locator('.furniture-selection-frame');
  await frame.waitFor();
  const id=await frame.getAttribute('data-edit-slot'),rect=page.locator('.room-canvas .furniture[data-slot="'+id+'"] rect');
  const before=Number(await rect.getAttribute('width'));
  const grip=await frame.locator('[data-edit-handle="se"]').evaluate(e=>{const m=e.getScreenCTM();return {x:m.e,y:m.f};});
  await page.mouse.move(grip.x,grip.y);await page.mouse.down();
  await page.mouse.move(grip.x+14,grip.y+12,{steps:6});await page.mouse.up();
  assert.ok(Number(await rect.getAttribute('width'))>before,'static demo resize');
  await page.locator('#undo').click();
  assert.equal(Number(await rect.getAttribute('width')),before);
  await page.locator('#undo').click();
  assert.equal(await page.locator('.room-canvas .furniture[data-slot]').count(),count);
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
  for(const id of ['#walk-perspective','#walk-perspective','#walk-perspective']){
   await page.locator(id).click();
   await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
   assert.deepEqual(await state(),initial,'view change must preserve body state');
   await page.screenshot({path:'verification-results/experience-'+width+'-'+id.slice(1)+'.png'});
  }
  await page.locator('#walk-perspective').click();
  await page.locator('#walk-perspective').click();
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
  // T19: summon directly into the active scene and preserve family across cameras.
  await page.locator('#walk-household').click();
  await page.locator('#family-adults').selectOption('1');
  await page.locator('#family-children').selectOption('1');
  await page.locator('#family-summon').click();
  await page.locator('#family-dialog').waitFor({state:'detached'});
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
  assert.equal(await hud.getAttribute('data-family-count'),'2');
  for(let i=0;i<3;i++){
   await page.locator('#walk-perspective').click();
   await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
   assert.equal(await hud.getAttribute('data-family-count'),'2');
  }
  await page.screenshot({path:'verification-results/household-summon-'+width+'.png'});
  await page.locator('#walk-household').click();
  await page.locator('#family-remove').click();
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
  assert.equal(await hud.getAttribute('data-family-count'),'0');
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
