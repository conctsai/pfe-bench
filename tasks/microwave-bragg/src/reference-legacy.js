import {nearest,referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {angleView,latticeView,meterView} from './render.js';

export function createLegacyPolicy(state,renderer,view) {
 const {camera,summary,note,front,turnTo}=referenceTools(state,renderer,view);
 delete summary.readings;
 const photo=pose=>camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 function* setting(angle) {
  yield* turnTo('crystal',angle,()=>state.crystalDeg,G.crystalPitch);
  yield* turnTo('receiver',2*angle,()=>state.receiverDeg,G.receiverPitch);
  const row={theta:nearest(state.crystalDeg,.1),receiver:nearest(state.receiverDeg,.1),signal:nearest(state.signalMV,.1)};
  return row;
 }
 function* actions() {
  note('overview','改变试样与接收器的角度，测量周期晶面的间距',false);
  if(!state.power)yield camera.hit('power','press');
  note('lattice','观察有限层数的周期试样和两只微波喇叭');
  yield photo(latticeView(state));
  yield front();
  yield* setting(12);
  note('angles','按晶面与出射方向的几何关系，分别调整两只转台');
  yield photo(angleView(state));
  yield front();
  let best={theta:12,signal:-Infinity};
  for(let theta=12;theta<=49;theta++){
   const row=yield* setting(theta);
   if(row.signal>best.signal)best=row;
   if(best.signal>30&&theta>=best.theta+2&&row.signal<best.signal*.65)break;
  }
  if(best.signal<=30)throw Error('No first-order diffraction peak');
  note('coarse','从接收电压随角度的变化定位第一衍射峰');
  yield photo(meterView(state));
  yield front();
  const center=best.theta;
  const fine=[];
  for(let i=-12;i<=12;i++){
   const theta=nearest(center+i*.1,.1);
   if(theta>=12&&theta<=49)fine.push(yield* setting(theta));
  }
  const index=fine.reduce((best,row,i)=>row.signal>fine[best].signal?i:best,0);
  const peak=fine[index];
  yield* setting(peak.theta);
  note('peak','细扫确认衍射峰，晶面角约 '+peak.theta.toFixed(1)+'°');
  yield photo(meterView(state));
  const d=(299.792458/G.frequencyGHz)/(2*Math.sin(peak.theta*Math.PI/180));
  note('result','由微波波长和一级峰角求得晶面间距 '+d.toFixed(2)+' mm',true,5.5);
  yield {action:'answer',d};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
