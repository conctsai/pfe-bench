import {traceObjectPoint} from './physics.js';
import {rasterize,imageReading} from './pinhole-raster.js';
import {PINHOLE_RADIUS} from './geometry.js';

export function createScreenObserver(state){
 const cache=new Map();
 function image(id){
  const key=JSON.stringify([state.power,state.devices,state.glass,state.negativeGlass]);
  if(cache.get(id)?.key===key)return cache.get(id).image;
  const pupilCount=256,origins=[[0,0]];
  for(let i=0;i<6;i++)origins.push([PINHOLE_RADIUS*Math.cos(i*Math.PI/3),PINHOLE_RADIUS*Math.sin(i*Math.PI/3)]);
  const hits=[];
  if(state.power)for(const [y,z]of origins){
   for(const hit of traceObjectPoint(state,y,z,pupilCount,id))hits.push({y:hit[0],z:hit[1],weight:1/(origins.length*pupilCount)});
  }
  const result=rasterize(hits);
  cache.set(id,{key,image:result});
  return result;
 }
 return {image,reading:id=>imageReading(image(id))};
}
