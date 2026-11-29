import {referenceTools} from '../shared/bench-metrology.js';
import {CH} from './constant-head-geometry.js';
import {chMeterView,chCalibrationView,chLevelView,chJetView,chOverflowView} from './constant-head-render.js';

export function createConstantHeadPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Recorder compatibility: the same chapter objects and public action indices.
 state.referenceChapters=summary.chapters;
 const read=()=>{const r=readDisplay();if(r.overload||![r.headMm,r.massG,r.elapsedS].every(Number.isFinite))throw Error('Effective mass, head, and time readings');return r;};
 function* photo(name,caption,p=chMeterView()) {
  note(name,caption);yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 }
 function* actions() {
  note('overview','Initial state overview: Left independent overflow weir, orifice, water receiving funnel, and weighing branch; this initial state does not indicate that the water head has stabilized.',false);
  yield front();
  summary.initial=read();
  const r=summary.initial;
  yield* photo('initial',`Initial conditions on the real screen: h = ${r.headMm.toFixed(1)} mm, m = ${r.massG.toFixed(1)} g, t = ${r.elapsedS.toFixed(2)} s; set the flow rate to ${r.feedMlS.toFixed(1)} mL/s, ${r.pump?'on':'off'}, the gate valve at ${r.gatePercent.toFixed(1)}%, ${r.overflowing?'overflow':'non-overflow'}, ${r.timerRunning?'water collection / operation':'Bypass / Hold'}. A single frame cannot prove that the adjustment has been made.`);
  yield front();
  yield* photo('calibration','Record the aperture, density, and gravitational acceleration; 240 mm is the top of the overflow weir, not the actual working head.',chCalibrationView());
  yield front();yield camera.hit('reset','press');yield camera.hit('gate','turn',-4);
  yield* turnTo('feed',70,()=>read().feedMlS,CH.feedPitchMlS);
  if(!read().pump)yield camera.hit('pump','press');
  yield camera.hit('gate','turn',4);
  summary.regulation=[read()];yield wait(5);summary.regulation.push(read());
  yield* photo('approach','The level continues to change as water enters and flows out through the orifice. Begin measuring once overflow is continuous and the level reading is stable.',chLevelView());
  yield front();
  let stable=0;
  for(let i=0;stable<2;i++) {
   if(i>=24)throw Error('Unstable overflow of the water supply');
   const before=read();yield wait(5);const after=read();summary.regulation.push(after);
   stable=after.overflowing&&Math.abs(after.headMm-before.headMm)<=.1?stable+1:0;
  }
  yield* photo('overflow','The independent overflow branch is used to discharge excess water. The water layer above the weir has a limited thickness, and it is necessary to measure the true head.',chOverflowView());
  yield front();yield* photo('equilibrium',`Continuous overflow, working head ${read().headMm.toFixed(1)} mm; orifice kept fully open.`);
  yield front();yield wait(2);yield camera.hit('empty','press');yield wait(2);yield camera.hit('tare','press');
  yield* photo('prepare','Divert the flow to bypass, empty the collecting vessel, and tare the balance. Leave the orifice, inflow, and overflow running while setting up the timed collection.');
  const estimates=[],flows=[];
  for(const [i,duration] of [20,30].entries()) {
   yield front();yield camera.hit('reset','press');const start=read();
   yield camera.hit('timer','press');yield wait(duration/2);const during=read();
   yield* photo(i===0?'collect':'repeat',i===0?'Trace the jet from the orifice into the funnel and through the diverter to the weighing branch. Determine the discharge coefficient from the timed collection.':`Second collection of water during the process: h = ${during.headMm.toFixed(1)} mm, m = ${during.massG.toFixed(1)} g, t = ${during.elapsedS.toFixed(2)} s; the mass still includes impact and dynamic response.`,i===0?chJetView():chMeterView());
   yield front();yield wait(duration/2);yield camera.hit('timer','press');yield wait(2);
   const end=read();
   if(![start,during,end].every(r=>r.overflowing&&r.gatePercent===100)||Math.max(start.headMm,during.headMm,end.headMm)-Math.min(start.headMm,during.headMm,end.headMm)>.2)
    throw Error('The hydraulic head changed during the measurement.');
   const massG=end.massG-start.massG,timeS=end.elapsedS-start.elapsedS;
   if(!(massG>100&&timeS>0))throw Error('A valid collection interval is required.');
   const c=end.calibration,headMm=(start.headMm+during.headMm+end.headMm)/3;
   const area=Math.PI*(c.holeMm/2000)**2;
   // Only the rendered, quantized mass, time, head and plate constants enter.
   estimates.push((massG/1000)/(c.rho*area*Math.sqrt(2*c.g*headMm/1000)*timeS));
   flows.push(massG/c.rho*1000/timeS);
   summary.readings.push({trial:i+1,start,during,end,massG:Number(massG.toFixed(1)),timeS,headMm});
   yield* photo(i===0?'first':'second',`After bypass interval ${i+1}, h = ${end.headMm.toFixed(1)} mm, m = ${end.massG.toFixed(1)} g, and t = ${end.elapsedS.toFixed(2)} s. The initial mass was ${start.massG.toFixed(1)} g, giving Δm = ${massG.toFixed(1)} g and Δt = ${timeS.toFixed(2)} s.`);
  }
  if(Math.abs(flows[0]-flows[1])/flows[0]>.005)throw Error('The two mass-to-time ratios disagree.');
  const coefficient=Number(((estimates[0]+estimates[1])/2).toFixed(4));
  note('result','The screen holds the second bypass measurement. Use both changes in mass and time and the measured constant head to calculate the discharge coefficient.',true,5.5);
  yield {action:'answer',coefficient};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
