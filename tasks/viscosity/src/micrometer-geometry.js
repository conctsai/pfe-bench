// Task-local adaptation of the frozen official micrometer geometry.
// Its measuring faces, frame, sleeve, thimble, ratchet and lock retain native mm.
export const AXIS_Z=60,PITCH=.5,RANGE=25,SPINDLE_R=3.175;
// Raw axial head with a symmetric right-angle V fixture. These are apparatus
// dimensions, never inferred from a specimen. Vertex lists also drive rendering.
export const V_ANGLE=90,TIP_R=1,TIP_LENGTH=5;
export function vAnvilParts(){return [-1,1].map(sign=>({
 type:'hull',tag:'v-anvil',material:'steel',
 vertices:[-3,3].flatMap(y=>[[-2,0],[-2,sign*4],[4,sign*4],[0,0]].map(([x,z])=>[x,y,AXIS_Z+z]))
}));}
export const STATION=Object.freeze([-285,-128,65]); // fixed lower measuring face
export function tubeSectors(x0,x1,inner,outer0,outer1=outer0,n=64){
 return Array.from({length:n},(_,i)=>[x0,x1].flatMap((x,j)=>[inner,j?outer1:outer0].flatMap(r=>[i,i+1].map(k=>[x,-r*Math.cos(k*2*Math.PI/n),AXIS_Z+r*Math.sin(k*2*Math.PI/n)]))));
}
export function frameSectors(){
 const a=Math.PI+.3,b=2*Math.PI-.3,n=48;
 return Array.from({length:n},(_,i)=>[-4,4].flatMap(y=>[27,36].flatMap(r=>[i,i+1].map(k=>[10+r*Math.cos(a+(b-a)*k/n),y,64+r*Math.sin(a+(b-a)*k/n)]))));
}
export function micrometerParts(){
 const fixed=[...frameSectors().map(vertices=>({type:'hull',vertices,tag:'frame',material:'blue'})),
  {type:'cylinder',r:6.35,length:8,pos:[-18,0,60],axis:'x',tag:'anvil-neck',material:'metal'},
  {type:'cylinder',r:SPINDLE_R,length:12,pos:[-8,0,60],axis:'x',tag:'anvil',material:'steel'},
  ...vAnvilParts(),
  ...tubeSectors(32,71,3.35,6).map(vertices=>({type:'hull',vertices,tag:'sleeve',material:'steel'})),
  {type:'cylinder',r:2.5,length:5,pos:[36,0,68],axis:'z',tag:'lock',material:'black'}];
 const moving=[{type:'cylinder',r:TIP_R,length:TIP_LENGTH,pos:[TIP_LENGTH/2,0,60],axis:'x',tag:'spindle-tip',material:'steel'},
  {type:'cylinder',r:SPINDLE_R,length:75-TIP_LENGTH,pos:[(75+TIP_LENGTH)/2,0,60],axis:'x',tag:'spindle',material:'steel'},
  ...tubeSectors(45,53,6.4,6.6,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  ...tubeSectors(53,74,6.4,8.5).map(vertices=>({type:'hull',vertices,calibrated:true,tag:'thimble',material:'metal'})),
  {type:'cylinder',r:8.5,length:3,pos:[75.5,0,60],axis:'x',calibrated:true,tag:'thimble',material:'black'},
  {type:'cylinder',r:3,length:3,pos:[78.5,0,60],axis:'x',calibrated:true,tag:'ratchet-shaft',material:'steel'},
  {type:'cylinder',r:5.5,length:10,pos:[85,0,60],axis:'x',calibrated:true,tag:'ratchet',material:'black'}];
 return {fixed,moving};
}
// R_y(-90 degrees), about the official anvil face (0,0,60).
export const upright=([x,y,z])=>[60-z,y,x];
export const stationPoint=p=>upright(p).map((v,i)=>v+STATION[i]);
export function mountParts(){return [
 {type:'box',size:[72,60,8],pos:[STATION[0]+14,STATION[1],4],tag:'micrometer:base',material:'black'},
 {type:'box',size:[8,12,69],pos:[STATION[0]+34,STATION[1],42.5],tag:'micrometer:post',material:'metal'},
 {type:'box',size:[12,16,8],pos:[STATION[0]+32,STATION[1],75],tag:'micrometer:clamp',material:'black'},
 ...[-12,40].flatMap(dx=>[-22,22].map(dy=>({type:'cylinder',r:1.6,length:1.1,pos:[STATION[0]+dx,STATION[1]+dy,8.04],axis:'z',tag:'micrometer:mount-bolt',collisionOnly:true})))
 ];}
export function stationSolids(zeroError=0){
 const spec=micrometerParts();
 function convert(p,moving){
  const offset=moving?[0,0,p.calibrated?zeroError:0]:STATION;
  const q={...p,tag:'micrometer:'+p.tag,pos:(p.pos?upright(p.pos):[0,0,0]).map((v,i)=>v+offset[i])};
  if(p.vertices)q.vertices=p.vertices.map(upright);
  if(p.size)q.size=[p.size[2],p.size[1],p.size[0]];
  if(p.axis)q.axis={x:'z',y:'y',z:'x'}[p.axis];
  return q;
 }
 return {fixed:[...mountParts(),...spec.fixed.map(p=>convert(p,false))],moving:spec.moving.map(p=>convert(p,true))};
}
