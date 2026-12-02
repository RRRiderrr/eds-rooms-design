import {describe,it,expect} from 'vitest';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {CLIENT_WALL_ART,createClientWallArt} from '../src/catalog/client-wall-art';
import {getVariant} from '../src/catalog/catalog';
import {Mesh} from 'three';

const dir=new URL('../public/assets/brand/client-wall-art/',import.meta.url);
describe('Customer-supplied wall art',()=>{
 it('keeps all six parts as transparent images, preserving the supplied proportions',async()=>{
  for(const art of CLIENT_WALL_ART){
   const image=sharp(await readFile(new URL(art.file,dir))),meta=await image.metadata();
   expect(meta.hasAlpha,art.file).toBe(true);expect(meta.width!/meta.height!,art.file).toBeCloseTo(art.width/art.height,4);
   const {data,info}=await image.ensureAlpha().raw().toBuffer({resolveWithObject:true});
   let clear=0,visible=0;for(let i=3;i<data.length;i+=info.channels){if(data[i]===0)clear++;if(data[i]>220)visible++;}
   expect(clear,`${art.file} needs a see-through wall`).toBeGreaterThan(100);expect(visible,art.file).toBeGreaterThan(100);
  }
 });
 it('preserves the supplied meeting-room illustration byte for byte, including its transparent edges',async()=>{
  const original=await readFile(new URL('../assets-src/brand/client-wall-art/переговорка1.png',import.meta.url));
  const displayed=await readFile(new URL('meeting-substation.png',dir));
  expect(displayed.equals(original)).toBe(true);
  const variant=getVariant('edsWallArt',7);expect(variant.dimensions[0]).toBe(5.3);
  expect(variant.dimensions[0]/variant.dimensions[1]).toBeCloseTo(1455/775,6);
  for(const proxy of [false,true]){
   const group=createClientWallArt(7,variant.dimensions,proxy),mesh=group.getObjectByName('EDS_Customer_Transparent_Print') as Mesh;
   expect(mesh).toBeDefined();expect(mesh.castShadow).toBe(false);
  }
 });
 it('reconstructs the original metric print from five independently mounted inserts',async()=>{
  const original=await sharp(await readFile(new URL('shipments.png',dir))).ensureAlpha().raw().toBuffer();
  const rows=[[47,106],[106,166],[166,226],[226,286],[286,339]];
  const layers=await Promise.all(rows.map(async([top],i)=>({input:await readFile(new URL(`shipment-insert-${i+1}.png`,dir)),left:453,top})));
  const rebuilt=await sharp(await readFile(new URL('shipments-wall.png',dir))).composite(layers).ensureAlpha().raw().toBuffer();
  expect(rebuilt.equals(original)).toBe(true);
  for(const mode of [false,true]){
   const group=createClientWallArt(2,getVariant('edsWallArt',2).dimensions,mode);
   const insertNames:string[]=[],rails:string[]=[];group.traverse(o=>{if(o instanceof Mesh&&o.name.startsWith('EDS_Replaceable_Metric_'))(o.name==='EDS_Replaceable_Metric_Rail'?rails:insertNames).push(o.name);});
   expect(insertNames).toHaveLength(5);expect(rails).toHaveLength(10);
  }
 });
});
