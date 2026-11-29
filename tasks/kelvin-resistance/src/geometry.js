export const SOURCE={x:-218,y:-37,z:65,size:[208,160,120]};
export const METER={x:130,y:-52,z:83,size:[352,176,156]};
export const face=o=>o.y-o.size[1]/2;
export const SAMPLE={center:[-32,132,17],size:[270,111,24],posts:[-136,-72,8,72],y:129};
export const CONTROLS={
 drive:{position:[-230,face(SOURCE)-7,71],radius:20,backProjection:3.5},
 polarity:{position:[-158,face(SOURCE)-9,72],radius:14,backProjection:7},
 reference:{position:[-267,face(SOURCE)-9,105],radius:9,backProjection:7},
 power:{position:[-289,face(SOURCE)-6,44],radius:9,backProjection:3.5},
 mode:{position:[58,face(METER)-9,29],radius:14,backProjection:7},
 range:{position:[206,face(METER)-7,29],radius:15,backProjection:3.5},
};
export const DIAL={radius:64,arc:52*Math.PI/180,faceWidth:158,faceHeight:88,pivotOffset:33,faceToNeedle:.65,needleDepth:.6};
export const FRONT={horizontal:12,vertical:32,zoom:1.16,target:[-18,24,53]};
export const METER_VIEW={horizontal:0,vertical:1,zoom:3.25,target:[METER.x,face(METER),86]};
export const SAMPLE_VIEW={horizontal:-13,vertical:68,zoom:3.35,target:[SAMPLE.center[0],SAMPLE.y,36]};
export function checkGeometry(analog=false){
 const groups=[[SOURCE,['drive','polarity','power','reference']],[METER,['mode','range']]];
 let clearance=Infinity,penetration=0;
 function record(gap){clearance=Math.min(clearance,gap);penetration=Math.max(penetration,-gap);}
 for(const [box,ids] of groups){
  for(const [i,id] of ids.entries()){
   const {position:[x,y,z],radius,backProjection}=CONTROLS[id];
   record(box.size[0]/2-Math.abs(x-box.x)-radius);
   record(box.size[2]/2-Math.abs(z-box.z)-radius);
   record(face(box)-1.2-y-backProjection);
   for(const other of ids.slice(i+1)){
    const b=CONTROLS[other];
    record(Math.hypot(x-b.position[0],z-b.position[2])-radius-b.radius);
   }
  }
 }
 if(analog){
  // The stop bounds the full pointer arc. These clearances include the tail
  // and half-thickness, using the same dimensions as the rendered gauge.
  record(DIAL.faceWidth/2-DIAL.radius*Math.sin(DIAL.arc*1.03)-.4);
  record(DIAL.faceHeight/2+DIAL.pivotOffset-DIAL.radius-.4);
  record(DIAL.faceHeight/2-DIAL.pivotOffset-3-.4);
  record(DIAL.faceToNeedle-DIAL.needleDepth/2);
 }
 return {model:'Constrained rotary and toggle axes with swept control envelopes',minimum_control_clearance:clearance,
  max_penetration:penetration,max_recorded_penetration:penetration};
}
