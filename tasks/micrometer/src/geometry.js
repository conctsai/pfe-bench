// Millimetres. These solids are shared by rendering and collision queries.
export const AXIS_Z=60,PITCH=.5,RANGE=25,SPINDLE_R=3.175;
export const boxVertices=s=>[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x*s[0]/2,y*s[1]/2,z*s[2]/2])));
export function tubeSectors(x0,x1,inner,outer0,outer1=outer0,n=64){
 return Array.from({length:n},(_,i)=>[x0,x1].flatMap((x,j)=>[inner,j?outer1:outer0].flatMap(r=>[i,i+1].map(k=>[x,-r*Math.cos(k*2*Math.PI/n),AXIS_Z+r*Math.sin(k*2*Math.PI/n)]))));
}
export function frameSectors(){
 const a=Math.PI+.3,b=2*Math.PI-.3,n=48;
 return Array.from({length:n},(_,i)=>[-4,4].flatMap(y=>[27,36].flatMap(r=>[i,i+1].map(k=>[10+r*Math.cos(a+(b-a)*k/n),y,64+r*Math.sin(a+(b-a)*k/n)]))));
}
export function solids(kind='mechanical'){
 const fixed=[{type:'box',size:[220,180,8],pos:[35,0,-4],tag:'table',material:'bench'},
  {type:'box',size:[35,22,4],pos:[10,0,2],tag:'base',material:'black'},
  {type:'box',size:[10,10,23],pos:[10,0,15.5],tag:'stand',material:'black'},
  {type:'box',size:[14,12,2],pos:[10,0,27],tag:'frame-clamp',material:'black'},
  ...[-5,5].map(y=>({type:'box',size:[14,2,4],pos:[10,y,29],tag:'frame-clamp',material:'black'})),
  ...frameSectors().map(vertices=>({type:'hull',vertices,tag:'frame',material:'blue'})),
  {type:'cylinder',r:6.35,length:8,pos:[-18,0,60],axis:'x',tag:'anvil-neck',material:'metal'},
  {type:'cylinder',r:SPINDLE_R,length:14,pos:[-7,0,60],axis:'x',tag:'anvil',material:'steel'},
  ...tubeSectors(32,71,3.35,6).map(vertices=>({type:'hull',vertices,tag:'sleeve',material:'steel'})),
  {type:'box',size:[30,54,4],pos:[10,0,2],tag:'rest-base',material:'black'},
  {type:'cylinder',r:2.5,length:5,pos:[36,0,68],axis:'z',tag:'lock',material:'black'},
  {type:'box',size:[8,10,16],pos:[19,-25,10],tag:'rest-gearbox',material:'black'},
  {type:'cylinder',r:5,length:5,pos:[19,-33,12],axis:'y',tag:'support-knob',material:'black'},
  {type:'cylinder',r:1.5,length:1,pos:[19,-30,12],axis:'y',tag:'support-shaft',material:'metal'}];
 if(kind==='digital')fixed.push({type:'box',size:[28,12,20],pos:[30,-14,60],tag:'display',material:'black'},
  {type:'box',size:[9,5,9],pos:[34,-5.5,50],tag:'display-bracket',material:'metal'},
  ...[['zero',23],['power',36]].map(([tag,x])=>({type:'cylinder',r:2,length:1.2,pos:[x,-20.5,54],axis:'y',tag,material:'rubber'})));
 const moving=[{type:'cylinder',r:SPINDLE_R,length:75,pos:[37.5,0,60],axis:'x',tag:'spindle',material:'steel'},
  ...tubeSectors(45,53,6.4,6.6,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  ...tubeSectors(53,74,6.4,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  {type:'cylinder',r:8.5,length:3,pos:[75.5,0,60],axis:'x',calibrated:true,tag:'thimble',material:'black'},
  {type:'cylinder',r:3,length:3,pos:[78.5,0,60],axis:'x',calibrated:true,tag:'ratchet-shaft',material:'steel'},
  {type:'cylinder',r:5.5,length:10,pos:[85,0,60],axis:'x',calibrated:true,tag:'ratchet',material:'black'}];
 const support=[-18,18].flatMap(y=>[{type:'box',size:[14,10,2],pos:[7,y,-1],tag:'support',material:'black'},
  {type:'cylinder',r:2,length:1,pos:[12,y,0],axis:'z',tag:'support-stem',material:'steel'}]);
 return {fixed,moving,support};
}
