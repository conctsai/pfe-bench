import {RTD_CERT} from './rtd-circuit.js';
// Custom teaching apparatus dimensions in mm; no manufacturer CAD is implied.
export const SPECIMEN={r:12,height:32,shaftR:1.2,shaftLength:86,shaftZ:59,gripR:6,gripLength:16,gripZ:110};
export const HOT={x:-175,y:35,inner:39,outer:43,bottom:18,top:114,water:98,rack:24};
export const CUP={x:145,y:35,inner:28,outer:36,bottom:18,top:112,rack:25};
export const STIRRER={size:[18,3,3],pos:[CUP.x,CUP.y,20]};
export const WATER_PROBE={tip:24,bulbLength:4}; // active region of the existing fixed stem
export const PLAQUE={size:[120,68,2],pos:[-242,-123,1],face:[-242,-123,2.1]};
export function annulus(inner,outer,z0,z1,n=64){return Array.from({length:n},(_,i)=>[z0,z1].flatMap(z=>[inner,outer].flatMap(r=>[i,i+1].map(k=>[r*Math.cos(k*Math.PI*2/n),r*Math.sin(k*Math.PI*2/n),z]))));}
export function fixtures(instrument={}){
 const a=[{type:'box',size:[750,410,24],pos:[-15,0,-12],tag:'table',material:'bench'},
  {type:'box',size:PLAQUE.size,pos:PLAQUE.pos,tag:'calibration-plaque',material:'metal'},
  {type:'box',size:[112,92,12],pos:[CUP.x,CUP.y,6],tag:'stirrer-base',material:'black'},
  {type:'box',size:[116,108,12],pos:[HOT.x,HOT.y,6],tag:'hot-base',material:'black'},
  {type:'box',size:[290,78,72],pos:[0,-119,36],tag:'instrument',material:'black'}];
 if(instrument.rtd)a.push({type:'box',size:RTD_CERT.size,pos:RTD_CERT.pos,tag:'rtd-certificate',material:'metal'});
 for(const [x,r,z=20]of [[82,9],[124,7],[-20,6],[22,6],...(instrument.rtd?[[-90,6,9],[0,6,9]]:[])]){
  a.push({type:'cylinder',r:r+.7,length:10,pos:[x,-165,z],axis:'y',tag:'control:knob',material:'black'});
  a.push({type:'cylinder',r:3,length:8,pos:[x,-160,z],axis:'y',tag:'control:shaft',material:'steel'});
 }
 for(const [id,b]of [['hot',HOT],['cup',CUP]]){
  a.push({type:'cylinder',r:b.outer,length:6,pos:[b.x,b.y,15],tag:id+':floor',material:'metal'});
  for(const v of annulus(b.inner,b.outer,18,b.top))a.push({type:'hull',vertices:v,pos:[b.x,b.y,0],tag:id+':wall',material:id==='hot'?'glass':'white'});
  for(const v of annulus(b.inner-.3,b.outer+1, b.top-1,b.top+1))a.push({type:'hull',vertices:v,pos:[b.x,b.y,0],tag:id+':rim',material:'metal'});
  // The small specimen platform keeps metal clear of the stir bar and bulb.
  a.push({type:'cylinder',r:15,length:2,pos:[b.x,b.y,b.rack-1],tag:id+':platform',material:'steel'});
  for(const angle of [0,120,240]){const q=angle*Math.PI/180;a.push({type:'cylinder',r:1.4,length:b.rack-20,pos:[b.x+12*Math.cos(q),b.y+12*Math.sin(q),19+(b.rack-20)/2],tag:id+':rack-foot',material:'metal'});}
  // Thermometer bulb and stem are outside the specimen's clear insertion path.
  a.push({type:'cylinder',r:1.4,length:108,pos:[b.x+21,b.y,78],tag:id+':probe',material:'steel'});
  a.push({type:'box',size:[24,8,180],pos:[b.x+46,b.y+6,126],tag:id+':scale',material:'white'});
  a.push({type:'box',size:[29,6,5],pos:[b.x+33.5,b.y+6,131],tag:id+':probe-arm',material:'metal'});
  if(instrument.thermometer==='analog')a.push({type:'cylinder',r:1.2,length:162,pos:[b.x+50.1,b.y+.7,126],tag:id+':capillary',material:'glass'});
 }
 return a;
}
