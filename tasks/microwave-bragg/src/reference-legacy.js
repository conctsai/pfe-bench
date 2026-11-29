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
  note('overview','Changing the angle between the specimen and the receiver, measuring the spacing of the periodic crystal faces.',false);
  if(!state.power)yield camera.hit('power','press');
  note('lattice','Observation of periodic specimens with a limited number of layers and two microwave antennas');
  yield photo(latticeView(state));
  yield front();
  yield* setting(12);
  note('angles','Adjust the two turntables according to the geometric relationship between the crystal face and the exit direction.');
  yield photo(angleView(state));
  yield front();
  let best={theta:12,signal:-Infinity};
  for(let theta=12;theta<=49;theta++){
   const row=yield* setting(theta);
   if(row.signal>best.signal)best=row;
   if(best.signal>30&&theta>=best.theta+2&&row.signal<best.signal*.65)break;
  }
  if(best.signal<=30)throw Error('No first-order diffraction peak');
  note('coarse','Locating the first diffraction peak by the variation of the received voltage with angle');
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
  note('peak','The fine scan locates the diffraction peak at a lattice-plane angle of about '+peak.theta.toFixed(1)+'°');
  yield photo(meterView(state));
  const d=(299.792458/G.frequencyGHz)/(2*Math.sin(peak.theta*Math.PI/180));
  note('result','The microwave wavelength and first-order peak angle give a plane spacing of '+d.toFixed(2)+' mm',true,5.5);
  yield {action:'answer',d};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
