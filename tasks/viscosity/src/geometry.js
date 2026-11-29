// Original teaching apparatus dimensions (mm), shared by rendering and contact.
export const TUBE={inner:32,outer:35,bottom:30,top:560,water:535};
export const TUBES={wide:TUBE,narrow:{...TUBE,inner:24,outer:27}};
export const MATERIAL_DENSITY={steel:7800,brass:8500,glass:2500};
export const probeX=tube=>tube.inner-7;
export const markerRing=tube=>({inner:tube.outer+.4,outer:tube.outer+2.2});
export const BALL_X=[-225,-185,-145];
export const TIMER={x:185,y:-61,z:350};
export function annulus(inner,outer,z0,z1,n=64){return Array.from({length:n},(_,i)=>[z0,z1].flatMap(z=>[inner,outer].flatMap(r=>[i,i+1].map(k=>[r*Math.cos(k*Math.PI*2/n),r*Math.sin(k*Math.PI*2/n),z]))));}
export function fixtures(tube=TUBE){
 const probeTop=tube.probeTop??tube.water,probeBottom=315;
 const f=[{type:'box',size:[710,360,24],pos:[20,0,-12],tag:'table',material:'bench'},
  {type:'cylinder',r:58,length:30,pos:[0,0,15],tag:'tube-foot',material:'black'},
  {type:'box',size:[28,4,530],pos:[-105,2,295],tag:'ruler',material:'white'},
  {type:'box',size:[45,40,10],pos:[-85,15,5],tag:'ruler-foot',material:'black'},
  {type:'box',size:[32,34,30],pos:[-70,0,15],tag:'guide-foot',material:'black'},
  {type:'cylinder',r:2.2,length:510,pos:[-70,0,285],tag:'marker-lead',material:'steel'},
  {type:'box',size:[14,14,2],pos:[-70,0,64],tag:'lower-stop',material:'metal'},
  {type:'box',size:[14,14,2],pos:[-70,0,506],tag:'upper-stop',material:'metal'},
  {type:'box',size:[160,18,118],pos:[-185,-20,136],tag:'certificate',material:'white'},
  {type:'box',size:[10,16,90],pos:[-185,-18,45],tag:'certificate-post',material:'metal'},
  {type:'box',size:[160,75,8],pos:[-185,-55,4],tag:'ball-tray',material:'black'},
  {type:'box',size:[172,50,174],pos:[TIMER.x,-35,TIMER.z],tag:'timer',material:'black'},
  {type:'box',size:[18,25,260],pos:[TIMER.x,-10,130],tag:'timer-stand',material:'metal'},
  {type:'box',size:[150,115,10],pos:[TIMER.x,-10,5],tag:'timer-foot',material:'black'},
  {type:'box',size:[175,10,90],pos:[TIMER.x,-95,150],tag:'apparatus-label',material:'white'},
  {type:'box',size:[65,18,32],pos:[63,-22,505],tag:'thermometer',material:'black'},
  {type:'box',size:[8,12,5],pos:[65,-10,493],tag:'thermometer-bracket',material:'metal'},
  {type:'box',size:[5,20,470],pos:[65,2,235],tag:'thermometer-stand',material:'metal'},
  {type:'cylinder',r:1,length:probeTop-probeBottom,pos:[probeX(tube),0,(probeTop+probeBottom)/2],tag:'temperature-stem',material:'steel'},
  {type:'box',size:[154,.6,110],pos:[-185,-29.2,136],tag:'certificate-face',collisionOnly:true},
  {type:'box',size:[26,.6,530],pos:[-105,-.2,295],tag:'ruler-face',collisionOnly:true},
  {type:'box',size:[170,.6,85],pos:[185,-100.2,150],tag:'label-face',collisionOnly:true},
  {type:'box',size:[59,.6,23],pos:[63,-31.2,505],tag:'thermometer-face',collisionOnly:true},
  {type:'cylinder',r:75,length:5,pos:[TIMER.x,-62,TIMER.z+12],axis:'y',tag:'timer-dial',collisionOnly:true},
  ...[-40,40].map(x=>({type:'cylinder',r:10,length:6,pos:[TIMER.x+x,-64,TIMER.z-65],axis:'y',tag:'timer-button',collisionOnly:true}))];
 for(const y of [-10,10])f.push({type:'cylinder',r:3,length:510,pos:[-70,y,285],tag:'guide',material:'steel'});
 for(const x of BALL_X)f.push({type:'cylinder',r:12,length:12,pos:[x,-75,14],tag:'ball-pedestal',material:'metal'});
 for(const vertices of annulus(tube.inner,tube.outer,tube.bottom,tube.top))f.push({type:'hull',vertices,pos:[0,0,0],tag:'tube-wall',material:'glass'});
 for(const vertices of annulus(tube.inner-.2,tube.outer+1.5,tube.top-2,tube.top+2))f.push({type:'hull',vertices,pos:[0,0,0],tag:'rim',material:'metal'});
 return f;
}
export function markerParts(tube=TUBE){
 const ring=markerRing(tube),armEnd=tube.outer+1;
 return [
 ...annulus(ring.inner,ring.outer,-.55,.55,48).map(vertices=>({type:'hull',vertices,pos:[0,0,0],tag:'marker-ring'})),
 {type:'box',size:[66-armEnd,3,2],pos:[-(66+armEnd)/2,0,0],tag:'arm'},
 ...[-1,1].flatMap(sign=>[
  {type:'box',size:[2.6,12,10],pos:[-70+sign*3.7,0,0],tag:'carriage'},
  {type:'box',size:[4.8,3.6,10],pos:[-70,sign*4.2,0],tag:'carriage'},
  ...annulus(3.1,5,-5,5,32).map(vertices=>({type:'hull',vertices,pos:[-70,sign*10,0],tag:'guide-bushing'}))]),
 {type:'box',size:[16,1,.7],pos:[-83,-1.5,0],tag:'index'},
 {type:'cylinder',r:1.6,length:7,pos:[-77,0,0],axis:'x',tag:'knob-shaft'},
 {type:'cylinder',r:6.7,length:8.2,pos:[-80.4,0,0],axis:'x',tag:'knob'}];}
