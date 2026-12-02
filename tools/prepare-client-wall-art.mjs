// Split the supplied transparent EDS artwork at the intentional blank spaces.
// Each piece stays editable and can be placed on the correct side of a doorway.
import sharp from 'sharp';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const source=path.join(root,'assets-src/brand/client-wall-art');
const output=path.join(root,'public/assets/brand/client-wall-art');
await mkdir(output,{recursive:true});
const parts=[
 {variant:1,source:1,left:0,top:0,width:1000,height:598,name:'transformer'},
 {variant:2,source:1,left:1000,top:0,width:970,height:598,name:'shipments'},
 {variant:3,source:3,left:0,top:0,width:995,height:627,name:'solar'},
 {variant:4,source:3,left:995,top:0,width:971,height:627,name:'history'},
 {variant:5,source:2,left:390,top:0,width:1086,height:768,name:'transformer-diagram'},
 {variant:6,source:2,left:0,top:0,width:390,height:300,name:'logo'},
];
for(const part of parts){
 const input=await readFile(path.join(source,`опенспейс${part.source}.png`));
 const crop=await sharp(input).extract({left:part.left,top:part.top,width:part.width,height:part.height}).png().toBuffer();
 const {data,info}=await sharp(crop).trim({background:'#00000000',threshold:1}).png().toBuffer({resolveWithObject:true});
 await writeFile(path.join(output,`${part.name}.png`),data);
 console.log(part.variant,part.name,info.width,info.height,(info.width/info.height).toFixed(4));
}
// Preserve the exact five reference numbers as removable transparent inserts.
// The rest remains a separate transparent wall graphic. Slots have no opaque
// white panel; the wall remains visible around the original blue glyphs.
const shipment=await readFile(path.join(output,'shipments.png'));
const stripX=453,stripWidth=92, rows=[[47,106],[106,166],[166,226],[226,286],[286,339]];
for(const [i,[top,bottom]] of rows.entries()){
 const insert=await sharp(shipment).extract({left:stripX,top,width:stripWidth,height:bottom-top}).png().toBuffer();
 await writeFile(path.join(output,`shipment-insert-${i+1}.png`),insert);
}
const mask=Buffer.from(`<svg width="545" height="339"><rect x="453" y="47" width="92" height="292" fill="white"/></svg>`);
await sharp(shipment).composite([{input:mask,blend:'dest-out'}]).png().toFile(path.join(output,'shipments-wall.png'));
// Keep the supplied meeting-room composition byte-for-byte: its transparent
// margins and cropped right/bottom edges are part of the reference design.
await writeFile(path.join(output,'meeting-substation.png'),await readFile(path.join(source,'переговорка1.png')));
