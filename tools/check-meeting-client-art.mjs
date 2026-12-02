/** Check real customer artwork in each new meeting preset without touching user drafts. */
import './browser-path.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const base=process.argv.find(s=>s.startsWith('--url='))?.slice(6)??'http://127.0.0.1:4174/';
const output=path.resolve('test-results/meeting-client-art');await mkdir(output,{recursive:true});
const png=path.resolve('public/assets/brand/client-wall-art/meeting-substation.png');
const {data,info}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
let clear=0,ink=0;for(let i=3;i<data.length;i+=4){if(data[i]===0)clear++;if(data[i]>127)ink++;}
assert(clear>info.width*info.height*.01,'Artwork requires actual transparent background');
assert(ink>info.width*info.height*.01,'Artwork must have visible painted content');

const browser=await chromium.launch({headless:true,args:process.platform==='win32'?['--use-angle=d3d11']:[]});
const context=await browser.newContext({viewport:{width:1440,height:950},deviceScaleFactor:1});
await context.addInitScript(()=>localStorage.setItem('room-atelier-preferences',JSON.stringify({mode:'archviz',quality:'medium',region:'meeting'})));
const page=await context.newPage(),errors=[],report={base,status:'running',presets:[],errors};
page.on('pageerror',e=>errors.push(e.stack??e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`HTTP ${r.status()} ${r.url()}`);});
async function pose(camera,target,fov=70){await page.evaluate(({camera,target,fov})=>{const v=window.__ROOM_ATELIER__.view;v.navigation.setEnabled(false);v.keepCameraSafe=()=>{};v.camera.fov=fov;v.camera.updateProjectionMatrix();v.camera.position.set(...camera);v.camera.lookAt(...target);v.camera.updateMatrixWorld(true);v.shadowDirty=true;},{camera,target,fov});await page.waitForTimeout(450);}
async function changedPixels(a,b){const [raw,other]=await Promise.all([sharp(a).removeAlpha().raw().toBuffer({resolveWithObject:true}),sharp(b).removeAlpha().raw().toBuffer()]);let changed=0;for(let i=0;i<raw.data.length;i+=3)if(Math.abs(raw.data[i]-other[i])+Math.abs(raw.data[i+1]-other[i+1])+Math.abs(raw.data[i+2]-other[i+2])>24)changed++;return changed;}
try{
 await page.goto(base,{timeout:120000});await page.waitForFunction(()=>window.__ROOM_ATELIER__?.ready&&!document.querySelector('#loading'),null,{timeout:240000});
 await page.getByTestId('region-meeting').click();
 for(let preset=16;preset<=21;preset++){
  await page.getByTestId('preset-select').selectOption(`builtin-${preset}`);
  await page.waitForFunction(i=>window.__ROOM_ATELIER__.store.state.regionPresets.meeting.presetId===`builtin-${i}`,preset,{timeout:30000});
  const artwork=await page.evaluate(()=>window.__ROOM_ATELIER__.store.state.objects.filter(o=>o.regionId==='meeting'&&o.assetId==='edsWallArt'&&o.variant===7));
  assert.equal(artwork.length,1,`meeting preset ${preset}: one independently editable artwork expected`);
  const id=artwork[0].id;
  await page.waitForFunction(id=>!!window.__ROOM_ATELIER__.view.visuals.get(id)?.templateKey,id,{timeout:90000});
  const result=await page.evaluate(id=>{const a=window.__ROOM_ATELIER__,objects=a.store.state.objects.filter(o=>o.regionId==='meeting'),art=objects.find(o=>o.id===id),gl=a.view.renderer.getContext();return {art,model:a.view.visuals.get(id)?.templateKey,table:objects.find(o=>o.assetId==='meetingTable'),board:objects.find(o=>o.assetId==='board'&&o.variant===1),bar:objects.find(o=>o.assetId==='windowBar'),rug:objects.find(o=>o.assetId==='rug'),gl:gl.getError()};},id);
  assert(result.model?.startsWith('edsWallArt-7:'),`preset ${preset}: ArchViz GLB did not load`);
  assert(result.table&&result.table.variant>=4,`preset ${preset}: long meeting table missing`);
  assert(result.bar,`preset ${preset}: window bar missing`);
  assert.equal(result.board?.wallId,'near',`preset ${preset}: board should remain on door wall`);
  assert(!result.rug,`preset ${preset}: rug unexpectedly present`);assert.equal(result.gl,0);
  // This view faces the wall adjacent to the window and the door wall, as in the reference photo.
  await pose([-1.85,1.7,-1.5],[2.6,1.45,.1],70);
  const visible=await page.locator('#viewport canvas').screenshot({path:path.join(output,`meeting-${preset}-wall.png`)});
  let pixels;
  if(preset===16){await page.evaluate(id=>{const v=window.__ROOM_ATELIER__.view;v.visuals.get(id).root.visible=false;v.shadowDirty=true;},id);await page.waitForTimeout(300);const hidden=await page.locator('#viewport canvas').screenshot();await page.evaluate(id=>{const v=window.__ROOM_ATELIER__.view;v.visuals.get(id).root.visible=true;v.shadowDirty=true;},id);pixels=await changedPixels(visible,hidden);assert(pixels>500,`Artwork is not visible in actual scene: ${pixels} changed pixels`);}
  if(preset===16||preset===17){await pose([0,1.7,1.8],[0,1.8,-3.05],72);await page.locator('#viewport canvas').screenshot({path:path.join(output,`meeting-${preset}-door-wall.png`)});}
  report.presets.push({preset,...result,changedPixels:pixels});console.log(`PASS builtin-${preset}: artwork loaded on ${result.art.wallId}`);
 }
 await page.evaluate(()=>window.__ROOM_ATELIER__.setMode('editor'));
 const id=await page.evaluate(()=>window.__ROOM_ATELIER__.store.state.objects.find(o=>o.regionId==='meeting'&&o.assetId==='edsWallArt'&&o.variant===7).id);
 await page.waitForFunction(id=>{const a=window.__ROOM_ATELIER__,visual=a.view.visuals.get(id);let textured=false;visual?.root.traverse(o=>{for(const mat of Array.isArray(o.material)?o.material:[o.material])if(mat?.map?.image&&(mat.transparent||mat.alphaTest>0))textured=true;});return a.getMode()==='editor'&&visual?.mode==='editor'&&textured;},id,{timeout:90000});
 const selected=await page.evaluate(id=>{const a=window.__ROOM_ATELIER__;a.select(id);return a.view.highlight.visible;},id);assert(selected,'Editor selection highlight missing');
 await page.locator('#viewport canvas').screenshot({path:path.join(output,'editor-selection.png')});
 assert.deepEqual(errors,[]);report.status='passed';console.log('PASS editor texture, transparency and selection');
}catch(e){report.status='failed';report.failure=e.stack??String(e);console.error(report.failure);process.exitCode=1;}
finally{await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));await browser.close();}
