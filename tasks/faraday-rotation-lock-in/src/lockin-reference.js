import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {AC,lockinViews as views} from './lockin-geometry.js';
import {opticalCalibration,geometricBLperA} from './lockin-reduction.js';
export function createLockinPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const keys={current:'setA',analyzer:'angleDeg',phase:'phaseDeg',tau:'timeConstantS'};
 const set=(id,value)=>turnTo(id,value,()=>readDisplay()[keys[id]],AC[id].perTurn);
 summary.arithmetic=[];
 const calc=(expression,value)=>{summary.arithmetic.push({expression,value});return value;};
 function* photo(name,caption,pose) {yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function save(label) {const r=readDisplay();if(r.overload)throw Error('Amplifier overload');summary.readings.push({label,...r});return r;}
 function invert(y) {
  let z=2*y;
  for(let k=0;k<8;k++) {
   const P=z/2-z**3/16+z**5/384-z**7/18432+z**9/1474560;
   const d=.5-3*z*z/16+5*z**4/384-7*z**6/18432+9*z**8/1474560;
   z=calc('z-(z/2-z^3/16+z^5/384-z^7/18432+z^9/1474560-y)/(.5-3*z^2/16+5*z^4/384-7*z^6/18432+9*z^8/1474560)',z-(P-y)/d);
  }
  return z;
 }
 function* actions() {
  note('overview','Inspect the glass sample, coil, ammeter, and dual-phase lock-in amplifier.',false,4);
  yield* photo('calibration','Record the specifications marked on the sample and coil.',views.calibration());
  yield* photo('rotor','Inspect the analyzer, its bearing, and its angular scale.',views.rotor());
  yield front();if(readDisplay().power)yield camera.hit('power','press');
  yield* set('tau',.5);yield* set('phase',0);yield wait(5);
  const samples=[];
  for(const a of [0,45,90,135]) {
   yield front();yield* set('analyzer',a);yield wait(3);
   yield camera.lookAt(views.readout().target,views.readout().horizontal,views.readout().vertical,views.readout().zoom);
   samples.push(save('zero-'+a));note('zero-'+a,'Read the DC optical power and analyzer angle.',false,3);
  }
  const cal=opticalCalibration(samples);
  calc('hypot(P0-P90,P45-P135)',cal.spanUW);calc('atan2(P45-P135,P0-P90)/2',cal.betaDeg*Math.PI/180);
  // Values are the visible manufacturer's winding/rod specifications.
  const coil={length:220,radius:32,turns:2000,sampleLength:100};
  const B=calc('mu0*N/(2*a)*(F(L/2)-F(-L/2)), F(x)=sqrt(R^2+(x+a/2)^2)-sqrt(R^2+(x-a/2)^2)',geometricBLperA(coil));
  const estimates=[];
  for(const I of [1.2,2.4]) {
   const rows=[];
   yield front();yield* set('current',I);
   if(readDisplay().polarity<0)yield camera.hit('reverse','press');
   if(!readDisplay().power)yield camera.hit('power','press');
   for(const polarity of [1,-1]) {
    yield front();if(readDisplay().polarity!==polarity)yield camera.hit('reverse','press');
    for(const a of [nearest(cal.betaDeg+45,.01),nearest(cal.betaDeg+135,.01)]) {
     yield front();yield* set('analyzer',a);yield wait(6);
     yield camera.lookAt(views.readout().target,views.readout().horizontal,views.readout().vertical,views.readout().zoom);
     rows.push(save('sample-'+I+'-'+polarity+'-'+a));note('sample-'+rows.length+'-'+I,'Record DC, X, Y, and the analyzer angle.',false,3);
     yield* photo('current-'+rows.length+'-'+I,'Read the RMS current and the phase of the electrical reference.',views.driver());
    }
   }
   const [p0,p1,m0,m1]=rows;
   const x=calc('(Xp0-Xp1-Xm0+Xm1)/4',(p0.xUW-p1.xUW-m0.xUW+m1.xUW)/4);
   const y=calc('(Yp0-Yp1-Ym0+Ym1)/4',(p0.yUW-p1.yUW-m0.yUW+m1.yUW)/4);
   const phase=p0.currentPhaseDeg*Math.PI/180;
   const signal=calc('X*cos(phiI)+Y*sin(phiI)',x*Math.cos(phase)+y*Math.sin(phase));
   const slope=calc('span*sin(2*(alpha-beta))',cal.spanUW*Math.sin(2*(p0.angleDeg-cal.betaDeg)*Math.PI/180));
   const q=calc('sqrt(2)*signal/slope',Math.SQRT2*signal/slope);
   const theta=invert(q)/2;
   const value=calc('theta/(sqrt(2)*(Irms_plus+Irms_minus)/2*BLperA)',theta/(Math.SQRT2*(p0.currentRmsA+m0.currentRmsA)/2*B));
   estimates.push(value);
  }
  const verdet=calc('(V1+V2)/2',(estimates[0]+estimates[1])/2);
  summary.calculation={calibration:cal,geometricBLperA:B,estimates,verdet};
  summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  if(summary.publicCallsIncludingArithmetic>250)throw Error('Reference public-call budget exceeded');
  note('result',`The measured Verdet constant is ${verdet.toFixed(3)} rad/(T·m).`,true,5);
  yield {action:'answer',verdet};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
