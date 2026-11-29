export const TIMER={x:315,y:-61,z:420};
export const annulus=(inner,outer,z0,z1,n=48)=>Array.from({length:n},(_,i)=>[z0,z1].flatMap(z=>[inner,outer].flatMap(r=>[i,i+1].map(k=>[r*Math.cos(k*Math.PI*2/n),r*Math.sin(k*Math.PI*2/n),z]))));
export function fixedParts(s){const z=900-s.height-8;return [
 {type:'box',size:[1050,450,24],pos:[-20,20,-12],material:'bench',tag:'table'},
 ...[-1,1].map(k=>({type:'box',size:[22,22,938],pos:[k*220,110,469],material:'metal',tag:'column'})),
 {type:'box',size:[482,32,24],pos:[0,110,940],material:'metal',tag:'crossbar'},
 {type:'box',size:[40,125,18],pos:[0,48,921],material:'metal',tag:'cantilever'},
 {type:'cylinder',r:90,length:12,pos:[0,0,908],material:'metal',tag:'top-disc'},
 ...[0,1,2].map(i=>({type:'cylinder',r:2.5,length:2,pos:[s.upperRadius*Math.cos(i*2*Math.PI/3),s.upperRadius*Math.sin(i*2*Math.PI/3),915],material:'steel',tag:'upper-anchor-head'})),
 ...[0,1,2].flatMap(i=>annulus(1.2,2.8,-1,1,24).map(v=>({type:'hull',vertices:v.map(([x,y,z])=>[z,y,-x]),pos:[s.upperRadius*Math.cos(i*2*Math.PI/3),s.upperRadius*Math.sin(i*2*Math.PI/3),900.5],tag:'upper-eyelet'}))),
 {type:'box',size:[28,4,940],pos:[-180,-100,470],material:'white',tag:'ruler'},
 {type:'box',size:[72,1,.8],pos:[-124,-100,900],material:'ink',tag:'top-index'},
 {type:'box',size:[1,100,.8],pos:[-88,-50,900],material:'ink',tag:'top-index-link'},
 {type:'box',size:[180,150,18],pos:[-320,-60,9],material:'black',tag:'sample-tray'},
 {type:'box',size:[200,14,130],pos:[-320,40,175],material:'white',tag:'certificate'},
 {type:'box',size:[14,20,110],pos:[-320,40,62],material:'metal',tag:'certificate-post'},
 {type:'box',size:[172,50,174],pos:[TIMER.x,-35,TIMER.z],material:'black',tag:'timer'},
 {type:'box',size:[18,25,333],pos:[TIMER.x,-10,166.5],material:'metal',tag:'timer-stand'},
 {type:'box',size:[150,115,10],pos:[TIMER.x,-10,5],material:'black',tag:'timer-foot'},
 ...[0,1,2].map(i=>({type:'cylinder',r:4,length:z-8,pos:[144*Math.cos(i*2*Math.PI/3),144*Math.sin(i*2*Math.PI/3),(z-8)/2],material:'black',tag:'reference-post'})),
 ...[-1,1].map(k=>({type:'cylinder',r:2,length:18,pos:[140*Math.cos(31*Math.PI/180),k*140*Math.sin(31*Math.PI/180),z+1],material:'steel',tag:'angular-stop'})),
 ...annulus(130,149,-.5,.5).map(vertices=>({type:'hull',vertices,pos:[0,0,z-7.5],material:'white',tag:'reference-ring'}))
 ];}
export function platformParts(s){return [
 {type:'cylinder',r:125,length:8,pos:[0,0,0],tag:'disc'},
 {type:'cylinder',r:24.5,length:12,pos:[0,0,10],tag:'locator'},
 {type:'box',size:[60,1,.8],pos:[-130,-100,8],tag:'index'},
 {type:'box',size:[1,40,.8],pos:[-100,-80,8],tag:'index-link'},
 {type:'box',size:[20,1.5,1],pos:[132,0,1],tag:'angular-index'},
 ...[0,1,2].flatMap(i=>annulus(1.2,2.8,-1,1,24).map(v=>({type:'hull',vertices:v.map(([x,y,z])=>[z,y,-x]),pos:[s.lowerRadius*Math.cos(i*2*Math.PI/3),s.lowerRadius*Math.sin(i*2*Math.PI/3),7.5],tag:'lower-eyelet'}))),
 ...[-1,1].flatMap(k=>[
  {type:'cylinder',r:8,length:5,pos:[0,k*114,6.5],tag:'post-foot'},
  {type:'cylinder',r:3.5,length:71,pos:[0,k*114,44.5],tag:'post'},
  {type:'cylinder',r:6,length:3,pos:[0,k*114,81.5],tag:'post-cap'}])
 ];}
export function clampParts(sign){return [
 {type:'box',size:[40,58,6],pos:[0,sign*79,3],tag:'jaw'},
 ...[-1,1].map(k=>({type:'box',size:[16.2,12,6],pos:[k*11.9,sign*114,3],tag:'jaw'})),
 ...[-1,1].map(k=>({type:'box',size:[7.6,2.2,6],pos:[0,sign*114+k*4.9,3],tag:'jaw'})),
 ...annulus(3.8,8,0,14,32).map(vertices=>({type:'hull',vertices,pos:[0,sign*114,0],tag:'sleeve'})),
 ...annulus(3.8,10.7,14,21,32).map(vertices=>({type:'hull',vertices,pos:[0,sign*114,0],tag:'knob'}))
 ];}
export function sampleParts(){return annulus(25,72,-9,9,64).map(vertices=>({type:'hull',vertices,pos:[0,0,0],tag:'specimen'}));}
