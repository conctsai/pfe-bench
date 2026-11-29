import {referenceTools} from '../shared/bench-metrology.js';
import {TIMES,VOLTS} from './physics.js';
import {scopeKnobs,SWITCHES} from './geometry.js';

// Every numeric observation comes from the currently visible native facade.
// This short legal low-excitation route does not assume hidden sensitivity,
// compensation, circuit values, oscillator phase or target quantities.
export function createRlcPolicy(s,renderer,getView,native){
 const {camera,summary,note,front,wait}=referenceTools(s,renderer,getView),K=scopeKnobs(s.task,s.instrument.kind);
 let panel,ranges,lastCurve,inverse=null,lastExtrema;
 // Measurement propagation only: no target or private trace input.
 function budget(fn,values,standard,bounds){
  const terms=values.map((x,i)=>{const h=Math.max(1e-7,Math.abs(x)*1e-5),a=[...values],b=[...values];a[i]+=h;b[i]-=h;return (fn(...a)-fn(...b))/(2*h);});
  return {standard:Math.hypot(...terms.map((d,i)=>d*standard[i])),adverseBound:terms.reduce((n,d,i)=>n+Math.abs(d)*bounds[i],0)};
 }
 function* turn(id,n){while(Math.abs(n)>1e-9){const t=Math.max(-20,Math.min(20,n));yield camera.hit(id,'turn',t);n-=t;}}
 function* select(id,value){for(let j=0;s.switches[id]!==value;j++){if(j>=SWITCHES[id].values.length)throw Error('Selector '+id);yield camera.hit(id,'press');}}
 function* stop(id,value){const k=K[id],lo=k.min??0,hi=k.max??((k.kind==='time'?TIMES:VOLTS).length-1);yield* turn(id,-((hi-lo)/k.rate+1));yield* turn(id,(value-lo)/k.rate);}
 function* photo(name,caption,target,zoom=9.5,h=0,v=0){note(name,caption);yield camera.lookAt(target,h,v,zoom);}
 function observePanel(){const p=native.panel();if(!['frequency','addedResistance'].every(k=>Number.isFinite(p[k])))throw Error('Panel not visible');panel=p;summary.readings.push({kind:'visible-panel',...p});}
 function counter(){const p=native.panel();if(!Number.isFinite(p.frequency))throw Error('Counter not visible');panel={...panel,frequency:p.frequency};summary.readings.push({kind:'visible-counter',frequency:p.frequency});}
 function* frequency(f){counter();yield* turn('frequency',(Math.round(f*10)/10-panel.frequency)/K.frequency.rate);yield wait(.08);counter();}
 function* curve(point,caption){
  yield* select('channel2',point);yield wait(.08);
  let r;
  for(let j=0;j<4;j++){
   yield* photo('xy-'+point.toLowerCase(),caption,[-95,-107.1,180]);r=native.xy([]);
   if(Number.isFinite(r.yLow)&&Number.isFinite(r.yHigh)&&r.yLow>-3.98&&r.yHigh<3.98&&!r.xClipped)break;
   if(j===3||!Number.isFinite(r.yLow)||r.xClipped)throw Error('XY extrema not fully visible: '+JSON.stringify(r));
   yield front();yield* turn('volts2',1/K.volts2.rate);
   yield* photo('range-recovery','CH2 attenuator changed after visible vertical overload',[75,-105,183],5.2);
   ranges=native.ranges();if(!Number.isFinite(ranges.v2))throw Error('Recovered scale not visible');summary.readings.push({kind:'visible-ranges',...ranges});yield front();yield wait(.08);
  }
  summary.readings.push({kind:'xy-extrema',step:s.action_index,point,frequency:panel.frequency,voltsPerDiv:ranges.v2,provenance:r.rasterValidated?'rendered-1280x720-raster':'geometry-only-dry-run',...r});
  const half=(r.yHigh-r.yLow)/2;
  // A measured odd polynomial maps CH2 deflection to CH1 deflection.
  // Its coefficients come from visible same-input traces, not an instrument law.
  lastExtrema={x:(r.xHigh-r.xLow)/2,y:half,quantum:r.quantum};
  const amplitude=inverse?inverse(half):half;
  const derivative=inverse?(inverse(half+.001)-inverse(half-.001))/.002:1;
  lastCurve={standard:ranges.v2*Math.abs(derivative)*r.quantum/Math.sqrt(24),bound:ranges.v2*Math.abs(derivative)*r.quantum/2};
  yield front();return amplitude*ranges.v2;
 }
 function* impedance(f){
  yield* frequency(f);const observed=panel.frequency;
  const sense=yield* curve('SENSE','CH2 shunt-voltage XY extent at low excitation'),senseError={...lastCurve};
  const input=yield* curve('INPUT','CH2 connected to the same INPUT terminal as CH1'),inputError={...lastCurve};
  const z=100*input/sense,error=budget((i,u)=>100*i/u,[input,sense],[inputError.standard,senseError.standard],[inputError.bound,senseError.bound]);
  summary.readings.push({kind:'impedance-ratio',frequency:observed,sense,input,z,quantization:error});return {frequency:observed,z,error};
 }
 function* actions(){
  note('overview','Series RLC board, generator and analog acquisition instruments',false);
  yield* photo('connections','Source and probe leads with distinct board and BNC contacts',[0,-103,45],3,-20,42);yield front();
  if(!s.power)yield camera.hit('power','press');if(!s.output)yield camera.hit('output','press');
  if(!s.running&&s.instrument.kind==='digital')yield camera.hit('run','press');
  for(const [id,value]of Object.entries({mode:'XY',triggerMode:'AUTO',coupling1:'DC',coupling2:'DC',wave:'SINE'}))yield* select(id,value);
  for(const id of ['focus','intensity','variable'])yield* turn(id,20);
  yield* stop('time',TIMES.indexOf(.5));yield* stop('volts1',VOLTS.indexOf(.1));yield* stop('volts2',VOLTS.indexOf(.05));
  yield* stop('vertical',0);yield* stop('horizontal',0);yield* stop('amplitude',.22);yield* turn('resistance',-20);
  yield* photo('scope-settings','Native timebase and range pointers, CH2 driver marking and acquisition controls',[75,-105,183],5.2);
  ranges=native.ranges();if(!['timeMs','v1','v2'].every(k=>Number.isFinite(ranges[k])))throw Error('Range labels not visible');summary.readings.push({kind:'visible-ranges',...ranges});yield front();
  if(K.rampSpan){
   yield* photo('source-trims','Generator converter and its calibrated ramp controls',[244,-105,40],6);yield front();
   yield* photo('conditioner-nameplate','CH2 charge-storage follower capacitance, current and compliance',[80,-103.6,82],6.5);yield front();
  }
  yield* photo('board-panel','Circuit components, shunt resistance, added resistance and frequency counter',[0,-103,48],4);observePanel();yield front();
  // Three excitation levels independently characterize the observable display.
  // This is maintainer reference work; the task prompt gives no calibration steps.
  yield* frequency(250);
  yield* stop('volts2',VOLTS.indexOf(.1));
  yield* photo('transfer-range','Native CH2 range pointer',[75,-105,183],5.2);
  ranges=native.ranges();yield front();
  const transfer=[];
  for(const excitation of [.2,.3,.4]){
   yield* stop('amplitude',excitation);
   yield* curve('INPUT','Same-terminal CH1/CH2 trace at a changed excitation');
   transfer.push({...lastExtrema});
  }
  const matrix=transfer.map(p=>[p.y,p.y**3,p.y**5,p.x]);
  for(let k=0;k<3;k++){
   const d=matrix[k][k];if(Math.abs(d)<1e-10)throw Error('Unresolved visible transfer: '+JSON.stringify(transfer));
   for(let j=k;j<4;j++)matrix[k][j]/=d;
   for(let i=0;i<3;i++)if(i!==k){const f=matrix[i][k];for(let j=k;j<4;j++)matrix[i][j]-=f*matrix[k][j];}
  }
  const coefficients=matrix.map(row=>row[3]);
  inverse=y=>coefficients[0]*y+coefficients[1]*y**3+coefficients[2]*y**5;
  for(let y=0;y<4;y+=.02)if(!(inverse(y+.02)>inverse(y)))throw Error('Measured transfer is not monotone');
  summary.readings.push({kind:'measured-display-transfer',transfer,coefficients});
  yield* stop('amplitude',.22);yield* stop('volts2',VOLTS.indexOf(.05));
  yield* photo('measurement-range','Native CH2 range pointer',[75,-105,183],5.2);
  ranges=native.ranges();yield front();
  function identify(rows){
   const t=rows.map(r=>(r.frequency/1000)**2),q=rows.map(r=>r.z*r.z),
    a=q[0]-q[1],b=t[0]-t[1],c=1/t[0]-1/t[1],
    d=q[1]-q[2],e=t[1]-t[2],f=1/t[1]-1/t[2],det=b*f-e*c,
    A=(a*f-d*c)/det,B=(b*d-e*a)/det,Q=q[1]-A*t[1]-B/t[1],w=2*Math.PI*1000;
   if(!(A>0&&B>0&&Q+2*Math.sqrt(A*B)>0))throw Error('Unidentified three-frequency network');
   return {L:Math.sqrt(A)/w,C:1/(w*Math.sqrt(B)),R:Math.sqrt(Q+2*Math.sqrt(A*B))-100-panel.addedResistance};
  }
  let C;
  function inductance(a,b){const u=2*Math.PI*a.frequency,v=2*Math.PI*b.frequency;return Math.sqrt((a.z*a.z-b.z*b.z-(1/u**2-1/v**2)/C**2)/(u*u-v*v));}
  const survey=[yield* impedance(250),yield* impedance(450),yield* impedance(700)];
  let fitted=identify(survey),estimate=1/(2*Math.PI*Math.sqrt(fitted.L*fitted.C));
  const final=[yield* impedance(.7*estimate),yield* impedance(estimate),yield* impedance(1.4*estimate)];
  fitted=identify(final);const L=fitted.L,R=fitted.R;C=fitted.C;
  const [low,c,high]=[final[0],final[1],final[2]],w=2*Math.PI*c.frequency;
  if(!Number.isFinite(R)||R<=0)throw Error('Resistance not identified');
  summary.readings.push({kind:'measured-network',C,...fitted,survey,final});
  const observations=final.flatMap(r=>[r.frequency,r.z]),std=final.flatMap(r=>[.1/Math.sqrt(12),r.error.standard]),bounds=final.flatMap(r=>[.05,r.error.adverseBound]);
  const invert=(values,key)=>identify([0,1,2].map(i=>({frequency:values[2*i],z:values[2*i+1]})))[key];
  const Lerror=budget((...v)=>invert(v,'L'),observations,std,bounds),Rerror=budget((...v)=>invert(v,'R'),observations,std,bounds),Cerror=budget((...v)=>invert(v,'C'),observations,std,bounds);
  summary.metrology={basis:'Actual observed extrema and counter bins; first-order propagation, no oracle corrections',counterQuantumHz:.1,quantization:{L_H:Lerror,R_ohm:Rerror,C_F:Cerror,k2_L_relative:2*Lerror.standard/L,k2_R_ohm:2*Rerror.standard},assumptions:['Independent uniform endpoint rounding for standard uncertainty; adverseBound adds endpoint/frequency magnitudes','C is jointly inferred from three frequencies; shunt and stopped-zero Radd are calibrated constants','Raster edge registration is separately recorded by native_readout_evidence.xy_raster_diagnostics; those values do not enter the answer','Residual amplitude-dependent dynamics and finite acquisition sampling are separately assessed by CURRENT_PREFIX_SIGNAL_BUDGET in physics.test.mjs','This is not an all-seed or worst-case coverage guarantee']};
  summary.readings.push({kind:'reduction',L,R});
  note('result','Low-excitation same-channel INPUT and SENSE extents at the observed frequencies');
  yield {action:'answer',L:Number(L.toFixed(6)),R:Number(R.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
