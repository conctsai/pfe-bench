import {integer,keys,number} from '../shared/validate.js';

export const BANK_TASK='oscilloscope-xy';
export const BANK_CONTROLS={sourceA:{label:'OUTPUT'},sourceB:{label:'BAND'}};
export const FREQUENCY_RATIOS=[[1,3],[1,2],[2,3],[3,4],[4,3],[3,2],[2,1],[3,1]];

export function createBanks(initial,rng){
 const inputs=initial.signals??[{},{},{}];
 if(!Array.isArray(inputs)||inputs.length!==3)throw Error('Expected three signals');
 const bands=[[320,460],[600,760],[950,1180]];
 const signals=inputs.map((item,index)=>{
  const [lo,hi]=bands[index],config=keys(item,['frequency','amplitude','offset','phase'],'signal');
  return {
   frequency:number(config.frequency??(lo+(hi-lo)*rng()),120,1250,'signal frequency'),
   amplitude:number(config.amplitude??(.9+2.1*rng()),.7,4,'signal amplitude'),
   offset:number(config.offset??(1.2*rng()-.6),-1.5,1.5,'signal offset'),
   phase:number(config.phase??(2*Math.PI*rng()),-1000,1000,'signal phase'),
  };
 });
 const allowed=FREQUENCY_RATIOS.map(pair=>pair.join(':'));
 const ratios=initial.ratios??Array.from({length:3},()=>{
  const [ratio]=allowed.splice(Math.floor(rng()*allowed.length),1);
  return ratio;
 });
 if(!Array.isArray(ratios)||ratios.length!==3)throw Error('Expected three frequency ratios');
 const references=signals.map((signal,i)=>{
  const ratio=FREQUENCY_RATIOS.find(pair=>pair.join(':')===ratios[i]);
  if(!ratio)throw Error('Invalid frequency ratio');
  const [p,q]=ratio,nominal=signal.frequency*q/p;
  const center=nominal*(1+(rng()-.5)*.028),halfSpan=center*.046;
  const frequency=center+(rng()-.5)*1.45*halfSpan;
  return {min:center-halfSpan,max:center+halfSpan,frequency,frequencyFine:0};
 });
 const a=integer(initial.sourceA??1,1,3,'source A')-1;
 const b=integer(initial.sourceB??1,1,3,'source B')-1;
 return {signals,references,a,b,inputHistory:[{time:-1000,index:a}]};
}
