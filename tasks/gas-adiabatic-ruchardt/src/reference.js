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
  note('overview','从放气和回温过程测定气样的绝热指数',false);
  const room=ambientView();
  note('ambient','读取环境绝对压力 '+label(state.ambientKPa));
  yield camera.lookAt(room.target,room.horizontal,room.vertical,room.zoom);
  yield front();
  if(state.vent) yield camera.hit('vent','press');
  yield wait(60);
  for(let i=0;state.gaugeKPa<9 && i<8;i++) {
   for(let stroke=0;stroke<6;stroke++) yield camera.hit('pump','press');
   yield wait(60);
  }
  const first=gauge();
  yield* meter('initial','在室温下记录放气前示值 '+label(first));
  yield front();
  note('valve','打开排气阀，短时间内向环境放气');
  yield camera.hit('vent','press');
  yield* meter('pressure','近距离观察压力表随放气变化');
  yield wait(.45);
  const vented=gauge();
  note('vented','压力接近环境，记录此时压力表示值 '+label(vented),false,2.6);
  yield front();
  note('seal','气体降温后关闭排气阀，密闭回温');
  yield camera.hit('vent','press');
  yield wait(60);
  const final=gauge();
  yield* meter('reheat','回到室温后读取示值 '+label(final));
  const base=state.ambientKPa;
  const p1=base+first-vented,p3=base+final-vented;
  const gamma=Math.log(p1/base)/Math.log(p1/p3);
  summary.readings.push({ambientKPa:base,first,vented,final,p1,p3});
  note('result','以环境压力为基准，计算气体绝热指数 '+gamma.toFixed(3),true,5.5);
  yield {action:'answer',gamma};
 }
 const it=actions();
 return {next:()=>it.next().value??null};
}
