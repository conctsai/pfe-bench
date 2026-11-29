import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {rad} from './physics.js';
import {coilView,compassView,meterView,currentView,calibrationView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const poseAction=p=>camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);yield poseAction(pose);
 }
 const capture=label=>{
  const r=read();
  if(!r.stable)throw Error('磁针尚未稳定');
  const v={label,currentA:r.currentA,angleDeg:r.angleDeg};
  summary.readings.push(v);return v;
 };
 function* actions() {
  note('overview','用线圈电流产生已知横向场，正反向测量本站点水平地磁场',false);
  yield* photo('coil','辨认圆线圈、中心磁针、转台和调节螺杆',coilView(state));
  yield* photo('calibration','读取铭牌的匝数、平均半径及中心场常数',calibrationView(state));
  const k=read().coilConstantUT;
  yield front();
  if(read().power)yield camera.hit('power','press');
  // Twelve-turn physical travel: seek the zero stop using a legal public turn.
  yield camera.hit('current','turn',-20);
  yield wait(9);
  const zeroBefore=capture('未对准的零电流角');
  yield camera.hit('azimuth','turn',zeroBefore.angleDeg/G.azimuthPitchDeg);
  yield wait(3);
  const zero=capture('对准后零电流角');
  yield* photo('zero','断电转动线圈与刻度盘，使磁针指向零度；记录零位',meterView(state));
  yield front();
  if(read().polarity<0)yield camera.hit('reverse','press');
  const levels=state.variant==='bench'?[.35,.45]:[.17,.23];
  let setting=0;
  const estimates=[];
  for(let j=0;j<levels.length;j++) {
   yield camera.hit('current','turn',(levels[j]-setting)/G.currentPitchA);setting=levels[j];
   if(!read().power)yield camera.hit('power','press');
   if(read().polarity<0)yield camera.hit('reverse','press');
   yield wait(9);
   const p=capture('第'+(j+1)+'组正向');
   if(j===0)yield* photo('needle','玻璃盖下的红端随合场偏转；刻度与光学角度读数对应',compassView(state));
   yield* photo('positive'+(j+1),'正向稳定磁针角 '+p.angleDeg.toFixed(1)+'°',meterView(state));
   yield* photo('current'+(j+1),'读取实际正向电流 '+p.currentA.toFixed(4)+' A，不用旋钮设定值代替',currentView(state));
   yield front();yield camera.hit('reverse','press');yield wait(9);
   const m=capture('第'+(j+1)+'组反向');
   yield* photo('negative'+(j+1),'反向稳定磁针角 '+m.angleDeg.toFixed(1)+'°',meterView(state));
   yield* photo('reverseCurrent'+(j+1),'记录反向有符号电流 '+m.currentA.toFixed(4)+' A',currentView(state));
   const field=k*(p.currentA-m.currentA)/(Math.tan(rad(p.angleDeg))-Math.tan(rad(m.angleDeg)))/Math.cos(rad(zero.angleDeg));
   estimates.push(field);
   yield front();
  }
  const field=estimates.reduce((a,b)=>a+b,0)/estimates.length;
  summary.readings.push({label:'公开读数计算',coilConstantUT:k,estimatesUT:estimates,fieldUT:field});
  note('result','按正反向正切差计算并取两组平均，水平背景场约 '+field.toFixed(2)+' μT',true,6);
  yield {action:'answer',field};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
