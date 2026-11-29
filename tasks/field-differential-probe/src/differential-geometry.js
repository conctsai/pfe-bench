import {G} from './geometry.js';

// Dimensions in mm. The stage constrains the tips to a horizontal, rigid pair.
// + is the red tip; theta=0 points from the blue tip towards sheet +x.
export const D=Object.freeze({
 spacing:20,tipRadius:.7,contactGap:.001,contactTolerance:.004,
 limits:{x:[-125,125],y:[-105,105],z:[-1,65],angle:[-180,180]},
 pitch:{x:10,y:10,z:5,angle:30},
 maxSpeed:{x:80,y:80,z:30,angle:120},
 maxAcceleration:{x:1200,y:1200,z:450,angle:720},
 naturalFrequency:16,
 controller:[-180,-225,42],
 front:{horizontal:0,vertical:58,zoom:1.25,target:[-30,-5,62]},
});
export const TWIN_PARTS=[
 ...[-1,1].flatMap(sign=>[
  {id:sign>0?'tip:plus':'tip:minus',type:'ball',radius:D.tipRadius,position:[sign*D.spacing/2,0,D.tipRadius],material:'brass'},
  {id:'sleeve',type:'cylinder',radius:1.3,length:24.6,position:[sign*D.spacing/2,0,13.7],material:'white'},
  {id:'socket',type:'cylinder',radius:2.4,length:4,position:[sign*D.spacing/2,0,28],material:sign>0?'red':'blue'},
  {id:'spoke',type:'box',size:[12,4,4],position:[sign*16,0,30],material:'white'},
 ]),
 ...[-1,1].flatMap(sign=>[
  {id:'rotor:lug',type:'box',size:[5,4,9],position:[sign*22,0,33.5],material:'metal'},
  {id:'rotor:race',type:'box',size:[9,4,4],position:[sign*27,0,35],material:'steel'},
  {id:'fork:side',type:'box',size:[4,34,4],position:[sign*22,0,30],material:'white'},
  {id:'fork:edge',type:'box',size:[40,4,4],position:[0,sign*15,30],material:'white'},
 ]),
];
export const CARRIER_PARTS=[
 ...Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return {id:'bearing',type:'box',size:[26.1,4,4],position:[31.5*Math.cos(a),31.5*Math.sin(a),35],angle:a+Math.PI/2,material:'black'};}),
 {id:'arm',type:'box',size:[23,10,6],position:[40,0,37],material:'metal'},
 {id:'lift',type:'box',size:[9,12,88],position:[48,0,82],material:'steel'},
];
// Only the controls' physical faces are clickable. Travel targets are not
// readings; the panel separately displays the measured slide positions.
export const STAGE_CONTROLS=['x','y','z','angle'].map((axis,i)=>({
 id:'stage:'+axis,axis,position:[-312+88*i,-238,50],radius:11,
}));
export function tipPositions(stage){
 const a=stage.angle*Math.PI/180,dx=D.spacing/2*Math.cos(a),dy=D.spacing/2*Math.sin(a);
 return [-1,1].map(sign=>({x:stage.x+sign*dx,y:stage.y+sign*dy,z:G.surface+stage.z+D.tipRadius}));
}
export const sheetView=()=>({horizontal:0,vertical:82,zoom:2.05,target:[-240,30,G.surface]});
export const labelView=()=>({horizontal:0,vertical:82,zoom:3.5,target:[-215,154,24.3]});
export const meterView=()=>({horizontal:0,vertical:78,zoom:4.4,target:[205,-65,66]});
export const sourceView=()=>({horizontal:0,vertical:78,zoom:4.6,target:[205,162,51]});
export const controllerView=()=>({horizontal:0,vertical:78,zoom:3.4,target:[-180,-225,45]});
export const contactView=s=>({horizontal:Math.abs(Math.sin(s.stage.angle*Math.PI/180))>.7?-80:10,vertical:72,zoom:8.2,target:[G.center[0]+s.stage.x,s.stage.y,G.surface+s.stage.z+10]});
