import {describe,expect,it} from 'vitest';
import manifest from '../public/assets/architecture/scene-space.json';
import {HALL_PRESETS} from '../src/catalog/presets';
import {configureSpace,getPlacementRoom,getPlacementSurfaces} from '../src/core/space';
import {validatePlacement} from '../src/core/placement';
import {wallGraphicBounds,wallGraphicFor,wallGraphicVisibleArea} from '../src/core/wall-graphics';

describe('Hall entrance artwork',()=>{
 it('keeps varied editable motifs on the hall face, clear of the entrance and plaque, in every hall preset',()=>{
  configureSpace(manifest);const wall=getPlacementSurfaces().find(w=>w.id==='wall-21')!;
  expect(wall.normal).toEqual([0,0,-1]);expect(wall.openings?.some(o=>o.kind==='door')).toBe(true);
  const designs=new Set<string>();
  for(const preset of HALL_PRESETS){
   const objects=preset.objects.filter(o=>o.id.startsWith('hall-entrance-graphic-'));
   if(HALL_PRESETS.slice(8).includes(preset)){
    expect(objects).toHaveLength(0);
    const art=preset.objects.filter(o=>o.assetId==='edsWallArt'&&o.wallId==='wall-21');
    expect(art.map(o=>o.variant).sort((a,b)=>a-b)).toEqual([5,6]);
    continue;
   }
   expect(objects.length).toBeGreaterThanOrEqual(5);designs.add(JSON.stringify(objects.map(o=>[o.variant,o.position,o.graphic])));
   expect(new Set(objects.map(o=>wallGraphicFor(o).width)).size).toBeGreaterThanOrEqual(4);
   expect(objects.every(o=>[1,2,5,6].includes(o.variant)&&wallGraphicFor(o).angle===0)).toBe(true);
   expect(new Set(objects.map(o=>o.variant))).toEqual(new Set([1,2,5,6]));
   expect(objects.filter(o=>o.variant===5||o.variant===11).every(o=>wallGraphicFor(o).angle===0)).toBe(true);
   const plaque=preset.objects.find(o=>o.id==='hall-door-03-plaque')!;
   for(const object of objects){
    expect(object).toMatchObject({assetId:'corporateMotif',wallId:'wall-21',regionId:'hall'});
    const g=wallGraphicFor(object),room=getPlacementRoom(object),bounds=wallGraphicBounds(object,wall);
    expect(validatePlacement(object,preset.objects,room).valid).toBe(true);
    expect(wallGraphicVisibleArea(object,wall,room)).toBeCloseTo(g.width*g.height,5);
    expect(bounds.maxAlong).toBeLessThan(plaque.position[0]-.18);
   }
  }
  expect(designs.size).toBe(8);
 });
});
