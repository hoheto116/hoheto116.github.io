import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const server=spawn('python3',['-m','http.server','4191','--bind','127.0.0.1','--directory','out'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<30;i++){try{if((await fetch('http://127.0.0.1:4191/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:width>500?900:844},hasTouch:width<500,isMobile:width<500});
  const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4191/')&&!r.url().startsWith('data:'))external.push(r.url());});
  await page.goto('http://127.0.0.1:4191/demos/spatial-canvas/index.html?diagnostics=1');await page.locator('#plan-select').waitFor();
  const close=()=>page.locator('#close-panel').click();
  await page.locator('[data-panel="plans"]').click();
  const property=page.locator('[data-promotion="plans"]');await property.waitFor();
  assert.deepEqual(await property.locator('a').evaluateAll(es=>es.map(e=>e.href)),['https://suumo.jp/','https://www.homes.co.jp/']);
  assert.ok((await property.innerText()).includes('未提携'));
  // Exercise the click measurement without making a request to a real external service.
  await page.evaluate(()=>document.addEventListener('click',e=>{if(e.target.closest('[data-promotion-provider]'))e.preventDefault();},true));
  await property.locator('[data-promotion-provider="suumo"]').click();
  await page.locator('#add-plan').click();await page.locator('[data-promotion="new-plan"]').waitFor();
  await page.locator('#new-room-form [aria-label="閉じる"]').click();await page.locator('[data-promotion="new-plan"]').waitFor({state:'detached'});
  await page.locator('[data-add-fixture="window"]').click();
  const clickAt=async(x,z)=>{
   const pos=await page.locator('.room-canvas').evaluate((svg,[x,z])=>{const sc=Number(svg.dataset.planScale),margin=4600*.12+140,x0=(850-(4600+margin*2)*sc)/2,y0=(580-(3600+margin*2)*sc)/2;const p=svg.createSVGPoint();p.x=x0+margin*sc+x*sc;p.y=40+y0+(3600-z+margin)*sc;const q=p.matrixTransform(svg.getScreenCTM());return {x:q.x,y:q.y};},[x,z]);const hit=await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.outerHTML.slice(0,180),pos);await page.mouse.click(pos.x,pos.y);console.log('click',width,x,z,hit,await page.locator('#live-message').textContent(),errors);
  };
  await clickAt(2300,3600);await page.locator('[data-fixture^="window-"]').waitFor({state:'attached',timeout:5000});
  await page.locator('#move-fixture').click();await clickAt(4600,2000);assert.equal(await page.locator('[data-fixture^="window-"]').getAttribute('data-wall-id'),'w1');
  await page.locator('[data-panel="plans"]').click();await page.locator('[data-add-fixture="outlet"]').click();await clickAt(0,2300);
  await page.locator('[data-fixture^="outlet-"]').waitFor({state:'attached',timeout:5000});
  await page.locator('#cancel-fixture').click();
  await page.locator('[data-fixture="door"]').click();await page.locator('#move-fixture').click();await clickAt(2300,0);assert.equal(await page.locator('[data-fixture="door"]').getAttribute('data-wall-id'),'w0');await page.locator('#cancel-fixture').click();
  await page.locator('[data-panel="furniture"]').click();await page.locator('[data-catalog-category="living"]').click();await page.locator('[data-add="tvStand"]').click();await clickAt(2900,1200);
  await page.locator('#add-tv-on-stand').click();await page.locator('.furniture[data-slot^="television-"]').waitFor();
  await page.locator('[data-panel="furniture"]').click();await page.locator('[data-catalog-category="basic"]').click();await page.locator('[data-add="sofa"]').click();await clickAt(1100,1900);
  await page.locator('#quick-furniture-type').click();
  assert.equal(await page.locator('.furniture-swatch[aria-pressed="true"]').count(),1);
  const colors=await page.locator('.furniture-swatch').evaluateAll(es=>es.map(e=>e.dataset.color));assert.equal(colors.length,new Set(colors).size);
  await page.locator('#close-furniture-edit').click();
  await page.locator('[data-panel="products"]').click();await page.locator('.shop-search-card').waitFor();assert.equal(await page.locator('.shop-search-links a').count(),2);
  await page.locator('[data-panel="sets"]').click();assert.equal(await page.locator('.set-summary').count(),1);assert.ok(await page.locator('.set-purchase-line').count()>=5);
  await close();await page.locator('.quick-start summary').click();await page.locator('#promotion-diagnostics').click();
  assert.equal(JSON.parse(await page.locator('.promotion-diagnostics').innerText()).placements.find(p=>p.placement==='plans').linkActivations[0].count,1);
  await page.getByRole('dialog',{name:'外部リンクの動作確認'}).getByRole('button',{name:'閉じる'}).click();
  await page.locator('.quick-start summary').click();await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('.save-indicator')?.textContent.includes('保存済み'));
  await page.reload();await page.locator('[data-fixture^="window-"]').waitFor({state:'attached',timeout:5000});await page.locator('[data-fixture^="outlet-"]').waitFor({state:'attached',timeout:5000});
  assert.equal(await page.locator('.furniture[data-slot^="television-"]').count(),1);
  await page.locator('[data-view="walk"]').click();await page.locator('.walk-hud').waitFor();
  await page.locator('.experimental-three-walk canvas').waitFor({timeout:25000});
  const hud=page.locator('.walk-hud'),pose=await hud.getAttribute('data-walk-x');const canvas=page.locator('.experimental-three-walk canvas');
  await canvas.evaluate(e=>e.dataset.keep='true');
  await page.locator('#walk-products').click();await page.locator('#walk-products-dialog[open]').waitFor();
  await page.locator('[data-walk-product-slot^="sofa-"]').click();
  const walkCard=page.locator('[data-promotion="walk-products"]');await walkCard.waitFor();
  assert.ok((await walkCard.innerText()).includes('ソファ'));assert.ok((await walkCard.locator('[data-promotion-provider="amazon"]').getAttribute('href')).startsWith('https://www.amazon.co.jp/'));
  assert.ok(await page.locator('#walk-products-dialog').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}));
  await page.locator('#close-walk-products').click();await page.locator('#walk-products-dialog').waitFor({state:'detached'});
  assert.equal(await canvas.getAttribute('data-keep'),'true');assert.equal(await hud.getAttribute('data-walk-x'),pose);
  await page.locator('#walk-household').click();await page.locator('#family-summon').click();
  await page.waitForFunction(()=>Number(document.querySelector('.walk-hud')?.dataset.familyCount)>0);console.log('bags',width,await page.locator('.walk-hud').getAttribute('data-arrival-bag-count'));
  await page.locator('#walk-products').click();await page.locator('[data-walk-product-slot^="sofa-"]').click();await page.locator('#walk-open-product-editor').click();
  await page.locator('#tool-panel[data-active-panel="products"]').waitFor();
  assert.ok((await page.locator('#tool-panel h3').first().innerText()).includes('ソファ'));
  await page.locator('#close-panel').click();await page.locator('.quick-start summary').click();await page.locator('#promotion-diagnostics').click();
  const diag=JSON.parse(await page.locator('.promotion-diagnostics').innerText());
  // Reloads intentionally reset diagnostics: no cookie or persisted history.
  assert.equal(diag.scope,'current-page-load');assert.equal(diag.placements.find(p=>p.placement==='plans').linkActivations[0].count,0);
  assert.ok(diag.placements.find(p=>p.placement==='walk-products').seen);
  assert.deepEqual(external,[]);assert.equal(errors.length,0,errors.join('\n'));console.log('living browser pass '+width);
  await page.close();
 }
}finally{await browser?.close();server.kill();}
