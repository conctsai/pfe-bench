import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,standardView,wiringView} from './render.js';

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const voltmeter=state.variant==='voltmeter';
 const setSource=voltage=>turnTo('voltage',voltage,()=>state.setV,G.voltagePitch);
 const setResistor=ohms=>turnTo('resistance',ohms,()=>state.resistanceOhm,voltmeter?G.seriesPitch:G.shuntPitch);
 const read=()=>({I:nearest(state.currentUA,.1),V:nearest(state.terminalV,.0001),deflection:nearest(state.fraction,.005)});

 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }

 function* actions() {
  note('overview','测量表头参数，再按要求改装量程',false);
  yield* photo('wiring','查看表头、标准表和改装支路',wiringView(state));
  yield front();
  if(state.route!=='direct')yield camera.hit('route','press');
  yield* setSource(.04);
  if(!state.power)yield camera.hit('power','press');
  yield wait(1.6);
  for(const voltage of [.065,.10,.15,.21,.275,.325]) {
   if(state.fraction>=.50)break;
   yield* setSource(voltage);
   yield wait(1.6);
  }
  const direct=read();
  if(direct.deflection<.35||direct.deflection>.99)throw Error('Insufficient direct deflection');
  yield* photo('needle','读取表头指针相对于满刻度的偏转',meterView(state));
  yield front();
  yield* photo('standard','读取同一工况的标准电流和端电压',standardView(state));
  yield front();
  const Rg=direct.V/(direct.I*1e-6);
  const Ig=direct.I/direct.deflection;
  const Rx=voltmeter?G.voltTargetV/(Ig*1e-6)-Rg:Rg*Ig/(G.ampTargetUA-Ig);
  yield* setSource(0);
  yield* setResistor(nearest(Rx,.01));
  yield camera.hit('route','press');
  const load=voltmeter?Rg+Rx:(Rg*Rx)/(Rg+Rx);
  const verifyV=voltmeter?G.voltTargetV*(1+G.sourceR/load):
   (G.sourceR+load)*G.ampTargetUA*1e-6;
  yield* setSource(verifyV);
  yield wait(1.6);
  const calibrated=read();
  summary.readings.push({route:'direct',...direct},{route:'converted',...calibrated,resistor:state.resistanceOhm});
  yield* photo('converted','设置附加电阻，切换改装支路并检查满量程',wiringView(state));
  yield front();
  yield* photo('checked','用标准表核对满量程附近的电压和电流',standardView(state));
  note('result','表头内阻约 '+Rg.toFixed(1)+' Ω，满偏电流约 '+Ig.toFixed(1)+' μA，附加电阻 '+Rx.toFixed(1)+' Ω',true,5.5);
  yield {action:'answer',Rg,Ig,Rx};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
