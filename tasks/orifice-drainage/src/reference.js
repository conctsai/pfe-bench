import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,calibrationView,jetView} from './render.js';
import {measureAperture} from './aperture-reference.js';

export function createPolicy(state,renderer,view,readVisible) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;summary.acquisitions=[];
 let calibration,headZero=0;
 const acquire=group=>{
  const r=readVisible()[group];
  if(!r)throw Error('Native panel is not legible in the current public frame: '+group);
  summary.acquisitions.push({step:state.action_index,panel:group,reading:structuredClone(r)});
  return r;
 };
 const hydraulic=()=>{
  const r=acquire('hydraulic');
  if(r.overload||![r.headMm,r.massG,r.elapsedS].every(Number.isFinite))throw Error('Valid instrument readings');
  return {...r,rawHeadMm:r.headMm,headMm:r.headMm-headZero,calibration}; // previously observed certificate, not an off-view read
 };
 function* photo(name,caption,p=meterView(state)) {
  const a=camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
  const remaining=p.zoom/(view().zoom*a.zoom);
  yield a;if(remaining>1.00001)yield {action:'look',zoom:remaining};
  // Captions and acquisitions occur only AFTER the public view was rendered.
  note(name,typeof caption==='function'?caption():caption,false);
 }
 function* actions() {
  note('overview','Inspect the reservoir, orifice gate, movable collector, and weighing and timing station before starting.',false);
  yield front();
  yield* photo('initial',()=>{
   const r=summary.initial=hydraulic();
   return `Initial conditions: h = ${r.headMm.toFixed(1)} mm, m = ${r.massG.toFixed(1)} g, t = ${r.elapsedS.toFixed(2)} s; gate plate ${r.gatePercent.toFixed(1)}%, parking space ${r.carriageMm.toFixed(1)} mm, water replenishment ${r.pump?'on':'off'}, clock ${r.timerRunning?'Running':'Hold'}.`;
  });
  const initial=summary.initial;
  yield front();
  yield* photo('calibration','Hydraulic Calibration Plate: Orifice size, container cross-sectional area, density, gravitational acceleration, and instrument resolution.',calibrationView(state));
  calibration=acquire('calibration');
  yield front();yield camera.hit('gate','turn',-4);
  if(initial.pump)yield camera.hit('pump','press');
  yield camera.hit('reset','press');
  yield camera.hit('carriage','turn',(300-initial.carriageMm)/G.carriagePitchMm);
  yield camera.hit('gate','turn',4);
  let previousHead=null;
  for(let j=0;j<18;j++){
   yield wait(30);yield* photo('empty-level-'+j,'Waiting for the original liquid level reading after drainage.');const h=hydraulic().headMm;
   if(previousHead!==null&&Math.abs(h-previousHead)<.051){headZero=h;summary.headZero=h;break;}
   previousHead=h;yield front();
  }
  if(summary.headZero===undefined)throw Error('Empty level did not settle within the measurement window');
  yield front();yield camera.hit('gate','turn',-4);
  const holeMm=state.variant==='bench'?(yield* measureAperture({camera,front,acquire,photo,summary})):calibration.holeMm;
  yield wait(2);yield camera.hit('empty','press');yield wait(2);yield camera.hit('tare','press');
  // The receiver has not moved since its visible initial indication.
  yield* photo('before-fill','Before refilling, read the static head, tared mass, and position of the collecting cart.');
  const beforeFill=hydraulic();
  yield front();
  if(beforeFill.headMm<280) {
   yield camera.hit('pump','press');
   yield wait((280-beforeFill.headMm)*calibration.areaCm2*1e-7/G.pumpM3s);
   yield camera.hit('pump','press');yield wait(.5);
  }
  yield* photo('prepare','Start of the first interval. With the pump stopped, gate closed, and collector in place, record the starting mass and time.');
  let start=hydraulic();
  const estimates=[];
  for(let trial=1;trial<=2;trial++) {
   yield front();
   if(trial>1) {
    yield camera.hit('reset','press');
    yield* photo('second-start','Static head, mass, and clock after reset.');
    start=hydraulic();yield front();
   }
   yield camera.hit('timer','press');yield camera.hit('gate','turn',4);
   if(trial===1) {
    yield wait(10);yield front();
    yield* photo('jet','With the drain fully open, check that the jet enters the collecting vessel. Keep the jet tip and vessel rim in view. The flowing jet exerts an impact force on the balance.',jetView(state));
    yield wait(10);
   } else yield wait(20);
   yield front();yield camera.hit('gate','turn',-4);yield camera.hit('timer','press');yield wait(2);
   let end;
   yield* photo(trial===1?'first':'second',()=>{
    end=hydraulic();
    return `At the end of paragraph ${trial}, the real screen shows: h = ${end.headMm.toFixed(1)} mm, m = ${end.massG.toFixed(1)} g, t = ${end.elapsedS.toFixed(2)} s; static readings after the gate is closed.`;
   });
   const massG=end.massG-start.massG,timeS=end.elapsedS-start.elapsedS,c=calibration;
   const inventoryG=(start.headMm-end.headMm)/1000*c.areaCm2*1e-4*c.rho*1000;
   const recovery=massG/inventoryG;
   if(!(recovery>.985&&recovery<1.015))throw Error('The collected volume disagrees with the measured level drop. Check for spillage or missed collection.');
   const a=Math.PI*(holeMm/2000)**2,rootMean=(Math.sqrt(start.headMm/1000)+Math.sqrt(end.headMm/1000))/2;
   const cd=massG/1000/(c.rho*a*Math.sqrt(2*c.g)*timeS*rootMean);
   estimates.push(cd);
   summary.readings.push({trial,start,end,holeMm,massG:Number(massG.toFixed(1)),timeS:Number(timeS.toFixed(2)),recovery,coefficient:cd});
  }
  const coefficient=Number(((estimates[0]+estimates[1])/2).toFixed(4));
  note('result','The instruments hold the final liquid level, static mass, and time from the second interval. Use the measurements to submit the dimensionless discharge coefficient.',true,5.5);
  yield {action:'answer',coefficient};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
