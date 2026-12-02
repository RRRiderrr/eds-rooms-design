import * as THREE from 'three';
import {assetUrl} from '../assets/materials';
import type {Vec3} from '../core/types';

/** Exact artwork supplied by the customer, split at the blank doorway spaces. */
export const CLIENT_WALL_ART=[
 {index:1,label:'Трансформатор · ілюстрація',file:'transformer.png',width:3.25,height:3.25*504/684},
 {index:2,label:'Відвантажено · показники',file:'shipments-wall.png',width:3,height:3*339/545},
 {index:3,label:'Сонячна станція та EDS',file:'solar.png',width:2.5,height:2.5*494/885},
 {index:4,label:'Наша історія',file:'history.png',width:4.5,height:4.5*333/839},
 {index:5,label:'Будова трансформатора',file:'transformer-diagram.png',width:3,height:3*664/965},
 {index:6,label:'Логотип EDS',file:'logo.png',width:.85,height:.85*88/281},
 {index:7,label:'Енергетична підстанція',file:'meeting-substation.png',width:5.3,height:5.3*775/1455},
] as const;

const cache=new Map<string,THREE.Texture>();
function artworkTexture(file:string):THREE.Texture|undefined{
 if(typeof document==='undefined')return undefined;
 let texture=cache.get(file);
 if(!texture){texture=new THREE.TextureLoader().load(assetUrl(`assets/brand/client-wall-art/${file}`));texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;texture.userData.shared=true;cache.set(file,texture);}
 return texture;
}

export function createClientWallArt(index:number,dimensions:Vec3,proxy:boolean):THREE.Group{
 const data=CLIENT_WALL_ART.find(d=>d.index===index);if(!data)throw new Error(`Невідомий настінний малюнок ${index}`);
 const [w,h]=dimensions,group=new THREE.Group();group.name=`edsWallArt:${index}:${proxy?'editor':'archviz'}`;
 group.userData={assetId:'edsWallArt',variant:index,mode:proxy?'editor':'archviz',dimensions,placement:'wall',customerWallArt:true};
 const mat=new THREE.MeshStandardMaterial({color:0xffffff,map:artworkTexture(data.file)??null,transparent:true,alphaTest:.015,depthWrite:false,roughness:1,metalness:0,side:THREE.FrontSide});
 mat.name='EDS_Customer_Artwork';mat.userData={owned:true,sourcePbr:true,preserveOriginal:true,artworkRole:'print'};
 const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);plane.name='EDS_Customer_Transparent_Print';plane.castShadow=false;plane.receiveShadow=false;group.add(plane);
 if(index===2){
  // Five individually modelled inserts preserve the supplied digits and sit
  // in physical rails, instead of painting the figures onto the wall.
  const bars=new THREE.MeshStandardMaterial({color:'#294b8c',roughness:.62,metalness:.25});bars.name='EDS_Metric_Slot_Rail';bars.userData={owned:true,sourcePbr:true,preserveOriginal:true,artworkRole:'metric-rail'};
  const stripX=453,stripWidth=92,rows=[[47,106],[106,166],[166,226],[226,286],[286,339]];
  for(const [i,[top,bottom]] of rows.entries()){
   const x=((stripX+stripWidth/2)/545-.5)*w,y=(.5-(top+bottom)/2/339)*h,length=w*stripWidth/545,height=h*(bottom-top)/339;
   const insertMaterial=new THREE.MeshStandardMaterial({color:0xffffff,map:artworkTexture(`shipment-insert-${i+1}.png`)??null,transparent:true,alphaTest:.015,depthWrite:false,roughness:1,side:THREE.FrontSide});
   insertMaterial.name=`EDS_Metric_Insert_${i+1}`;insertMaterial.userData={owned:true,sourcePbr:true,preserveOriginal:true,artworkRole:'replaceable-metric'};
   const insert=new THREE.Mesh(new THREE.PlaneGeometry(length,height),insertMaterial);insert.name=`EDS_Replaceable_Metric_${i+1}`;insert.position.set(x,y,.003);insert.castShadow=false;group.add(insert);
   for(const dy of [-height/2,height/2]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(length,.005,.004),bars);rail.name='EDS_Replaceable_Metric_Rail';rail.position.set(x,y+dy,.005);rail.castShadow=false;group.add(rail);
   }
  }
 }
 return group;
}
