import {cameraFor,THREE} from '../shared/stage.js';
import {layoutFor} from './geometry.js';

// These are the printed lines in drawRecorder, in texture-relative coordinates.
// Access is deliberately narrower than world.read: no power boolean, buffer,
// hidden timestamps, physical state, inferred amplitude, or unprinted precision.
const header={x0:.54,x1:.97,y:.052,font:.041};
const provenance={x0:.035,x1:.965,y:.212,font:.035};
const cursor={x0:.035,x1:.90,y:.867,font:.042};
const footer={x0:.035,x1:.94,y:.958,font:.035};
export const fieldSpec=Object.freeze({
 recordMode:header,sourceMode:header,status:header,
 frequencyHz:{x0:.035,x1:.56,y:.135,font:.053,digits:3},
 torqueMnM:{x0:.645,x1:.97,y:.135,font:.053,digits:2},
 recordSource:provenance,recordStatus:provenance,
 recordFrequencyHz:{...provenance,digits:3},recordTorqueMnM:{...provenance,digits:2},
 originSeconds:{...provenance,digits:2},
 referenceOriginAgeSeconds:{x0:.44,x1:.965,y:.257,font:.030,digits:3,refOnly:true},
 cursorSeconds:{...cursor,digits:2},cursorA_V:{...cursor,digits:3},cursorB_V:{...cursor,digits:3},
 rangeVPerDiv:{...footer,digits:2},spanSeconds:{...footer,digits:2}
});
export const minimumFontPixels=12;

export function fieldVisibility(renderer,view,variant,name,renderSize=[1280,720]) {
 const spec=fieldSpec[name];if(!spec)throw Error('Not a presented recorder field: '+name);
 const face=layoutFor(variant).face,[sw,sh]=face.size;
 const [sx,sy,sz]=face.center,z=sz+4.1,camera=cameraFor(view);
 const world=(x,y)=>new THREE.Vector3(sx+(x-.5)*sw,sy+(.5-y)*sh,z);
 const middle=world((spec.x0+spec.x1)/2,spec.y);
 const direction=camera.position.clone().sub(middle).normalize();
 if(direction.z<.65)throw Error('Recorder field is foreshortened or rear-facing: '+name);
 const [w,h]=renderSize;
 const project=p=>{const v=p.clone().project(camera);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2,z:v.z};};
 const positions=[];let minHeight=Infinity,minWidth=Infinity;
 for(const x of [spec.x0,(spec.x0+spec.x1)/2,spec.x1]) {
  const a=project(world(x,spec.y-spec.font/2)),b=project(world(x,spec.y+spec.font/2));
  minHeight=Math.min(minHeight,Math.hypot(a.x-b.x,a.y-b.y));
 }
 // Horizontal glyph compression is also bounded: nominal mono character width
 // is 0.6 em, expressed on the physical texture surface.
 const glyphWidth=.6*spec.font*sh/sw;
 for(const x of [spec.x0,spec.x1-glyphWidth]) {
  const a=project(world(x,spec.y)),b=project(world(x+glyphWidth,spec.y));
  minWidth=Math.min(minWidth,Math.hypot(a.x-b.x,a.y-b.y));
 }
 if(minHeight<minimumFontPixels||minWidth<minimumFontPixels*.45)
  throw Error('Recorder text too small to read: '+name);
 for(let i=0;i<=4;i++)for(const dy of [-.5,0,.5]) {
  const p=world(spec.x0+(spec.x1-spec.x0)*i/4,spec.y+dy*spec.font),q=project(p);
  if(q.x<2||q.x>w-2||q.y<2||q.y>h-2||q.z< -1||q.z>1)
   throw Error('Recorder field outside image: '+name);
  const hit=renderer.focus(q.x/w,q.y/h);
  // In the no-canvas unit scene the metallic display backing is 0.1 mm below
  // the texture plane. Both cases must be the actual nearest scene surface.
  if(!hit||new THREE.Vector3(...hit).distanceTo(p)>.25)
   throw Error('Recorder field occluded: '+name);
  positions.push(q);
 }
 return {fontPixels:Number(minHeight.toFixed(2)),glyphWidthPixels:Number(minWidth.toFixed(2)),
  bounds:[Math.min(...positions.map(p=>p.x)),Math.min(...positions.map(p=>p.y)),
   Math.max(...positions.map(p=>p.x)),Math.max(...positions.map(p=>p.y))].map(x=>Number(x.toFixed(2)))};
}

export function createVisibleReader(state,renderer,view,readInstrument,renderSize) {
 // Only visibility geometry is cached, never measurements. Each render receives
 // a new serial even at the same action/view, so newly rendered occluders reject.
 let renderedSerial=null;const checkedLines=new Map();
 return (...fields)=>{
  if(!fields.length||fields.some(k=>typeof k!=='string'||!Object.hasOwn(fieldSpec,k)))
   throw Error('Explicit presented recorder fields are required');
  const current=view(),presented=renderer.readingPresentation();
  if(presented.step!==state.action_index||JSON.stringify(presented.view)!==JSON.stringify(current))
   throw Error('Render the current view before reading');
  if(presented.frameSerial!==renderedSerial||!Number.isInteger(presented.frameSerial)) {
   checkedLines.clear();renderedSerial=presented.frameSerial;
  }
  const visibility={};
  for(const key of fields) {
   const p=fieldSpec[key],line=JSON.stringify([p.x0,p.x1,p.y,p.font]);
   if(!checkedLines.has(line))checkedLines.set(line,fieldVisibility(renderer,current,state.variant,key,renderSize));
   visibility[key]=checkedLines.get(line);
  }
  // The unrestricted renderer/world reading stays inside this task adapter.
  // Policy receives only requested, currently visible, display-rounded fields.
  const native=readInstrument(),result={};
  for(const key of fields) {
   const spec=fieldSpec[key],value=native[key];
   if(spec.refOnly&&(native.recordSource!=='REF'||value===null))
    throw Error('REF age is not presented in this record');
   result[key]=value===null?null:spec.digits===undefined?value:Number(value.toFixed(spec.digits));
  }
  const audit=state.referenceReadAudit??={frames:[]};
  let frame=audit.frames.at(-1);
  if(!frame||frame.step!==state.action_index) {
   frame={step:state.action_index,view:structuredClone(current),calls:[],fields:{}};audit.frames.push(frame);
  }
  frame.calls.push([...fields]);
  for(const key of fields)frame.fields[key]={value:result[key],...visibility[key]};
  return Object.freeze(result);
 };
}
