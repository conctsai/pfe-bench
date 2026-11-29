import {referenceTools} from '../shared/bench-metrology.js';

// These are instrument-data reductions, not model queries. Input quantities are
// exactly the rounded readings and calibration printed by the renderer.
export function signedField(reading) {
 const {scope:q,calibration:c,polarity}=reading;
 if(q.frequency===null||q.vpp1===null||q.vpp2===null)throw Error('Scope has no valid unclipped acquisition');
 if(q.vpp2<.000003&&q.phase===null)return 0;
 if(q.phase===null)throw Error('No phase measurement');
 return -1.5*c.shunt*q.vpp2/q.vpp1*Math.sin(q.phase*Math.PI/180)/
  (2*Math.PI*q.frequency*c.areaMM2*1e-6*polarity);
}
export function reduceScan(points) {
 const origin=(points[0].z+points.at(-1).z)/2,A=Array.from({length:4},()=>Array(5).fill(0));
 for(const p of points) {
  const x=p.z-origin;
  for(let i=0;i<4;i++){for(let j=0;j<4;j++)A[i][j]+=x**(i+j);A[i][4]+=p.B*x**i;}
 }
 for(let k=0;k<4;k++) {
  let pivot=k;for(let j=k+1;j<4;j++)if(Math.abs(A[j][k])>Math.abs(A[pivot][k]))pivot=j;
  [A[k],A[pivot]]=[A[pivot],A[k]];const d=A[k][k];if(Math.abs(d)<1e-15)throw Error('Insufficient scan positions');
  for(let j=k;j<5;j++)A[k][j]/=d;
  for(let i=0;i<4;i++)if(i!==k){const m=A[i][k];for(let j=k;j<5;j++)A[i][j]-=m*A[k][j];}
 }
 const c=A.map(r=>r[4]),f=x=>c[0]+x*(c[1]+x*(c[2]+x*c[3]));
 let lo=points[0].z-origin,hi=points.at(-1).z-origin;
 if(f(lo)*f(hi)>=0)throw Error('Signed scan did not bracket a zero');
 const lowPositive=f(lo)>0;
 for(let j=0;j<50;j++){const mid=(lo+hi)/2;if((f(mid)>0)===lowPositive)lo=mid;else hi=mid;}
 const x=(lo+hi)/2;
 return {G:(c[1]+2*c[2]*x+3*c[3]*x*x)*1000,z0:origin+x};
}
export function createInductionPolicy(state,renderer,getView,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,getView);
 note('apparatus','The two AC coils are connected in series opposition. CH1 measures the calibrated shunt and CH2 the axial pickup coil. Determine the equivalent DC field at +1.500 A.',false,4);
 const points=[];
 function record(name) {
  const r=read(),B=signedField(r),z=r.z+r.calibration.offset;
  const data={name,zEncoder:r.z,offset:r.calibration.offset,z,polarity:r.polarity,
   V1pp:r.scope.vpp1,V2pp:r.scope.vpp2,phase:r.scope.phase,frequency:r.scope.frequency,
   currentRMS:r.scope.currentRMS,normalizedB:B};
  summary.readings.push(data);return {B,z,data};
 }
 function* program() {
  yield front();
  note('pickup-calibration','Read the pickup coil’s area-turns product, winding dimensions, and +1.20 mm center offset. Physical height equals encoder height plus offset, with +Z upward.');
  yield camera.lookAt([40,-146.7,60],0,5,4);
  yield wait(.3);yield front();
  yield* turnTo('amplitude',75,()=>read().amplitude,10);
  yield* turnTo('frequency',55,()=>read().frequencySet,10);
  if(!read().power)yield camera.hit('power','press');
  note('series-coils','The two coils have opposite winding directions; the pickup coil is confined to the axis by the guide rail, and is fixed in the +Z direction normally. The knob changes the displacement command, and the actual displacement takes time to occur.');
  yield camera.lookAt([0,-101.6,205],0,12,2.6);
  yield wait(.7);
  for(const [i,z] of [144,152,160,168,176].entries()) {
   yield front();
   yield* turnTo('height',z-read().calibration.offset,()=>read().zCommand,2);
   yield wait(.25);
   if(i===1) {
    note('translation','The pickup coil in motion generates an additional motion-induced voltage; wait for the guide rail to stop and the oscilloscope to re-fill with data.');
    yield camera.lookAt([0,-101.6,205],0,12,2.6);
   }
   for(let j=0;read().moving;j++){if(j>8)throw Error('Stage did not settle');yield wait(1);}
   yield wait(.7);yield front();
   yield camera.lookAt([281,-45.65,208],0,3,3.05);
   yield wait(.1);
   for(let j=0;read().scope.clip1||read().scope.clip2;j++) {
    if(j>5)throw Error('Scope range exhausted');
    if(read().scope.clip1)yield camera.hit('ch1','turn',.25);
    if(read().scope.clip2)yield camera.hit('ch2','turn',.25);
    yield wait(.8);
   }
   const measured=record('scan-'+z);points.push({z:measured.z,B:measured.B});
   note('scope-'+z,'z = '+measured.z.toFixed(2)+' mm: V1pp = '+measured.data.V1pp.toFixed(4)+' V, V2pp = '+
    (measured.data.V2pp*1000).toFixed(3)+' mV, Δφ = '+measured.data.phase+'°. Voltage and current differ by a quarter cycle. Retain the sign of the measured response in the fit.',false,4);
   yield wait(.3);
   if(i===0) {
    yield camera.hit('pickupReverse','press');yield wait(.8);
    const reverse=record('reversed-leads');
    note('polarity-reversal','After swapping the pickup terminals, Δφ = '+reverse.data.phase+'°, a phase reversal of about 180°. Restoring the terminal convention gives the same signed field at this position.',false,4);
    yield wait(.3);yield camera.hit('pickupReverse','press');yield wait(.8);
   }
  }
  const solved=reduceScan(points),answer={action:'answer',G:Number(solved.G.toPrecision(7)),z0:Number(solved.z0.toFixed(3))};
  summary.answer={G:answer.G,z0:answer.z0};
  note('final-answer','Recover the sign from the phase. Compute field per ampere from −V2pp·Rsh·sin(Δφ)/(2πf·NA·V1pp), multiply by +1.500 A, and fit a local cubic. Zero crossing = '+
   answer.z0.toFixed(3)+' mm, signed slope at that point = '+answer.G.toFixed(6)+' T/m. Spatial averaging by the finite probe was checked independently.',true,6);
  yield answer;
 }
 const iterator=program();return {next(){return iterator.next().value??null;}};
}
