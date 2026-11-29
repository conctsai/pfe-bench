import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,filterView} from './render.js';

// Every measurement is taken from the actual rendered framebuffer, not state.
const linear=byte=>{const u=byte/255;return u<=.04045?u/12.92:((u+.055)/1.055)**2.4;};
export function createPolicy(state,renderer,view) {
 const {camera,summary,note,front,turnTo}=referenceTools(state,renderer,view);
 summary.observationCalls=1;summary.calculationCalls=0;
 let dark,gain,gamma;
 const photo=()=>camera.lookAt(meterView().target,0,6,6.7);
 const read=(label)=>{
  const pixels=renderer.photograph(view());
  if(dark===undefined){
   const e=pixels.reference.map(linear);dark=e[0];gain=e[4]-dark;
   gamma=Math.log((e[1]-dark)/gain)/Math.log(.25);
   if(!(gain>.3&&gamma>.3&&gamma<2))throw Error('Unusable radiometric reference chips');
   summary.calculationCalls+=3;
   summary.radiometry={referenceBytes:pixels.reference,dark,gain,gamma};
  }
  const corrected=byte=>Math.max(0,(linear(byte)-dark)/gain)**(1/gamma);
  const maxByte=Math.max(...pixels.output),minByte=Math.min(...pixels.output);
  const throughput=Math.sqrt(corrected(maxByte));
  summary.calculationCalls++;
  const row={label,frequency:state.freqPerMM,y:Number(state.centerMM.toFixed(2)),
   z:Number(state.heightMM.toFixed(2)),maxByte,minByte,throughput};
  summary.readings.push(row);return row;
 };
 function* sample(id,value,label){
  value=Number(value.toFixed(2));
  const key=id==='height'?'heightMM':'centerMM';
  yield* turnTo(id,value,()=>Number(state[key].toFixed(2)),G.centerPitch);
  yield photo();const r=read(label);yield front();return r;
 }
 function* edges(id){
  const left=yield* sample(id,-8,id+' negative stop');
  const right=yield* sample(id,8,id+' positive stop');
  const mid=yield* sample(id,0,id+' midpoint');
  if(left.throughput>.2||right.throughput>.2||mid.throughput<.9)throw Error('No measurable aperture edge pair');
  let lo=-8,hi=0;
  for(let i=0;i<6;i++){
   const x=(lo+hi)/2,r=yield* sample(id,x,id+' left edge');
   if(r.throughput<.5)lo=x;else hi=x;
  }
  const a=(lo+hi)/2;
  lo=0;hi=8;
  for(let i=0;i<6;i++){
   const x=(lo+hi)/2,r=yield* sample(id,x,id+' right edge');
   if(r.throughput>.5)lo=x;else hi=x;
  }
  const b=(lo+hi)/2,center=(a+b)/2;
  summary.calculationCalls+=2;
  summary.readings.push({label:id+' edge reduction',left:a,right:b,center,halfWidth:(b-a)/2});
  yield* sample(id,center,id+' positioned');return {a,b,center};
 }
 function* actions(){
  yield front();if(!state.power)yield camera.hit('power','press');
  yield* turnTo('grating',0,()=>state.freqPerMM,G.gratingPitch);
  note('reference','Recording the image plane and light intensity reference block, independently reading the actual grayscale');
  yield photo();read('radiometric reference');yield front();
  note('lateral','Locating the transverse center by the transmission pattern across the two boundaries of the aperture');
  yield* edges('center');
  note('vertical','Positioning the optical axis through the aperture boundary of another axis');
  yield* edges('height');
  const edge=yield* edges('center');
  const r=(edge.b-edge.a)/2,fc=r/(G.wavelengthNM*1e-6*G.focalMM);
  summary.calculationCalls++;
  summary.reduction={radiusMM:r,wavelengthNM:G.wavelengthNM,focalMM:G.focalMM,fc};
  note('filter','Verify the actual eccentricity of the opening and guiding structure.');
  const p=filterView(state);yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);yield front();
  for(const fraction of [.85,1,1.15]){
   yield* turnTo('grating',Math.round(fc*fraction),()=>state.freqPerMM,G.gratingPitch);
   yield photo();read('frequency response check');yield front();
  }
  note('result','Calculate the cutoff frequency from the independent measurements.',true);
  yield {action:'answer',fc};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
