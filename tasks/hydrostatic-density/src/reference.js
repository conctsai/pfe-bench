import {referenceCamera} from '../shared/bench-reference.js';
import {meterView,caliperView,thermometerView} from './render.js';
import {inverseBridge,waterDensity} from './physics.js';

export function fitBridge(calibrationRows) {
 const normal=Array.from({length:6},()=>Array(7).fill(0));
 for(const row of calibrationRows){
  const l=row.load/100,t=(row.cellC-25)/5;
  const x=[1,l,l*l,t,t*l,t*l*l];
  for(let i=0;i<6;i++){
   for(let j=0;j<6;j++)normal[i][j]+=x[i]*x[j];
   normal[i][6]+=x[i]*row.value;
  }
 }
 for(let k=0;k<6;k++){
  const pivot=normal.slice(k).reduce((best,row,i)=>
   Math.abs(row[k])>Math.abs(normal[best][k])?k+i:best,k);
  [normal[k],normal[pivot]]=[normal[pivot],normal[k]];
  const divisor=normal[k][k];
  if(Math.abs(divisor)<1e-10)throw Error('Insufficient independent calibration observations');
  for(let j=k;j<=6;j++)normal[k][j]/=divisor;
  for(let i=0;i<6;i++)if(i!==k){
   const factor=normal[i][k];
   for(let j=k;j<=6;j++)normal[i][j]-=factor*normal[k][j];
  }
 }
 return normal.map(row=>row[6]);
}

export function reduceObservations(calibrationRows, airRows, bathRows, dimensions) {
 const coefficients=fitBridge(calibrationRows);
 const calibrationAt=temp=>{
  const t=(temp-25)/5;
  return {zero:coefficients[0]+t*coefficients[3],
   gain:(coefficients[1]+t*coefficients[4])/100,
   curvature:(coefficients[2]+t*coefficients[5])/10000};
 };
 const load=rows=>rows.reduce((sum,r)=>
  sum+inverseBridge(r.value,calibrationAt(r.cellC)),0)/rows.length;
 const air=load(airRows[0])-load(airRows[1]);
 const differences=bathRows.map(pair=>load(pair[0])-load(pair[1]));
 const temps=bathRows.map(pair=>pair[0].reduce((sum,r)=>sum+r.temperature,0)/pair[0].length);
 const bodyTemps=bathRows.map(pair=>pair[0].reduce((sum,r)=>sum+r.sampleC,0)/pair[0].length);
 const airDensity=1.2;
 const A=Math.PI*(dimensions[2]/2)**2,B=dimensions[0]*dimensions[1];
 const k=temps.slice(0,2).map(t=>(waterDensity(t)*B-airDensity*A)/(B-A));
 const a=k.map(v=>v-airDensity),b=k.map((v,i)=>v*(bodyTemps[i]-20));
 const d=differences.slice(0,2).map(v=>air-v);
 const det=a[0]*b[1]-a[1]*b[0];
 const volume=(d[0]*b[1]-d[1]*b[0])/det;
 const thermalVolume=(a[0]*d[1]-a[1]*d[0])/det;
 const mass=air+airDensity*volume;
 const rho=temps.slice(2).map((t,i)=>{
  const vs=volume+thermalVolume*(bodyTemps[i+2]-20);
  const effective=(mass-differences[i+2])/vs;
  return (effective*(B-A)+airDensity*A)/B;
 });
 const inverseRho20=((temps[3]-20)/rho[0]-(temps[2]-20)/rho[1])/(temps[3]-temps[2]);
 return {rhoSolid:mass/volume,rhoLiquid:1/inverseRho20};
}

export function createPolicy(state,renderer,view,read) {
 const camera=referenceCamera(renderer,view);
 const chapters=[];state.referenceSummary={chapters};
 const note=(name,caption)=>chapters.push({name,caption,step:state.action_index+1,duration:3.4});
 const turn=(id,turns)=>camera.hit(id,'turn',turns);
 const front=()=>({action:'front'});
 function* pause(n=4){for(let i=0;i<n;i++)yield {action:'wait',seconds:2};}
 function* snapshot(name,bath=null) {
  yield* pause();
  const m=meterView();note(name,'Native load and cell / body temperatures');
  yield camera.lookAt(m.target,m.horizontal,m.vertical,m.zoom);
  const rows=[];
  for(let i=0;i<2;i++){
   yield {action:'wait',seconds:2};
   const r=read();rows.push({value:r.value,cellC:r.cellC,sampleC:r.sampleC});
  }
  if(bath!==null){
   const v=thermometerView(bath);note(name+'-temperature','Bath thermometer, degrees Celsius');
   yield front();
   yield camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);
   const temperature=read().bathC[bath];
   rows.forEach(r=>r.temperature=temperature);
  }
  return rows;
 }
 function* high(){yield front();yield turn('hoist',20);}
 function* station(index){yield* high();yield turn('traverse',index?20:-20);}
 function* thermostat(index,temperature){
  yield front();yield turn(index?'liquidHeat':'waterHeat',-20);
  yield turn(index?'liquidHeat':'waterHeat',(temperature-28)/2);
 }
 function* actions() {
  const dimensions=[];
  for(let i=0;i<3;i++){
   const id=['boreX','boreY','wireCaliper'][i];
   if(i===1){
    yield front();yield camera.hit(id,'press');yield* pause(1);
   }
   if(i!==1)yield front();yield turn(id,i<2?20:-20);
   const p=caliperView(state,i);note('caliper-'+i,'Native jaw gap');
   yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
   dimensions.push(read().caliperMM[i]);
   if(i<2){
    yield front();yield camera.hit(id,'press');
    yield* pause(1);
   }
  }
  yield front();note('standard-markings','Marked physical force standards');
  yield camera.lookAt([-366,92.7,280],0,0,4.65);
  yield* thermostat(1,30);yield* pause();
  yield camera.hit('clutch','press');
  const calibrationRows=[];
  for(let temperature=0;temperature<2;temperature++){
   if(temperature){
    yield front();yield turn('standard',-2);
    yield* thermostat(1,50);yield* pause();
   }
   for(let i=0;i<3;i++){
    if(i){yield front();yield turn('standard',1);}
    const rows=yield* snapshot('standard-'+temperature+'-'+i);
    calibrationRows.push(...rows.map(row=>({...row,load:100*i})));
   }
  }
  yield front();yield turn('standard',-2);yield* pause(2);
  yield camera.hit('clutch','press');
  const airRows=[],bathRows=Array.from({length:4},()=>[null,null]);
  for(let attached=0;attached<2;attached++){
   yield* high();
   if(attached){yield camera.hit('sample','press');yield* pause(2);}
   airRows.push(yield* snapshot(attached?'air-empty':'air-loaded'));
   for(let i=0;i<4;i++){
    const bath=i<2?0:1,temperature=i%2?50:30;
    yield* station(bath);yield* thermostat(bath,temperature);
    yield front();yield turn('hoist',-20);
    bathRows[i][attached]=yield* snapshot('bath-'+i+'-'+attached,bath);
   }
  }
  const result=reduceObservations(calibrationRows,airRows,bathRows,dimensions);
  note('result','Densities at the 20 C reference condition');
  yield {action:'answer',...result};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
