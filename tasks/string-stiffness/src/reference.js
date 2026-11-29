// Author-only aiming and optical/native scale readings. Never reads hidden mu,
// eigenfrequencies, modal energy or a grading target to decide the answer.
import {project} from '../shared/stage.js';
import {G} from './physics.js';
import {massZ} from './geometry.js';
export function createStringPolicy(s,renderer,getView,read){
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 function* setFrequency(f){f=Math.round(f*100)/100;for(let k=0;k<30;k++){const d=f-read().frequency;if(Math.abs(d)<.004)break;const coarse=Math.abs(d)>8;yield {...click('turn',coarse?'coarse':'frequency'),turns:Math.max(-8,Math.min(8,d/(coarse?20:1)))};}}
 function inspect(p,zoom,vertical=0){const point=project(getView(),p);return {action:'look',horizontal:-getView().horizontal,vertical:vertical-getView().vertical,zoom,focus_x:point.x,focus_y:point.y};}
 function* run(){
  yield {action:'front'};if(!s.power)yield click('press','power');if(Math.abs(s.drive-.015)>1e-7)yield {...click('turn','drive'),turns:(.015-s.drive)/.005};
  // Frequency sweep from below the first mode. A is read from the actual shutter
  // trace against the physical millimetre background; no resonance button exists.
  let best={f:5,A:0},rising=false,lower=5,upper=7,previous=0;
  for(let f=5;f<=65;f+=1){yield*setFrequency(f);yield {action:'wait',seconds:2};const A=read().amplitude;
   if(A>best.A){best={f,A};rising=true;}if(rising&&f>=best.f+2&&A<best.A-.2){lower=Math.max(5,best.f-1);upper=best.f+1;break;}previous=A;
  }
  for(let pass=0;pass<4;pass++){
   const f1=lower+(upper-lower)/3,f2=upper-(upper-lower)/3;
   yield*setFrequency(f1);yield {action:'wait',seconds:2};const A=read().amplitude;
   yield*setFrequency(f2);yield {action:'wait',seconds:2};const B=read().amplitude;
   if(A>B)upper=f2;else if(B>A)lower=f1;else {lower=f1;upper=f2;}
  }
  const f=Math.round((lower+upper)*50)/100;yield*setFrequency(f);yield {action:'wait',seconds:2};
  yield inspect([(100+s.endX)/2,72.35,200],1.5,4);yield {action:'front'};
  yield inspect([s.endX,-38,175],4,50);yield {action:'front'};
  yield inspect([s.endX+20,-14.2,massZ(s)],5,0);yield {action:'front'};
  yield inspect([300,-260.6,-217],3,0);
  const L=(Math.round(s.endX)-100)/1000,m=Math.round(s.mass*1000)/1000,frequency=read().frequency,mu=m*G/(4*L*L*frequency*frequency);
  yield {action:'answer',mu:Number(mu.toPrecision(6))};
 }
 const it=run();return {next(){return it.next().value??null;}};
}
