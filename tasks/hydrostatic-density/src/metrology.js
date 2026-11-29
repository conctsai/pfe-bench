import {G} from './geometry.js';

export const CALIPER_PITCH = 5;

export function caliperPose(index, travel, carriageX) {
 const slide=Math.max(0,Math.min(1,(travel-.15)/.7));
 const lift=10*Math.min(1,travel/.15,(1-travel)/.15);
 if(index===0)return {pos:[-180-200*slide,33,145+lift],angle:0};
 if(index===1)return {pos:[-149,22-150*slide,145+lift],angle:Math.PI/2};
 return {pos:[carriageX,60,247],angle:0};
}

export function caliperSupports(carriageX=130) {
 return [
  {size:[212,4,4],pos:[-286,55,141]},
  {size:[6,6,124],pos:[-388,55,77]},
  {size:[4,154,4],pos:[-171,-59,141]},
  {size:[6,6,124],pos:[-171,-105,77]},
  {size:[6,4,36],pos:[carriageX+85,82,267]},
  {size:[88,14,4],pos:[carriageX+43,79,287]}
 ];
}

export function caliperParts(index,gap,travel=0,carriageX=130) {
 const inside=index<2;
 const origin=inside?0:-gap/2;
 const parts=[
  {size:[135,4,4],pos:[inside?60:42,22,0]},
  {size:[26,12,15],pos:[origin+gap,22,9.5]},
  {size:[2,20,inside?18:4],pos:[origin+(inside?1:-1),10,inside?-7:0]},
  {size:[2,20,inside?18:4],pos:[origin+gap+(inside?-1:1),10,inside?-7:0]}
 ];
 const pose=caliperPose(index,travel,carriageX);
 const c=Math.cos(pose.angle),s=Math.sin(pose.angle);
 return parts.map(part=>({
  size:s>.5?[part.size[1],part.size[0],part.size[2]]:part.size,
  pos:[pose.pos[0]+c*part.pos[0]-s*part.pos[1],
   pose.pos[1]+s*part.pos[0]+c*part.pos[1],pose.pos[2]+part.pos[2]]
 }));
}

export function contactGap(index,requested,travel) {
 const limit=index===0?G.insideWidth:index===1?G.insideDepth:2*G.wireRadius;
 return index<2?Math.max(4,Math.min(requested,travel<.001?limit:125)):
  Math.max(limit,Math.min(requested,30));
}
