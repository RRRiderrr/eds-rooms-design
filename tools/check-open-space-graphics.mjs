/** Actual WebGL check of customer artwork in an isolated browser profile. */
import './browser-path.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const base=process.argv.find(s=>s.startsWith('--url='))?.slice(6)??'http://127.0.0.1:4174/';
const output=path.resolve('test-results/open-space-graphics');await mkdir(output,{recursive:true});
const expected=[
 ['HallArtworkTransformer',1,'wall-38'],['HallArtworkShipments',2,'wall-38'],
 ['HallArtworkSolar',3,'wall-38'],['HallArtworkHistory',4,'wall-38'],
 ['HallArtworkDiagram',5,'wall-21'],['HallArtworkLogo',6,'wall-21'],
];
const images=['transformer.png','shipments-wall.png','solar.png','history.png','transformer-diagram.png','logo.png',...Array.from({length:5},(_,i)=>`shipment-insert-${i+1}.png`)];
for(const file of images){
 const {data,info}=await sharp(path.resolve('public/assets/brand/client-wall-art',file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let clear=0,ink=0;for(let i=3;i<data.length;i+=4){if(data[i]===0)clear++;if(data[i]>127)ink++;}
 assert(clear>info.width*info.height*.01,`${file}: transparent background missing`);
 assert(ink>info.width*info.height*.003,`${file}: visible print missing`);
}
const browser=await chromium.launch({headless:true,args:process.platform==='win32'?['--use-angle=d3d11']:[]});
const context=await browser.newContext({viewport:{width:1440,height:950},deviceScaleFactor:1});
await context.addInitScript(()=>localStorage.setItem('room-atelier-preferences',JSON.stringify({mode:'archviz',quality:'medium',region:'hall'})));
const page=await context.newPage(),errors=[],report={base,status:'running',presets:[],errors};
page.on('pageerror',e=>errors.push(e.stack??e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`HTTP ${r.status()} ${r.url()}`);});
const poses=[
 ['solar',[-21.93,1.6,-1.6],[-21.93,1.5,-5.12],62,'HallArtworkSolar'],
 ['history',[-16,1.6,-1.6],[-16,1.5,-5.12],75,'HallArtworkHistory'],
 ['transformer',[15.1,1.6,-1.6],[15.1,1.5,-5.12],75,'HallArtworkTransformer'],
 ['shipments',[21.5,1.6,-1.6],[21.5,1.5,-5.12],65,'HallArtworkShipments'],
 ['diagram',[0,1.6,-4.92],[0,1.5,-3.15],95,'HallArtworkDiagram'],
 ['logo',[1.95,2,-4.92],[1.95,2.62,-3.15],60,'HallArtworkLogo'],
];
async function pose([,position,target,fov]){await page.evaluate(({position,target,fov})=>{const v=window.__ROOM_ATELIER__.view;v.navigation.setEnabled(false);v.keepCameraSafe=()=>{};v.camera.fov=fov;v.camera.updateProjectionMatrix();v.camera.position.set(...position);v.camera.lookAt(...target);v.camera.updateMatrixWorld(true);v.shadowDirty=true;},{position,target,fov});await page.waitForTimeout(450);}
async function changedPixels(a,b){const [raw,other]=await Promise.all([sharp(a).removeAlpha().raw().toBuffer({resolveWithObject:true}),sharp(b).removeAlpha().raw().toBuffer()]);let changed=0;for(let i=0;i<raw.data.length;i+=3)if(Math.abs(raw.data[i]-other[i])+Math.abs(raw.data[i+1]-other[i+1])+Math.abs(raw.data[i+2]-other[i+2])>24)changed++;return changed;}
try{
 await page.goto(base,{timeout:120000});await page.waitForFunction(()=>window.__ROOM_ATELIER__?.ready&&!document.querySelector('#loading'),null,{timeout:240000});
 await page.getByTestId('region-hall').click();
 for(let preset=8;preset<=13;preset++){
  await page.getByTestId('preset-select').selectOption(`hall-preset-${preset}`);
  await page.waitForFunction(i=>window.__ROOM_ATELIER__.store.state.regionPresets.hall.presetId===`hall-preset-${i}`,preset,{timeout:30000});
  await page.waitForFunction(ids=>ids.every(id=>window.__ROOM_ATELIER__.view.visuals.get(id)?.templateKey),expected.map(e=>e[0]),{timeout:90000});
  const data=await page.evaluate(ids=>{const a=window.__ROOM_ATELIER__,hall=a.store.state.objects.filter(o=>o.regionId==='hall'),gl=a.view.renderer.getContext();return {old:hall.filter(o=>['edsTimeline','edsUkraine'].includes(o.assetId)),art:ids.map(id=>hall.find(o=>o.id===id)),models:ids.map(id=>a.view.visuals.get(id)?.templateKey),gl:gl.getError()};},expected.map(e=>e[0]));
  assert.equal(data.old.length,0,`preset ${preset}: obsolete hall signs remain`);assert.equal(data.art.length,6);
  for(let i=0;i<expected.length;i++){const [id,variant,wall]=expected[i];assert(data.art[i],`${preset}: missing ${id}`);assert.equal(data.art[i].assetId,'edsWallArt');assert.equal(data.art[i].variant,variant);assert.equal(data.art[i].wallId,wall);assert(data.models[i]?.startsWith(`edsWallArt-${variant}:`),`${preset}: ${id} production GLB missing`);}
  assert.equal(data.gl,0,`${preset}: WebGL error`);
  const visiblePixels={};for(const p of poses){
   await pose(p);const shot=await page.locator('#viewport canvas').screenshot({path:path.join(output,`hall-${preset}-${p[0]}.png`)});
   if(preset===8){
    await page.evaluate(id=>{const v=window.__ROOM_ATELIER__.view;v.visuals.get(id).root.visible=false;v.shadowDirty=true;},p[4]);await page.waitForTimeout(250);
    const hidden=await page.locator('#viewport canvas').screenshot();
    await page.evaluate(id=>{const v=window.__ROOM_ATELIER__.view;v.visuals.get(id).root.visible=true;v.shadowDirty=true;},p[4]);
    visiblePixels[p[0]]=await changedPixels(shot,hidden);assert(visiblePixels[p[0]]>30,`${p[0]} is not visible in actual scene (${visiblePixels[p[0]]} changed pixels)`);
   }
  }
  report.presets.push({preset,art:data.art,models:data.models,visiblePixels});console.log(`PASS hall-preset-${preset}: six production artworks loaded`);
 }
 // The editor uses its generated textured proxy (rather than a GLB template).
 await page.evaluate(()=>window.__ROOM_ATELIER__.setMode('editor'));
 await page.waitForFunction(ids=>{const a=window.__ROOM_ATELIER__;return a.getMode()==='editor'&&ids.every(id=>{const visual=a.view.visuals.get(id);let textured=false;visual?.root.traverse(o=>{const mats=Array.isArray(o.material)?o.material:[o.material];for(const mat of mats)if(mat?.map?.image&&(mat.transparent||mat.alphaTest>0))textured=true;});return visual?.mode==='editor'&&textured;});},expected.map(e=>e[0]),{timeout:90000});
 for(const [id] of expected){
  const data=await page.evaluate(id=>{const a=window.__ROOM_ATELIER__;a.select(id);return {selected:a.store.state.selection??a.view.selected,visible:a.view.highlight.visible};},id);
  assert(data.visible,`${id}: editor selection highlight missing`);
 }
 await page.locator('#viewport canvas').screenshot({path:path.join(output,'editor-art-selection.png')});
 for(const [name,position,target,id] of [
  ['diagram',[0,1.7,-4.92],[0,1.55,-3.15],'HallArtworkDiagram'],
  ['shipments',[21.5,1.7,-1.6],[21.5,1.5,-5.12],'HallArtworkShipments'],
 ]){
  await page.evaluate(({position,target,id})=>{const a=window.__ROOM_ATELIER__,v=a.view;a.select(id);v.controls.enabled=false;v.controls.minDistance=.1;v.controls.maxPolarAngle=Math.PI*.5;v.controls.target.set(...target);v.camera.position.set(...position);v.camera.lookAt(...target);v.controls.update();v.camera.updateMatrixWorld(true);v.shadowDirty=true;},{position,target,id});
  await page.waitForTimeout(500);await page.locator('#viewport canvas').screenshot({path:path.join(output,`editor-${name}-close.png`)});
 }
 assert.deepEqual(errors,[]);report.status='passed';console.log('PASS editor textures, transparency and selection for all six artworks');
}catch(e){report.status='failed';report.failure=e.stack??String(e);console.error(report.failure);process.exitCode=1;}
finally{await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));await browser.close();}
