// Device geometry uses millimetres. The rotor and its guides share a vertical axis.
export const FRONT={horizontal:-14,vertical:15,zoom:.90,target:[-26,0,414]};
export const WIRE_LO=184;
export const RULER={x:-61,y:74,bottom:170,top:840};
export const SHOE_LENGTH=26;
export const RAIL_ENDS=[28,152];
export const STOP_WIDTH=4;
export const RADIUS_MIN=RAIL_ENDS[0]+(STOP_WIDTH+SHOE_LENGTH)/2;
export const RADIUS_MAX=RAIL_ENDS[1]-(STOP_WIDTH+SHOE_LENGTH)/2;
export const BRASS_RADIUS=16;
export const BRASS_DENSITY=8500;
export const GAUGE_PITCH=.5;
export const GAUGE_MAX=3.6;
export const GAUGE_PROBE=2.8;
export const GAUGE_PROBE_LENGTH=20;
export const BRAKE={x:0,y:22,z:126,discRadius:28,discHeight:5,padHeight:3,travel:2.4};
export const STOP={radius:55,pin:4,face:17,z:108};
export const MAX_ANGLE=Math.asin((STOP.face-STOP.pin)/STOP.radius);
export const GATE={x:180,y:0,z:120,inner:170,outer:190,halfWidth:2};
export const GATE_EDGE=-Math.asin(GATE.halfWidth/GATE.x);
export const TIMER=[312,-167,108];
export const CONTROL={handle:[0,-97,169],brake:[59,-61,46]};
export const gaugeZ=s=>WIRE_LO+Math.round(s.length*.57);
export const gaugeControl=s=>[79,-22,gaugeZ(s)];
export const gaugeDisplay=s=>[48,-30,gaugeZ(s)+47];
export const weightHeight=mass=>mass/BRASS_DENSITY*1e9/(Math.PI*BRASS_RADIUS**2);
export const rotated=([x,y,z],theta)=>[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta),z];
export const sideSign=i=>i===0?-1:1;

export function guideSolids(side){
 return [
  {size:[148,12,8],pos:[side*76,0,150]},
  ...RAIL_ENDS.map(r=>({size:[STOP_WIDTH,19,13],pos:[side*r,0,151.5],stop:true}))
 ];
}
export function shoeSolids(){
 return [
  {size:[SHOE_LENGTH,21,4],pos:[0,0,156]},
  ...[-1,1].map(side=>({size:[SHOE_LENGTH,4,9],pos:[0,side*8.5,149.5]}))
 ];
}
export const swingStops=()=>[-1,1].map(sign=>({size:[35,8,12],pos:[-55,sign*(STOP.face+4),STOP.z]}));
export const gateSolids=[
 {size:[15,12,75],pos:[180,57,123]},
 {size:[15,63,7],pos:[180,26,139]},
 {size:[15,63,7],pos:[180,26,101]}
];
export const vaneSolid={size:[GATE.outer-GATE.inner,2*GATE.halfWidth,12],pos:[(GATE.inner+GATE.outer)/2,0,GATE.z]};
export const probeCenter=(gap,side,z)=>[side*(gap/2+GAUGE_PROBE_LENGTH/2),0,z];
