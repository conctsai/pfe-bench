// Quasistatic parallel-link poise balance: SI torque, mm geometry.
const g=9.80665,rad=Math.PI/180;
export const BALANCE={
 pivot:[-39,145,68],arm:36,travel:120,panRadius:23,panTop:92,
 coarsePoise:.060,finePoise:.003,coarsePitch:6,finePitch:12,
 // Physical rider zero is clear of the journals. A fixed opposite tare
 // cancels ONLY their constant zero-position moment, not the measured load.
 zeroOffset:22,tareArm:28,tareMass:.0495,
 stiffness:.001*g*.036/rad,holderMass:.00520,
 scaleFace:[117,110,68],pointerArm:146,
 coarseControl:[41,93,23],fineControl:[86,93,23],nameplate:[-1,98.8,27],
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function residualGrams(angle){return -1000*BALANCE.stiffness*angle/(g*BALANCE.arm*.001*Math.cos(angle));}
export function residualAngle(grams){
 let lo=-.12,hi=.12;
 for(let i=0;i<55;i++){const mid=(lo+hi)/2;if(residualGrams(mid)>grams)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export const BALANCE_STOP=Math.abs(residualAngle(3));
export function createMassBalance(){return {coarse:0,fine:0,angle:0,supported:false};}
export function poiseEquivalent(b){
 const B=BALANCE;
 return (B.coarsePoise*(B.zeroOffset+b.coarse*B.coarsePitch)+B.finePoise*(B.zeroOffset+b.fine)-B.tareMass*B.tareArm)/B.arm;
}
export function equilibriumAngle(b,loadKg=0){return clamp(residualAngle(1000*(loadKg-poiseEquivalent(b))),-BALANCE_STOP,BALANCE_STOP);}
export function turnPoise(b,id,turns){
 if(id==='massCoarse')b.coarse=clamp(b.coarse+Math.round(turns),0,20);
 if(id==='massFine')b.fine=clamp(b.fine+turns*BALANCE.finePitch,0,BALANCE.travel);
}
export function panPosition(angle){const B=BALANCE;return [B.pivot[0]-B.arm*Math.cos(angle),B.pivot[1],B.panTop+B.arm*Math.sin(angle)];}
export function beamPoint(p,angle,lower=false){
 const B=BALANCE,c=Math.cos(angle),s=Math.sin(angle);
 return [B.pivot[0]+p[0]*c+p[2]*s,B.pivot[1]+p[1],B.pivot[2]-(lower?26:0)-p[0]*s+p[2]*c];
}
export function balanceReading(b){
 const r=residualGrams(b.angle),q=Math.round(r*10)/10,stop=Math.abs(b.angle)>=BALANCE_STOP-1e-8;
 return {coarse:10*b.coarse,fine:Math.round(b.fine/BALANCE.travel*100)/10,
  residual:q===0?0:q,direction:q===0?0:Math.sign(q),stop:stop?(r>0?'LOAD':'POISE'):null};
}
export function balanceBearings(){
 return [120,180].flatMap((y,i)=>[
  {pos:[-39,y,68],inner:4.03,outer:6,width:4,segments:64,tag:'balance:bearing-upper-'+i},
  {pos:[-39,y,42],inner:2.03,outer:4,width:4,segments:64,tag:'balance:bearing-lower-'+i},
 ]);
}
function bearingSectors(b){
 return Array.from({length:b.segments},(_,i)=>{
  const a=2*Math.PI*i/b.segments,d=2*Math.PI*(i+1)/b.segments;
  const vertices=[];for(const y of [-b.width/2,b.width/2])for(const [r,t]of [[b.inner,a],[b.outer,a],[b.outer,d],[b.inner,d]])vertices.push([r*Math.cos(t),y,r*Math.sin(t)]);
  return {type:'hull',vertices,pos:b.pos,tag:b.tag+':sector-'+i,material:'steel',bearing:b.tag};
 });
}
export function balanceFixtures(){
 const B=BALANCE;
 return [
  {type:'box',size:[230,94,10],pos:[0,144,5],tag:'balance:base',material:'black'},
  // Two open pedestals, outside both rider sweeps. The crossbars support
  // annular journals, never a solid post through a moving rider or axle.
  ...[120,180].flatMap((y,i)=>[
   ...[-10,10].map((x,j)=>({type:'box',size:[4,8,56],pos:[B.pivot[0]+x,y,38],tag:'balance:pedestal-'+i+'-'+j,material:'metal'})),
   ...[37,61].map((z,j)=>({type:'box',size:[24,8,3],pos:[B.pivot[0],y,z],tag:'balance:crossbar-'+i+'-'+j,material:'metal'})),
  ]),
  ...balanceBearings().flatMap(bearingSectors),
  {type:'box',size:[130,8,42],pos:[47,103,25],tag:'balance:controls',material:'black'},
  {type:'box',size:[28,4,24],pos:[117,112.1,68],tag:'balance:scale',material:'white'},
  {type:'box',size:[4,4,47],pos:[108,114,33.5],tag:'balance:scale-post',material:'metal'},
  ...[B.coarseControl,B.fineControl].map((pos,i)=>({type:'cylinder',r:9,length:10.2,pos,axis:'y',tag:'balance:knob'+i,material:'black'})),
 ];
}
function poiseWalls(b,coarse){
 const B=BALANCE,name=coarse?'coarse-poise':'fine-poise',x=B.zeroOffset+(coarse?b.coarse*6:b.fine),y=coarse?13:-9;
 const [length,width,height,wall]=coarse?[20,24,18,5]:[8,13,14,2.5];
 const pieces=[];
 for(const side of [-1,1]){
  pieces.push({size:[length,wall,height],p:[x,y+side*(width-wall)/2,0],suffix:'side'+side});
  pieces.push({size:[length,width-2*wall,(height-4)/2],p:[x,y,side*(height+4)/4],suffix:'cap'+side});
 }
 const to=coarse?30:-13,from=Math.sign(to)*(width/2-.25);
 pieces.push({size:[.45,Math.abs(to-from),.25],p:[x,y+(to+from)/2,1],suffix:'index-stem',material:'ink'});
 return pieces.map(f=>({type:'box',size:f.size,pos:beamPoint(f.p,b.angle),rotationY:b.angle,tag:'balance:'+name+':'+f.suffix,assembly:name,material:f.material??'metal'}));
}
export function movingBalanceFixtures(b){
 const B=BALANCE,p=panPosition(b.angle),rot=b.angle;
 const box=(size,local,tag,lower=false,material='metal')=>({type:'box',size,pos:beamPoint(local,rot,lower),rotationY:rot,tag:'balance:'+tag,assembly:lower?'lower-frame':'upper-frame',material});
 const cyl=(r,length,local,tag,lower=false,material='metal')=>({type:'cylinder',r,length,axis:'y',pos:beamPoint(local,rot,lower),rotationY:rot,tag:'balance:'+tag,assembly:lower?'lower-frame':'upper-frame',material});
 return [
  {type:'cylinder',r:B.panRadius,length:2,pos:[p[0],p[1],p[2]-1],tag:'balance:pan',assembly:'pan',material:'metal'},
  {type:'cylinder',r:2,length:48,pos:[p[0],p[1],p[2]-26],tag:'balance:pan-link',assembly:'pan',material:'steel'},
  box([38,8,3],[-18,0,0],'load-arm'),box([38,8,3],[-18,0,0],'parallel-arm',true),
  cyl(4,86,[0,-4,0],'upper-axle'),cyl(2,68,[0,5,0],'lower-axle',true),
  box([30,4,3],[-14,-45,0],'tare-arm'),cyl(11,15,[-B.tareArm,-45,0],'fixed-countertare',false,'brass'),
  ...[13,-9].map((y,i)=>box([B.zeroOffset+B.travel+6,7,3],[(B.zeroOffset+B.travel)/2,y,0],'rail'+i)),
  ...[39,-22].map((y,i)=>box([132,10,1],[B.zeroOffset+63,y,0],'rule'+i,false,'white')),
  box([2,36,2],[0,-18,0],'pointer-bracket'),box([B.pointerArm-4,.5,.5],[(B.pointerArm-4)/2,-35.3,0],'pointer-blade',false,'ink'),
  ...poiseWalls(b,true),...poiseWalls(b,false),
 ];
}
