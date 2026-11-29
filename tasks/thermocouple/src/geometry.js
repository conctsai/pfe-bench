// Shared physical dimensions, in mm. Custom teaching apparatus, not vendor CAD.
import {galvanometerFixtures} from './galvanometer.js';
export const BATH={inner:36,outer:39,bottom:12,top:122,water:105,holderZ:125};
export const BATHS=[['ice',-230],['A',-115],['B',0],['C',115],['X',230]].map(([id,x])=>({id,x,y:35}));
export const STEP_BATHS=[{id:'R',x:-135,y:55},{id:'H',x:218,y:55}];
export const STEP_TIMER={x:-180,y:-179,z:75,scale:.79};
export const RACK={cold:[-355,-130],hot:[-305,-130]};
export function annulus(inner,outer,z0,z1,n=64){return Array.from({length:n},(_,i)=>[z0,z1].flatMap(z=>[inner,outer].flatMap(r=>[i,i+1].map(k=>[r*Math.cos(k*Math.PI*2/n),r*Math.sin(k*Math.PI*2/n),z]))));}
export function fixtures(baths=BATHS,withTimer=false,optical=false){
 const out=[{type:'box',size:[840,460,24],pos:[-30,0,-12],tag:'table',material:'bench'},
  ...(optical?galvanometerFixtures():[{type:'box',size:[230,105,140],pos:[45,-125,75],tag:'meter',material:'black'}]),
  {type:'box',size:[105,60,8],pos:[-330,-130,4],tag:'rack-base',material:'black'}];
 for(const b of baths){
  out.push({type:'cylinder',r:43,length:12,pos:[b.x,b.y,6],tag:b.id+':base',material:'black'});
  for(const vertices of annulus(BATH.inner,BATH.outer,12,122))out.push({type:'hull',vertices,pos:[b.x,b.y,0],tag:b.id+':wall',material:'glass'});
  for(const vertices of annulus(35.8,40.2,120.5,123.5))out.push({type:'hull',vertices,pos:[b.x,b.y,0],tag:b.id+':rim',material:'metal'});
  out.push({type:'box',size:[40,2,22],pos:[b.x,b.y-40,44],tag:b.id+':label',material:'white'});
  for(const vertices of annulus(4,10,123,127))out.push({type:'hull',vertices,pos:[b.x,b.y,0],tag:b.id+':holder',material:'metal'});
  for(const y of [-24.5,24.5])out.push({type:'box',size:[8,29,4],pos:[b.x,b.y+y,125],tag:b.id+':brace',material:'metal'});
  if(b.id!=='X'){
   out.push({type:'box',size:[62,18,27],pos:[b.x,b.y-48,93],tag:b.id+':thermometer',material:'black'},
    {type:'box',size:[5,10,73],pos:[b.x-24,b.y-39,48.5],tag:b.id+':thermometer-stand',material:'metal'},
    {type:'cylinder',r:1.4,length:70,pos:[b.x-24,b.y,80],tag:b.id+':standard-stem',material:'steel'});
  }
 }
 if(withTimer){
  const {x,y,z,scale}=STEP_TIMER;
  out.push({type:'box',size:[172,50,174].map(v=>v*scale),pos:[x,y+26*scale,z],tag:'timer-cabinet',hidden:true},
   {type:'cylinder',r:75*scale,length:5*scale,axis:'y',pos:[x,y-1.6*scale,z+12*scale],tag:'timer-face',hidden:true});
  for(const dx of [-40,40])out.push({type:'cylinder',r:10*scale,length:7*scale,axis:'y',
   pos:[x+dx*scale,y-3*scale,z-65*scale],tag:'timer-button',hidden:true});
  for(const dx of [-51,51])out.push({type:'box',size:[18,31,7],pos:[x+dx,y+24,3.5],tag:'timer-foot',material:'rubber'});
 }
 for(const [id,[x,y]]of Object.entries(RACK)){
  out.push({type:'box',size:[5,5,64],pos:[x,y+18,40],tag:'rack-post',material:'metal'},
   {type:'box',size:[6,14,4],pos:[x,y+11,70],tag:'rack-bridge',material:'metal'});
  for(const vertices of annulus(3,7,68,72))out.push({type:'hull',vertices,pos:[x,y,0],tag:'rack-guide',material:'metal'});
 }
 return out;
}
export const PROBE_PARTS=[{type:'shaft',r:1.5,length:97,pos:[0,0,49.5]}, {type:'box',size:[14,14,24],pos:[0,0,110]}, {type:'shaft',r:3,length:8,pos:[0,0,126]}];
