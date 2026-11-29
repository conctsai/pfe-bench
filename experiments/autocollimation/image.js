import {RETURN_HEAD as HEAD} from './geometry.js';
import {traceReturn} from './physics.js';

const W=384,BG=15,PIXEL=HEAD.screenSize/W,ENERGY=4300;
const sigma=.16/PIXEL,extent=Math.ceil(3.8*sigma);
const TRANSFER_SCALE=44,TRANSFER_KNEE=1.5;

function weights(center){
 const min=Math.floor(center)-extent,length=2*extent+2;
 const values=Array.from({length},(_,i)=>Math.exp(-.5*((min+i-center)/sigma)**2));
 const total=values.reduce((a,b)=>a+b,0);
 return {min,values:values.map(v=>v/total)};
}

function rasterize(hits){
 const exposure=new Float32Array(W*W);
 for(const {u,v,weight} of hits){
  const xs=weights((u+HEAD.screenSize/2)/PIXEL-.5),ys=weights((HEAD.screenSize/2-v)/PIXEL-.5);
  ys.values.forEach((y,j)=>{
   const row=ys.min+j;
   if(row<0||row>=W)return;
   xs.values.forEach((x,i)=>{
    const col=xs.min+i;
    if(col>=0&&col<W)exposure[row*W+col]+=weight*ENERGY*x*y;
   });
  });
 }
 const pixels=new Uint8Array(W*W);
 for(let i=0;i<pixels.length;i++){
  // A fixed low-light transfer makes the diffuse wings visible without
  // changing the relative exposure of successive observations.
  const level=TRANSFER_SCALE*Math.log1p(exposure[i]/TRANSFER_KNEE);
  pixels[i]=Math.min(255,BG+Math.round(level));
 }
 return {pixels,width:W,height:W};
}

function read({pixels}){
 let flux=0,u=0,v=0,squared=0,clipped=false;
 for(let i=0;i<pixels.length;i++){
  const level=pixels[i]-BG;
  if(level<=0)continue;
  const value=TRANSFER_KNEE*Math.expm1(level/TRANSFER_SCALE);
  const x=i%W,y=Math.floor(i/W);
  const a=(x+.5)*PIXEL-HEAD.screenSize/2,b=HEAD.screenSize/2-(y+.5)*PIXEL;
  flux+=value;u+=value*a;v+=value*b;squared+=value*(a*a+b*b);
  clipped ||= x<2||x>=W-2||y<2||y>=W-2||pixels[i]===255;
 }
 if(!flux||clipped)return null;
 const centroid=[u/flux,v/flux];
 const rms=Math.sqrt(Math.max(0,squared/flux-centroid[0]**2-centroid[1]**2));
 return {centroid,rms,flux:flux/ENERGY};
}

export function createReturnObserver(state){
 let key='',cached=null,reading=null;
 function image(){
  const next=JSON.stringify([state.power,Object.values(state.devices).map(d=>[d.x,d.y,d.z,d.angles])]);
  if(next!==key){
   key=next;cached=rasterize(traceReturn(state));reading=read(cached);
  }
  return cached;
 }
 return {image,reading(){image();return reading;}};
}
