import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,supplyView,tubeView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const arithmetic=[];summary.arithmetic=arithmetic;
 const calc=(expression,value,cols={})=>{arithmetic.push({expression,...cols,value});return value;};
 function* photo(name,caption,pose){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* actions(){
  note('overview','Electron gun, polycrystalline thin film, and inclined fluorescent screen.',false);
  yield* photo('tube','Center distance of the screen and installation angle markings.',tubeView(state));
  yield front();
  if(state.power)yield camera.hit('power','press');
  yield wait(2);
  yield* photo('zero','Original reading of the voltmeter after the electron gun is turned off.',supplyView(state));
  const zero=readDisplay().kV;summary.readings.push({label:'zero',meterKV:zero});
  yield front();yield camera.hit('power','press');
  yield* turnTo('focus',0,()=>state.focus,G.focusPitch);
  const estimates=[[],[]];
  for(const target of [2.8,3.7,4.6,5.4]){
   yield front();yield* turnTo('voltage',target,()=>state.targetKV,G.kVPitch);yield wait(1.6);
   yield* photo('voltage-'+target,'Reading the original value of the voltage meter.',supplyView(state));
   const meter=readDisplay().kV;
   yield* photo('pattern-'+target,'Interpret two diffraction rings along the millimeter markings on the screen.',meterView(state));
   const points=renderer.rasterRingObservations(view());
   const V=calc(`(${meter}-${zero})*1000`,(meter-zero)*1000);
   const lambda=calc(`1.226426/sqrt(${V}*(1+${V}/1021997.9))`,1.226426/Math.sqrt(V*(1+V/1021997.9)));
   const alpha=G.screenAngleDeg*Math.PI/180;
   const d=[];
   for(let ring=0;ring<2;ring++){
    const values=points.filter(p=>p.ring===ring).map(p=>{
     const tan=calc(`sqrt((${p.uMm}*cos(${alpha}))^2+(${p.vMm})^2)/(${G.screenDistance}-${p.uMm}*sin(${alpha}))`,Math.hypot(p.uMm*Math.cos(alpha),p.vMm)/(G.screenDistance-p.uMm*Math.sin(alpha)));
     return calc(`${lambda}/(2*sin(atan(${tan})/2))`,lambda/(2*Math.sin(Math.atan(tan)/2)));
    });
    d.push(calc('mean(x)',values.reduce((a,b)=>a+b,0)/values.length,{x:values}));estimates[ring].push(d[ring]);
   }
   summary.readings.push({meterKV:meter,points,dNM:d});
  }
  const [d1,d2]=estimates.map(a=>calc('mean(x)',a.reduce((x,y)=>x+y,0)/a.length,{x:a}));
  summary.calculation={zeroKV:zero,d1,d2};summary.publicCallsIncludingArithmetic=state.action_index+2+arithmetic.length;
  note('result','Crystal plane spacings = '+d1.toFixed(4)+' nm and '+d2.toFixed(4)+' nm.',true,5);
  yield {action:'answer',d1,d2};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
