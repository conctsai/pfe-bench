import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {ambientView,meterView} from './render.js';

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const step=state.variant==='digital'?.01:.1;
 const gauge=()=>nearest(state.gaugeKPa,step);
 const label=x=>x.toFixed(state.variant==='digital'?2:1)+' kPa';
 function* meter(name,caption) {
  const v=meterView(state);
  note(name,caption);
  yield camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);
 }
 function* actions() {
  note('overview','Determination of the adiabatic index of a gas sample from the gas release and warming process',false);
  const room=ambientView();
  note('ambient','Read the absolute ambient pressure, '+label(state.ambientKPa));
  yield camera.lookAt(room.target,room.horizontal,room.vertical,room.zoom);
  yield front();
  if(state.vent) yield camera.hit('vent','press');
  yield wait(60);
  for(let i=0;state.gaugeKPa<9 && i<8;i++) {
   for(let stroke=0;stroke<6;stroke++) yield camera.hit('pump','press');
   yield wait(60);
  }
  const first=gauge();
  yield* meter('initial','At room temperature, record the pressure before venting, '+label(first));
  yield front();
  note('valve','Opening the exhaust valve to release air into the environment for a short period of time');
  yield camera.hit('vent','press');
  yield* meter('pressure','Close-range observation of pressure gauge changes with air release');
  yield wait(.45);
  const vented=gauge();
  note('vented','As the pressure approaches ambient, record the gauge reading, '+label(vented),false,2.6);
  yield front();
  note('seal','After the gas temperature drops, close the exhaust valve and seal the system to return to a warmer temperature.');
  yield camera.hit('vent','press');
  yield wait(60);
  const final=gauge();
  yield* meter('reheat','After the gas returns to room temperature, read the gauge, '+label(final));
  const base=state.ambientKPa;
  const p1=base+first-vented,p3=base+final-vented;
  const gamma=Math.log(p1/base)/Math.log(p1/p3);
  summary.readings.push({ambientKPa:base,first,vented,final,p1,p3});
  note('result','Using ambient pressure as the reference gives a heat-capacity ratio of '+gamma.toFixed(3),true,5.5);
  yield {action:'answer',gamma};
 }
 const it=actions();
 return {next:()=>it.next().value??null};
}
