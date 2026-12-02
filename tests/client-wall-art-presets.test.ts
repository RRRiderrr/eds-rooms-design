import {beforeAll,describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {HALL_PRESETS} from '../src/catalog/presets';
import {getVariant} from '../src/catalog/catalog';
import {getPaintableBounds} from '../src/core/wall-paint';
import {configureSpace,getPlacementRoom} from '../src/core/space';
import {validatePlacement} from '../src/core/placement';

describe('Customer wall compositions in new hall presets',()=>{
 beforeAll(()=>configureSpace(JSON.parse(readFileSync(new URL('../public/assets/architecture/scene-space.json',import.meta.url),'utf8'))));
 it('replaces only the old displays and mounts each supplied image on its intended wall bay',()=>{
  const layout:[number,string,number,number][]=[
   [3,'wall-38',-23.34,-20.60], [4,'wall-38',-18.80,-13.40],
   [1,'wall-38',12.50,17.70], [2,'wall-38',19.55,23.80],
   [5,'wall-21',-2.60,.60], [6,'wall-21',1.45,2.45],
  ];
  for(const config of HALL_PRESETS.slice(8)){
   expect(config.objects.filter(o=>['edsTimeline','edsUkraine'].includes(o.assetId)),config.presetId).toHaveLength(0);
   const artworks=config.objects.filter(o=>o.assetId==='edsWallArt');expect(artworks,config.presetId).toHaveLength(6);
   for(const [variant,wallId,min,max] of layout){
    const object=artworks.find(o=>o.variant===variant)!;expect(object,`${config.presetId}:${variant}`).toBeDefined();
    expect(object.wallId).toBe(wallId);const [w,h]=getVariant(object.assetId,variant).dimensions;
    expect(object.position[0]-w/2).toBeGreaterThanOrEqual(min);expect(object.position[0]+w/2).toBeLessThanOrEqual(max);
    const bounds=getPaintableBounds(wallId)!;expect(object.position[1]-h/2).toBeGreaterThanOrEqual(bounds.minY);
    expect(object.position[1]+h/2).toBeLessThanOrEqual(bounds.maxY);
    expect(validatePlacement(object,config.objects,getPlacementRoom(object)),`${config.presetId}:${variant}`).toEqual({valid:true});
   }
  }
 });
});
