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
 for(const width of [1440,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:width===320?568:900},hasTouch:width<=390,isMobile:width<=390,deviceScaleFactor:width<=390?2:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Portfolio is an applicant-facing case study, not an internal milestone log.
  await page.goto('http://localhost:4173/works/spatial-canvas/');
  const content=await page.locator('main').innerText();
  assert.ok(!/phase\s*\d/i.test(content));
  for(const heading of ['コンセプト','想定の使い方','技術スタック','拡張計画'])assert.ok(content.includes(heading));
  await page.waitForFunction(()=>[...document.querySelectorAll('main img')].length>=6&&[...document.querySelectorAll('main img')].every(i=>i.complete&&i.naturalWidth>0));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'portfolio overflows');
  if(width===390)await page.screenshot({path:'verification-results/portfolio-390.png'});
  await page.goto('http://localhost:4173/demos/spatial-canvas/index.html');
  // Verify that the built Pages demo contains the current furniture library and edit controls.
  await page.locator('.room-canvas').waitFor();
  const count=await page.locator('.room-canvas .furniture[data-slot]').count();
  await page.locator('[data-panel="furniture"]').click();
  await page.locator('[data-catalog-category="appliance"]').click();
  assert.equal(await page.locator('[data-add="refrigerator"]').count(),1);
  await page.locator('[data-add="refrigerator"]').click();
  await page.locator('#place-center').click();
  assert.equal(await page.locator('.room-canvas .furniture[data-slot]').count(),count+1);
  assert.ok((await page.locator('.furniture-selection-frame').getAttribute('data-edit-slot')).startsWith('refrigerator-'));
  await page.locator('#quick-delete').click();
  assert.equal(await page.locator('.room-canvas .furniture[data-slot]').count(),count);
  await page.locator('[data-panel="furniture"]').click();
  await page.locator('[data-catalog-category="basic"]').click();
  await page.locator('[data-add="chair"]').click();
  await page.locator('#place-center').click();
  const frame=page.locator('.furniture-selection-frame');
  await frame.waitFor();
  if(width<=390)assert.ok(await page.locator('.selection-bar').evaluate(e=>{
   const rows=[...e.querySelectorAll('button')].map(b=>b.getBoundingClientRect().top);
   return Math.max(...rows)-Math.min(...rows)<3&&e.scrollWidth<=e.clientWidth+1;
  }),'mobile selection toolbar must fit one row');
  const id=await frame.getAttribute('data-edit-slot'),rect=page.locator('.room-canvas .furniture[data-slot="'+id+'"] rect');
  const before=Number(await rect.getAttribute('width'));
  const grip=await frame.locator('[data-edit-handle="se"]').evaluate(e=>{const m=e.getScreenCTM();return {x:m.e,y:m.f};});
  await page.mouse.move(grip.x,grip.y);await page.mouse.down();
  await page.mouse.move(grip.x+14,grip.y+12,{steps:6});await page.mouse.up();
  assert.ok(Number(await rect.getAttribute('width'))>before,'static demo resize');
  await page.locator('#undo').click();
  assert.equal(Number(await rect.getAttribute('width')),before);
  await page.locator('#quick-delete').click();
  assert.equal(await page.locator('.room-canvas .furniture[data-slot]').count(),count);
  await page.locator('#toast-undo').click();
  assert.equal(Number(await rect.getAttribute('width')),before);
  await page.locator('#redo').click();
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
  assert.equal(await hud.getAttribute('data-walk-perspective'),'tps');
  assert.equal(await page.locator('#walk-view-name').innerText(),'後ろから');
  assert.equal(await page.locator('#walk-perspective').innerText(),'目線切替');
  assert.equal(await page.locator('#walk-status,.walk-readout').count(),0,'no persistent clearance readout');
  await page.locator('#walk-settings').click();await page.locator('#walk-settings-dialog[open]').waitFor();
  assert.equal(await page.locator('#walk-settings-dialog').evaluate(e=>e.matches(':modal')),true);
  assert.deepEqual(await page.locator('#walk-settings-dialog input[name="bodyPreset"]').evaluateAll(es=>es.map(e=>e.value)),['small','medium','large']);
  assert.equal(await page.locator('#walk-settings-dialog #walk-place,#walk-settings-dialog #trail-visible').count(),0);
  assert.equal(await page.locator('#walk-settings-dialog input[type="range"]').count(),2);
  await page.locator('#walk-settings-dialog label:has(input[value="small"])').click();
  assert.equal(await page.locator('#body-height').inputValue(),'150');
  assert.equal(await page.locator('#body-width').inputValue(),'42');
  await page.locator('#body-height').press('End');
  assert.equal(await page.locator('#body-height-value').innerText(),'210 cm');
  assert.equal(await page.locator('#walk-settings-dialog input[name="bodyPreset"]:checked').count(),0);
  await page.locator('#body-width').press('Home');
  assert.equal(await page.locator('#body-width-value').innerText(),'25 cm');
  await page.locator('#walk-settings-dialog label:has(input[value="medium"])').click();
  assert.equal(await page.locator('#body-height').inputValue(),'168');
  assert.equal(await page.locator('#body-width').inputValue(),'48');
  await page.screenshot({path:'verification-results/body-sliders-'+width+'.png'});
  await page.locator('#close-walk-settings').click();await page.locator('#walk-settings-dialog').waitFor({state:'detached'});
  const canvas=page.locator('.experimental-three-walk canvas');
  const pad=page.locator('#walk-joystick');
  // Match the public overhead camera projection. A screen tap targets the
  // far bookshelf rather than the furniture nearest the actor.
  const topPoint=async(x,z,y)=>{
   const b=await canvas.boundingBox(),tan=Math.tan(65*Math.PI/360),height=2.5+Math.max(4.6/(2*tan*(b.width/b.height)),3.6/(2*tan))*1.14;
   const pixels=b.height/(2*tan*(height-y/1000));
   return {x:b.x+b.width/2+(x/1000-2.3)*pixels,y:b.y+b.height/2-(z/1000-1.8)*pixels};
  };
  const tapPoint=async p=>{if(width<=390)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);};
  const yaw=async()=>Number(await hud.getAttribute('data-walk-yaw'));
  const press=async(dx,dy)=>{const b=await pad.boundingBox();assert.ok(b);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();try{await page.mouse.move(b.x+b.width*(.5+dx*.35),b.y+b.height*(.5+dy*.35));await page.waitForTimeout(220);}finally{await page.mouse.up();}};
  const tapSide=async(dx)=>{const b=await pad.boundingBox();assert.ok(b);await page.touchscreen.tap(b.x+b.width*(.5+dx*.35),b.y+b.height/2);};
  const turn=async(dx)=>width<=390?tapSide(dx):press(dx,0);
  await canvas.evaluate(c=>c.dataset.identity='retained');
  await page.evaluate(()=>{window.__old2dCount=0;const stage=document.querySelector('.canvas-stage');new MutationObserver(()=>{if(stage.querySelector('.room-canvas'))window.__old2dCount++;}).observe(stage,{childList:true,subtree:true});});
  const stage=await page.locator('.canvas-stage').boundingBox();
  assert.ok(stage.height>= (width===390?844:width===320?568:900)*.95,'full-height viewport');
  for(const [mode,label] of [['top','上から'],['fps','一人称視点'],['tps','後ろから']]){
   if(width<=390)await page.locator('#walk-perspective').tap();else await page.locator('#walk-perspective').click();
   assert.equal(await hud.getAttribute('data-walk-perspective'),mode);
   assert.equal(await page.locator('.experimental-three-walk').getAttribute('data-camera'),mode,'actual camera matches the selected mode');
   assert.equal(await page.locator('#walk-view-name').innerText(),label);
   assert.equal(await canvas.getAttribute('data-identity'),'retained','same WebGL canvas');
   assert.equal(await page.locator('.walk-screen .room-canvas').count(),0);
   assert.deepEqual(await state(),initial,'view change must preserve body state');
   assert.equal(await page.locator('#walk-view-name').evaluate(e=>getComputedStyle(e).animationName),'walk-view-flash','view name flashes on change');
   if(mode==='top'){
    const p=await topPoint(4200,2700,1650);await tapPoint(p);
    await page.locator('.walk-furniture-tools[data-selected-slot="shelf"]').waitFor();
    assert.equal(await page.locator('#walk-edit-slot').count(),0);
    await page.locator('#walk-furniture-edit').click();
    await page.locator('#walk-furniture-dialog[open]').waitFor();
    assert.equal(await page.locator('#walk-furniture-form input[type="number"]').count(),0);
    assert.equal(await page.locator('#walk-furniture-form input[name="variant"]').count(),6);
    await page.locator('#close-furniture-edit').click();
    await page.locator('#walk-furniture-dialog').waitFor({state:'detached'});
    await page.locator('[data-walk-adjust="widthMm:100"]').click();
    assert.ok((await page.locator('.walk-furniture-actions').innerText()).includes('70cm'));
    await page.locator('[data-walk-adjust="widthMm:-100"]').click();
    assert.ok((await page.locator('.walk-furniture-actions').innerText()).includes('60cm'));
    assert.equal(await canvas.getAttribute('data-identity'),'retained');
    await page.screenshot({path:'verification-results/tap-furniture-'+width+'.png'});
    await page.locator('#walk-furniture-clear').click();
    assert.equal(await page.locator('.walk-furniture-tools').count(),0);
    await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x-24,p.y+20,{steps:4});await page.mouse.up();
    assert.equal(await page.locator('.walk-furniture-tools').count(),0,'a drag must not select furniture');
    assert.deepEqual(await state(),initial,'furniture edits do not move the avatar');
   }
   if(mode!=='top'){
    const before=await yaw();await turn(1);const right=await yaw();
    assert.ok(right<before-.001,mode+' pad right turns screen-right');
    await turn(-1);assert.ok((await yaw())>right+.001,mode+' pad left turns screen-left');
    assert.deepEqual(await state(),initial,'lateral pad input turns without displacement');
   }
   await page.screenshot({path:'verification-results/experience-'+width+'-'+mode+'.png'});
  }
  assert.equal(await page.evaluate(()=>window.__old2dCount),0);
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#walk-view-name')).opacity)<.02,undefined,{timeout:4000});
  assert.equal(await page.locator('#walk-view-name').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  if(width<=390){
   const session=await page.context().newCDPSession(page);
   const b=await pad.boundingBox(),start={x:b.x+b.width*.5+5,y:b.y+b.height*.5};
   const before=await yaw();
   try{
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
    await page.waitForTimeout(650);
    assert.ok(await pad.evaluate(e=>e.classList.contains('joystick-active')&&getComputedStyle(e).userSelect==='none'));
    assert.equal(await page.evaluate(()=>getSelection()?.toString()),'','long press must not select text');
    assert.ok(Math.abs((await yaw())-before)<.01,'thumb-centred press remains neutral');
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+b.width*.33,y:start.y}]});
    await page.waitForTimeout(180);
    assert.ok((await yaw())<before-.01,'drag from touch origin turns right');
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const stopped=await yaw();await page.waitForTimeout(180);
    assert.equal(await yaw(),stopped,'release must stop the turn');
   }finally{await session.detach();}
  }
  if(width===320){if(errors.length)throw Error(errors.join('\n'));await page.close();continue;}
  await page.locator('#walk-perspective').click();
  assert.equal(await hud.getAttribute('data-walk-perspective'),'top');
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
  await page.locator('[data-panel="plans"]').click();
  await page.locator('#add-layout').click();
  await page.locator('#close-panel').click();
  await page.locator('[data-view="walk"]').click();
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:15000});
  await page.locator('#walk-action').click();
  assert.equal(await hud.getAttribute('data-walk-pose'),'floor');
  assert.equal(await page.locator('#walk-joystick').count(),0);
  assert.equal(await page.locator('[data-walk-dir]').count(),2);
  const lie=await coords();
  await page.keyboard.down('w');await page.waitForTimeout(180);await page.keyboard.up('w');
  assert.deepEqual(await coords(),lie,'forward does not roll');
  const roll=page.locator('[data-walk-dir="roll-right"]');
  const rb=await roll.boundingBox();
  await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2);await page.mouse.down();
  await page.waitForTimeout(250);await page.mouse.up();
  const right=await coords();assert.ok(right[0]<lie[0]&&right[1]===lie[1],'right rolls along fixed lateral axis');
  await page.locator('[data-walk-dir="roll-left"]').click();
  const left=await coords();assert.ok(left[0]>right[0]&&left[1]===right[1]);
  await page.screenshot({path:'verification-results/roll-'+width+'.png'});
  await page.locator('#walk-perspective').click();
  assert.equal(await page.locator('[data-walk-dir]').count(),2);
  const overheadLie=await coords();await page.locator('[data-walk-dir="roll-right"]').click();
  assert.ok((await coords())[0]>overheadLie[0],'overhead right moves screen-right along body axis');
  await page.locator('.experimental-three-walk canvas').evaluate(c=>c.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await page.locator('.walk-screen .room-canvas').waitFor({state:'visible'});
  await page.locator('#walk-render-warning').waitFor({state:'visible'});
  const fallbackState=await state();
  await page.locator('#walk-render-warning').click();
  await page.locator('.experimental-three-walk[data-ready="true"] canvas').waitFor({timeout:15000});
  assert.deepEqual(await state(),fallbackState,'retry preserves position and pose');
  assert.equal(await page.locator('#walk-render-warning').isVisible(),false);
  // T25: empty plan, place outside the door sweep and exercise open/close.
  await page.locator('#walk-action').click();
  await page.locator('#walk-exit').click();
  await page.locator('[data-view="2d"]').click();
  await page.locator('#person-drop').click();
  const floor=page.locator('.room-canvas .floor-shape');
  await floor.waitFor();
  const pos=await floor.evaluate(e=>{
   const p=e.points,a=p.getItem(0),b=p.getItem(1),d=p.getItem(3),q=e.ownerSVGElement.createSVGPoint();
   q.x=a.x+(b.x-a.x)*4300/4600+(d.x-a.x)*3000/3600;q.y=a.y+(b.y-a.y)*1400/4600+(d.y-a.y)*900/3600;
   const r=q.matrixTransform(e.getScreenCTM());return {x:r.x,y:r.y};
  });
  if(width<=390)await page.touchscreen.tap(pos.x,pos.y);else await page.mouse.click(pos.x,pos.y);
  await page.locator('.experimental-three-walk[data-ready="true"] canvas').waitFor({timeout:15000});
  const door=page.locator('#walk-door');
  await door.waitFor({state:'visible'});const beforeDoor=await state();
  await door.click();
  await page.waitForFunction(()=>{const b=document.querySelector('#walk-door');return b?.dataset.doorAngle==='90'&&!b.disabled;},undefined,{timeout:5000});
  await page.locator('#walk-perspective').click();
  assert.equal(await door.getAttribute('data-door-angle'),'90','camera change retains door angle');
  assert.ok(Number((await coords())[0])>4000,'door is operated remotely');
  await page.screenshot({path:'verification-results/door-open-'+width+'.png'});
  await door.click();
  await page.waitForFunction(()=>{const b=document.querySelector('#walk-door');return b?.dataset.doorAngle==='0'&&!b.disabled;},undefined,{timeout:5000});
  assert.deepEqual(await state(),beforeDoor,'door action must not move person or change pose');
  await press(1,0);await page.locator('#live-message').filter({hasText:'壁に接触'}).waitFor({timeout:3000});
  await page.waitForFunction(()=>!document.querySelector('#live-message').textContent,undefined,{timeout:2500});
  await page.locator('#walk-exit').click();
  if(errors.length)throw Error(errors.join('\\n'));
  await page.close();
 }
}finally{await browser?.close();server.kill();}
