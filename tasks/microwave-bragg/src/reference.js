import {compactReference} from './reference-compact.js';
import {FRONT as REFERENCE_FRONT} from './geometry.js';
import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {meterView,latticeView} from './render.js';
import {createLegacyPolicy} from './reference-legacy.js';

export function createPolicy(s,renderer,view,readDisplay){
 if(!s.hardening)return createLegacyPolicy(s,renderer,view);
 const {camera,summary,note,turnTo}=referenceTools(s,renderer,view);
 delete summary.readings;
 const keys={crystal:'crystalDeg',receiver:'receiverDeg',polarization:'polarizationDeg',
  attenuation:'attenuationDB',path:'pathMM',cell:'cellMM'};
 const pitches={},cal={};
 let dark,gain,saturation,lambda,index;
 const radians=x=>x*Math.PI/180;
 const value=id=>readDisplay()[keys[id]];
 function* photo(name,caption,pose=meterView()){
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* set(id,target){
  target=nearest(target,.1);
  if(target<value(id)&&['crystal','receiver','path'].includes(id))
   yield* turnTo(id,Math.max(0,target-1),()=>value(id),pitches[id]);
  yield* turnTo(id,target,()=>value(id),pitches[id]);
 }
 function* mode(target){
  for(let i=0;i<8&&readDisplay().sampleMode!==target;i++)
   yield camera.hit('sample','press');
  if(readDisplay().sampleMode!==target)throw Error('Input selector did not reach requested detent');
 }
 function* raw(){
  yield {action:'wait',seconds:1.6};
  const r=readDisplay(),v=r.signalMV-dark;
  const power=v/(gain-v/saturation);
  return {...r,score:power/(r.monitorMV/100)*10**(r.attenuationDB/10)};
 }
 function peak(rows,key){
  const j=rows.reduce((b,r,i)=>r.score>rows[b].score?i:b,0);
  if(j===0||j===rows.length-1)return rows[j][key];
  const a=rows[j-1],b=rows[j],c=rows[j+1],curvature=a.score-2*b.score+c.score;
  if(curvature>=0)return b[key];
  return b[key]+Math.max(-.5,Math.min(.5,(a.score-c.score)/(2*curvature)))
   *(c[key]-a[key])/2;
 }
 function interpolate(x,rows,from,to){
  return rows.reduce((sum,r,i)=>sum+r[to]*rows.reduce((p,q,j)=>
   i===j?p:p*(x-q[from])/(r[from]-q[from]),1),0);
 }
 const angle=(id,dial)=>interpolate(dial,cal[id],'dial','angle');
 const dial=(id,a)=>interpolate(a,cal[id],'angle','dial');
 function* paired(){
  yield* set('path',2);
  const a=yield* raw();
  yield* set('path',2+lambda/4);
  const b=yield* raw();
  return {...b,score:(a.score+b.score)/2};
 }
 function* angularCalibration(id,angles){
  // The stops physically establish shaft angles; no encoder coefficients enter.
  yield camera.hit(id,'turn',-20);
  yield camera.hit(id+'Stop','press');
  const rows=[];
  for(let i=0;i<angles.length;i++){
   if(i)yield camera.hit(id+'Stop','press');
   yield camera.hit(id,'turn',20);
   if(readDisplay()[id+'Stop']!==angles[i])throw Error('Stop not engaged');
   rows.push({dial:value(id),angle:angles[i]});
   yield* photo(id+'-stop-'+angles[i],'Angular stop and uncorrected drive reading');
  }
  yield camera.hit(id+'Stop','press');
  cal[id]=rows;
 }
 function* settings(theta, pair=true){
  yield* set('crystal',dial('crystal',theta));
  yield* set('receiver',dial('receiver',2*theta));
  return pair?yield* paired():yield* raw();
 }
 function* actions(){
  note('overview','Immersed lattice and manually operated microwave bridge',false);
  yield* photo('apparatus','Physical antenna, lattice, bridge and standards',latticeView(s));
  yield {action:'front'};
  yield* photo('raw-console','Native uncorrected readings and controls');
  lambda=299.792458/readDisplay().frequencyGHz;
  // Drive pitches are measured by one commanded revolution and raw dial change.
  for(const id of Object.keys(keys)){
   const before=value(id);
   yield camera.hit(id,'turn',1);
   pitches[id]=nearest(value(id)-before,.1);
   if(!(pitches[id]>0))throw Error('Drive pitch not observable');
  }
  yield* angularCalibration('crystal',[0,30,60]);
  yield* angularCalibration('receiver',[0,60,120]);
  yield* photo('physical-standards','Marked physical power standards',
   {horizontal:0,vertical:75,zoom:4,target:[525,-905,35]});
  yield {action:'front'};
  yield* photo('standards-console','Raw detector input and controls');
  if(!readDisplay().power)yield camera.hit('power','press');
  for(let i=0;i<3&&readDisplay().loadKOhm!==1;i++)yield camera.hit('load','press');
  yield* set('attenuation',0);
  yield* mode('DARK');yield {action:'wait',seconds:1.6};dark=readDisplay().signalMV;
  yield* photo('dark','Raw dark voltage');
  yield* mode('CAL6');yield {action:'wait',seconds:1.6};
  const v6=readDisplay().signalMV-dark;
  yield* photo('standard-6','6.0 uW standard and detector voltage');
  yield* mode('CAL24');yield {action:'wait',seconds:1.6};
  const v24=readDisplay().signalMV-dark;
  const ratio=(v6/6)/(v24/24);
  saturation=(24-6*ratio)/(ratio-1);
  gain=v6/6*(1+6/saturation);
  if(!(gain>0&&saturation>0))throw Error('Power standards did not identify detector response');
  yield* photo('standard-24','24.0 uW standard and detector voltage');
  yield* mode('AIR');yield* set('cell',0);
  const air=[];
  for(let x=0;x<=lambda/2+1;x+=3){
   yield* set('path',x);air.push(yield* raw());
  }
  const ap=peak(air,'pathMM'),af=[];
  for(let x=Math.max(0,ap-.6);x<=ap+.6+1e-6;x+=.6){
   yield* set('path',x);af.push(yield* raw());
  }
  yield* set('path',peak(af,'pathMM'));yield* raw();
  yield* photo('air-bridge','Air-arm fringe and carriage scale');
  yield* mode('CELL');const cell=[];
  for(let x=0;x<=100;x+=10){yield* set('cell',x);cell.push(yield* raw());}
  const peaks=[];
  for(let j=1;j<cell.length-1;j++)
   if(cell[j].score>cell[j-1].score&&cell[j].score>=cell[j+1].score)
    peaks.push(cell[j]);
  if(!peaks.length)throw Error('Fluid-cell full fringe not resolved');
  const cp=peaks[0].cellMM,cf=[];
  for(let x=cp-4;x<=cp+4;x+=2){yield* set('cell',x);cf.push(yield* raw());}
  const period=peak(cf,'cellMM');
  index=1+lambda/period;
  yield* set('cell',period);yield* raw();
  yield* photo('fluid-bridge','First full fluid-cell fringe and length reading');
  yield* mode('OUT');yield* set('receiver',dial('receiver',0));
  const pol=[];
  for(let x=-30;x<=30;x+=15){yield* set('polarization',x);pol.push(yield* raw());}
  const pp=peak(pol,'polarizationDeg'),pf=[];
  for(let x=pp-3;x<=pp+3;x+=3){yield* set('polarization',x);pf.push(yield* raw());}
  yield* set('polarization',peak(pf,'polarizationDeg'));
  yield* photo('polarization','Direct beam with manually varied receiver roll');
  yield* mode('LATTICE');const rows=[];
  yield* set('attenuation',3);
  for(let theta=6;theta<=36;theta+=4)
   rows.push({theta,...yield* settings(theta,false)});
  const maxima=[];
  for(let j=1;j<rows.length-1;j++)
   if(rows[j].score>rows[j-1].score&&rows[j].score>=rows[j+1].score&&rows[j].score>5)
    maxima.push(rows[j]);
  if(maxima.length<2)throw Error('Consecutive lattice orders not resolved');
  const measured=[];
  for(let order=1;order<=2;order++){
   const center=maxima[order-1].theta,fine=[];
   for(let j=-1;j<=1;j++)
    fine.push({theta:center+j*.5,...yield* settings(center+j*.5)});
   yield* set('crystal',dial('crystal',peak(fine,'theta')));
   yield* set('receiver',dial('receiver',2*peak(fine,'theta')));
   const theta=angle('crystal',value('crystal')),rp=2*theta,alignment=[];
   for(let offset=-.6;offset<=.6+1e-6;offset+=.6){
    yield* set('receiver',dial('receiver',rp+offset));
    alignment.push(yield* paired());
   }
   yield* set('receiver',peak(alignment,'receiverDeg'));
   const r=readDisplay();
   measured.push({order,theta:angle('crystal',r.crystalDeg),phi:angle('receiver',r.receiverDeg)});
   yield* photo('order-'+order,'Raw independent angles and paired carriage readings');
  }
  const d=measured.reduce((sum,p)=>{
   const theta=radians(p.theta),phi=radians(p.phi);
   return sum+p.order*lambda/(index*(Math.sin(phi)*Math.cos(theta)
    -(Math.cos(phi)-1)*Math.sin(theta)));
  },0)/measured.length;
  note('result',`Measured plane spacing ${d.toFixed(2)} mm`,true,5.5);
  yield {action:'answer',d};
 }
 const iterator=actions();
 return compactReference(iterator,view,REFERENCE_FRONT);
}
