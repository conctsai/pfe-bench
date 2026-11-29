// Task-local positive-lens designs. Shared optics configuration stays untouched.
import {configuration as sharedConfiguration} from './world.js';

export const DESIGNS=Object.freeze(['conjugates','collimated','autocollimation']);
export const PUPIL=6; // mm, the physical stop at x = -7 in the test-lens cell.
export const TARGET_RADIUS=.0125; // 25 micrometre illuminated pinhole.
export const COLLIMATOR=Object.freeze({length:200,radius:16,beamRadius:12,angularRadius:TARGET_RADIUS/200});
export const RETURN=Object.freeze({splitter:65,halfSize:18,detectorY:-33.9,pupil:PUPIL,apertureDistance:10,apertureRadius:.18});
export const quantize=(x,q=.1)=>Math.round(x/q)*q;

// Independent cardinal-plane calibration, from the air/glass/air ABCD matrix.
// Only offsets (NOT power, index, radius or a nominal f) are engraved on the cell.
export function cardinalCalibration(glass){
 const n=glass.index,t=glass.thickness,[r1,r2]=glass.radii??[glass.radius,-glass.radius];
 const p1=(n-1)/r1,p2=(1-n)/r2;
 const A=1-t*p1/n,D=1-t*p2/n,C=-(p1+p2-t*p1*p2/n);
 return {V1:-t/2,V2:t/2,H1:-t/2+(D-1)/C,H2:t/2-(A-1)/C};
}
export function stampedCalibration(glass){
 return Object.fromEntries(Object.entries(cardinalCalibration(glass)).map(([key,value])=>[key,quantize(value,.01)]));
}
export function configureLens(config){
 const design=config.instrument?.design;
 if((config.task??'lens')!=='lens'||!DESIGNS.includes(design))throw Error('Unknown lens design');
 const {design:ignored,...instrument}=config.instrument;
 // Draw the specimen BEFORE changing any layout: the same seed means the same
 // thick glass in all three designs, also with the two existing mount options.
 const s=sharedConfiguration({...config,task:'lens',instrument,initial:{...config.initial,positions:undefined}});
 const overrides=config.initial?.positions??{};
 s.instrument.design=design;
 s.diaphragmRadius=PUPIL;
 s.devices.lens.x=550;
 s.devices.source.x=design==='autocollimation'?315:100;
 s.devices.source.y=0;s.devices.source.z=110;
 if(design==='autocollimation'){
  delete s.devices.screen;
  s.devices.mirror={id:'mirror',x:850,y:0,z:110,angles:[0,0,0],angle:0,lock:0};
 }else s.devices.screen.x=920;
 // Validate task-local initial positions without broadening sibling contracts.
 for(const [id,values]of Object.entries(overrides)){
  const d=s.devices[id];
  if(!d||!values||typeof values!=='object')throw Error('Invalid device position');
  for(const [key,value]of Object.entries(values)){
   const bounds={x:[40,1160],y:[-24,24],z:[102,155],lock:[0,1],angle:[-360,360],pitch:[-2,2],yaw:[-2,2]}[key];
   if(!bounds||!Number.isFinite(value)||value<bounds[0]||value>bounds[1]||(['pitch','yaw'].includes(key)&&id!=='mirror'))throw Error('Invalid device position');
   if(key==='x'&&(id==='lens'||(id==='source'&&design==='collimated'))&&value!==d.x)throw Error('Bolted datum cannot be repositioned');
   if(design==='collimated'&&id==='source'&&['y','z'].includes(key)&&value!==d[key])throw Error('Sealed collimator alignment');
   if(key==='pitch'||key==='yaw')d.angles[key==='pitch'?1:2]=value;
   else d[key]=value;
  }
 }
 const d=s.devices;
 if(!(d.source.x<d.lens.x&&(d.screen??d.mirror).x>d.lens.x))throw Error('Invalid optical ordering');
 return s;
}
export function isFixed(s,id){return id==='lens'||(s.instrument.design==='collimated'&&id==='source');}
export function scaleOffset(id){return id==='source'?31.1:id==='screen'?-3.1:0;}
export function travel(s,id){
 // End stops are dictated by visible carrier/head envelopes, never by f.
 if(id==='source')return [40,s.devices.lens.x-(s.instrument.design==='autocollimation'?100.02:66.02)];
 if(id==='screen'||id==='mirror')return [s.devices.lens.x+66.02,1160];
 return [550,550];
}
