import {TRAVEL,PICKUP} from './induction-physics.js';
export const FRONT={horizontal:12,vertical:23,zoom:1.38,target:[105,-18,136]};
export const SCOPE_VIEW={horizontal:0,vertical:3,zoom:3.05,target:[281,-46,189]};
export const COIL_VIEW={horizontal:8,vertical:12,zoom:2.65,target:[-28,0,163]};
export const PROBE_VIEW={horizontal:10,vertical:18,zoom:5.3,target:[-8,0,161]};
export const STAGE_VIEW={horizontal:0,vertical:5,zoom:3.6,target:[-36,-147,62]};
export const SOURCE_VIEW={horizontal:0,vertical:8,zoom:3.5,target:[279,-76,47]};
export const FIXED=[
 {id:'bench',size:[860,450,20],p:[100,5,-10],material:'bench'},
 {id:'stageFoot',size:[66,76,12],p:[-157,0,6],material:'black'},
 {id:'lowerStop',size:[42,54,6],p:[-157,0,124],material:'black'},
 {id:'upperStop',size:[42,54,6],p:[-157,0,198],material:'black'},
 {id:'stageTop',size:[46,58,8],p:[-157,0,246],material:'blue'},
 {id:'stageConsole',size:[300,45,106],p:[-35,-124,57],material:'black'},
 {id:'scope',size:[310,110,196],p:[285,10,186],material:'black'},
 {id:'source',size:[310,130,74],p:[285,-10,43],material:'blue'},
];
export const CONTROLS={
 height:{p:[-158,-151,35],type:'turn',label:'Z JOG · 2 mm/rev'},
 power:{p:[161,-79,28],type:'press',label:'OUTPUT'},
 amplitude:{p:[236,-79,28],type:'turn',label:'V peak'},
 frequency:{p:[333,-79,28],type:'turn',label:'Hz'},
 ch1:{p:[174,-49,109],type:'turn',label:'CH1 V/div'},
 ch2:{p:[237,-49,109],type:'turn',label:'CH2 mV/div'},
 timebase:{p:[301,-49,109],type:'turn',label:'ms/div'},
 pickupReverse:{p:[376,-49,109],type:'press',label:'P LEADS ±'},
};
export const pickupCenter=s=>[0,0,s.z+PICKUP.offset];
export const armGeometry=s=>({size:[150,5,4],p:[-75,0,s.z-5]});
export function clearances(s) {
 // Exact separation of the guided arm from the annular flanges: its X span
 // crosses their annuli, so the relevant separating axis is vertical.
 return {lowerStop:s.z-7-127,upperStop:195-(s.z+7),
  lowerFlange:s.z-7-124,upperFlange:196-(s.z-3),
  pickupBore:80.5-4.8,orientationFlagBore:80.5-Math.hypot(30.5,5.35),guideRadial:3.2-3,
  commandLower:s.zCommand-TRAVEL.min,commandUpper:TRAVEL.max-s.zCommand};
}
