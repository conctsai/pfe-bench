// Millimetres. The contact station surrounds the ORIGINAL vertical tensile wire.
// No coupon is created. A side-supported XY slide withdraws the jaws for zero.
export const AXIS_Z=60,PITCH=.5,RANGE=25,SPINDLE_R=3.175;
export const X_TRAVEL=6,Y_TRAVEL=50,X_PITCH=.5,Y_PITCH=2.5;
export const GAP=.0002,LIMIT=.0008;
export const stationOrigin=s=>[s.layout.wx-4,s.layout.wy-50,440];
export const atStation=(s,p)=>p.map((v,i)=>v+stationOrigin(s)[i]);
export const boxVertices=s=>[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x*s[0]/2,y*s[1]/2,z*s[2]/2])));
export function tubeSectors(x0,x1,inner,outer0,outer1=outer0,n=48){
 return Array.from({length:n},(_,i)=>[x0,x1].flatMap((x,j)=>[inner,j?outer1:outer0].flatMap(r=>[i,i+1].map(k=>[x,-r*Math.cos(k*2*Math.PI/n),AXIS_Z+r*Math.sin(k*2*Math.PI/n)]))));
}
export function frameSectors(){
 const a=Math.PI+.3,b=2*Math.PI-.6,n=48;
 // Horizontal C frame: the vertical wire clears the throat all the way through.
 return Array.from({length:n},(_,i)=>[-4,4].flatMap(z=>[27,36].flatMap(r=>[i,i+1].map(k=>[10+r*Math.cos(a+(b-a)*k/n),4+r*Math.sin(a+(b-a)*k/n),60+z]))));
}
export function micrometerSolids(){
 const base=[
  {type:'box',size:[28,28,6],pos:[110,130,-419],tag:'mast-foot',material:'black'},
  {type:'cylinder',r:8,length:412,pos:[110,130,-210],axis:'z',tag:'mast',material:'steel'},
  {type:'box',size:[96,182,8],pos:[80,53,0],tag:'shelf',material:'black'},
  ...[52,101].flatMap(x=>[
   {type:'cylinder',r:3,length:100,pos:[x,25,12],axis:'y',tag:'y-rail',material:'steel'},
   ...[-25,75].map(y=>({type:'box',size:[10,8,8],pos:[x,y,8],tag:'rail-foot',material:'black'}))
  ]),
  ...[-12,62].map(y=>({type:'box',size:[72,2,11],pos:[77,y,20],tag:'y-stop',material:'black'})),
  {type:'cylinder',r:2,length:126,pos:[77,23,12],axis:'y',tag:'y-screw',material:'steel'},
  {type:'cylinder',r:7,length:8,pos:[77,-44,12],axis:'y',tag:'traverse',material:'black'},
  {type:'box',size:[90,32,1],pos:[80,110,4.5],tag:'nameplate',material:'white'}
 ];
 const carrier=[
  {type:'box',size:[72,22,9],pos:[77,0,21],tag:'y-carrier',material:'metal'},
  ...[-7,7].map(y=>({type:'cylinder',r:2.5,length:90,pos:[77,y,28],axis:'x',tag:'x-rail',material:'steel'})),
  ...[29,91].map(x=>({type:'box',size:[2,24,10],pos:[x,0,36],tag:'x-stop',material:'black'})),
  {type:'cylinder',r:2,length:78,pos:[65,0,28],axis:'x',tag:'x-screw',material:'steel'},
  {type:'cylinder',r:6,length:8,pos:[108,0,28],axis:'x',tag:'cross',material:'black'}
 ];
 const fixed=[
  {type:'box',size:[54,24,10],pos:[57,0,36],tag:'x-carriage',material:'metal'},
  {type:'box',size:[8,8,13],pos:[35,0,47.5],tag:'barrel-support',material:'black'},
  ...frameSectors().map(vertices=>({type:'hull',vertices,tag:'frame',material:'blue'})),
  {type:'box',size:[10,10,8],pos:[35,-9.5,60],tag:'frame-neck',material:'blue'},
  {type:'cylinder',r:6.35,length:8,pos:[-18,0,60],axis:'x',tag:'anvil-neck',material:'metal'},
  {type:'cylinder',r:SPINDLE_R,length:14,pos:[-7,0,60],axis:'x',tag:'anvil',material:'steel'},
  ...tubeSectors(32,71,3.35,6).map(vertices=>({type:'hull',vertices,tag:'sleeve',material:'steel'})),
  {type:'cylinder',r:2.5,length:5,pos:[36,0,68],axis:'z',tag:'lock',material:'black'}
 ];
 const moving=[
  {type:'cylinder',r:SPINDLE_R,length:75,pos:[37.5,0,60],axis:'x',tag:'spindle',material:'steel'},
  ...tubeSectors(45,53,6.4,6.6,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  ...tubeSectors(53,74,6.4,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  {type:'cylinder',r:8.5,length:3,pos:[75.5,0,60],axis:'x',calibrated:true,tag:'thimble',material:'black'},
  {type:'cylinder',r:3,length:3,pos:[78.5,0,60],axis:'x',calibrated:true,tag:'ratchet-shaft',material:'steel'},
  {type:'cylinder',r:5.5,length:10,pos:[85,0,60],axis:'x',calibrated:true,tag:'ratchet',material:'black'}
 ];
 return {base,carrier,fixed,moving};
}
