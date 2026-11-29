// Author arithmetic on quantized display readings, never a learner instrument function.
import {recoverAcceleration,recoverCurrent} from './physics.js';
import {project} from '../shared/stage.js';
import {KNOBS} from './geometry.js';
import {RANGES,VOLTAGE_CHANNELS,CURRENT_CHANNELS} from './world.js';

export function interpolateDark(rows,voltage,temperature){
 const nearby=[...rows].sort((a,b)=>Math.abs(a.Vc-voltage)-Math.abs(b.Vc-voltage)).slice(0,3);
 if(nearby.length!==3)throw Error('Missing dark observations');
 if(nearby.some(r=>Math.abs(r.glassC-temperature)>.5))throw Error('Dark observations at a different temperature');
 return nearby.reduce((sum,r,i)=>sum+r.rawI*nearby.reduce((weight,t,j)=>i===j?weight:weight*(voltage-t.Vc)/(r.Vc-t.Vc),1),0);
}

export function halfEdge(rows){
 const sorted=[...rows].sort((a,b)=>a.X-b.X),left=sorted[0],right=sorted.at(-1);
 const threshold=(left.I+right.I)/2;
 const index=sorted.findIndex((r,i)=>i>0&&sorted[i-1].I>=threshold&&r.I<threshold);
 if(index<1)throw Error('Missing observed half-height bracket');
 const a=sorted[index-1],b=sorted[index];
 return a.X+(b.X-a.X)*(a.I-threshold)/(a.I-b.I);
}

export function spectrumEdges(rows){
 const drops=rows.slice(1).map((r,i)=>({center:(r.X+rows[i].X)/2,drop:rows[i].I-r.I}));
 const largest=[...drops].sort((a,b)=>b.drop-a.drop)[0];
 if(!largest||largest.drop<=0)throw Error('Missing observed loss-free cutoff');
 const preceding=drops.filter((r,i)=>i>0&&i<drops.length-1&&r.center<largest.center-3
  &&r.drop>drops[i-1].drop&&r.drop>drops[i+1].drop
  &&r.drop-(drops[i-1].drop+drops[i+1].drop)/2>largest.drop*.05).at(-1);
 if(!preceding)throw Error('Missing observed first-loss cutoff');
 return {blank:largest.center,loss:preceding.center};
}

export function createFranckhertzPolicy(s,renderer,getView,read){
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 const raw=()=>read();
 let standards=[],currentStandards=[],cathode=0,biasCommand=0,darkRows=[];
 const measured=()=>{
  const r=raw();if(r.current===null)throw Error('Current overload');
  const grid=recoverAcceleration(r.voltage,standards),U=grid-cathode,Vc=grid-r.retarding;
  const rawI=recoverCurrent(r.current,currentStandards);
  return {...r,U,Vc,rawI,I:rawI-(darkRows.length?interpolateDark(darkRows,Vc,r.glassC):0),X:r.retarding-U};
 };
 function inspect(p,zoom){const x=project(getView(),p);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom,focus_x:x.x,focus_y:x.y};}
 function* select(index){
  const old=VOLTAGE_CHANNELS.indexOf(raw().channel);
  if(old!==index)yield {...click('turn','selector'),turns:(index-old)/8};
 }
 function* input(index){
  const old=CURRENT_CHANNELS.indexOf(raw().currentChannel);
  if(old!==index)yield {...click('turn','input'),turns:(index-old)/4};
 }
 function* set(id,value){
  const k=KNOBS[id],present=id==='range'?RANGES.indexOf(raw().range):raw()[id];
  if(Math.abs(value-present)>1e-8)yield {...click('turn',id),turns:(value-present)/k.rate};
 }
 function* retard(value){
  let previous=null,slope=1;
  for(let i=0;i<7;i++){
   const visible=raw().retarding;
   if(Math.abs(visible-value)<.055){if(i===0)yield {action:'wait',seconds:2};return;}
   if(previous&&Math.abs(previous.delta)>.01)slope=Math.max(.25,Math.min(1.4,(visible-previous.visible)/previous.delta));
   const next=Math.max(0,Math.min(40,biasCommand+(value-visible)/slope)),delta=next-biasCommand;
   if(Math.abs(delta)<.001)break;
   previous={visible,delta};biasCommand=next;
   yield {...click('turn','retarding'),turns:delta/5};
   yield {action:'wait',seconds:2};
  }
  if(Math.abs(raw().retarding-value)>.12)throw Error('Retarding burden cannot balance at '+value+' V; observed '+raw().retarding);
 }
 function* evacuate(){
  for(let i=0;i<18;i++){
   yield {action:'wait',seconds:2};
   if(raw().pressurePa===0)return;
  }
  throw Error('Blank pressure has not reached gauge zero');
 }
 function* refine(center){
  const rows=[];
  for(let k=-3;k<=3;k++){
   const target=measured().U+center+k*.4;
   yield*retard(target);rows.push(measured());
  }
  return halfEdge(rows);
 }
 function* run(){
  yield {action:'front'};
  if(!raw().power)yield click('press','power');
  yield {action:'wait',seconds:.4};
  yield*set('heater',6.3);
  yield {...click('turn','retarding'),turns:-20};
  yield*set('range',2);
  yield {...click('turn','ripple'),turns:-20};
  yield {...click('turn','shutter'),turns:-20};
  yield {...click('turn','inlet'),turns:-20};
  if(!raw().pump)yield click('press','pump');
  yield {...click('turn','acceleration'),turns:-20};
  for(let i=0;i<32;i++)yield {action:'wait',seconds:2};
  for(const [index,referenceV]of [[2,0],[3,20],[4,60]]){
   yield*select(index);yield inspect([-125,-92,100],3.4);
   standards.push({referenceV,indicatedV:raw().voltage});yield {action:'front'};
  }
  yield*select(5);yield inspect([-125,-92,100],3.4);
  cathode=recoverAcceleration(raw().voltage,standards);
  yield {action:'front'};yield*select(0);yield*set('range',1);
  for(const [index,reference_nA]of [[1,0],[2,2],[3,8]]){
   yield*input(index);yield {action:'wait',seconds:2};yield {action:'wait',seconds:2};
   yield inspect([218,-92,212],3);
   currentStandards.push({reference_nA,indicatednA:raw().current});yield {action:'front'};
  }
  yield*input(0);yield*set('range',2);
  yield {...click('turn','acceleration'),turns:4.5};
  yield {action:'wait',seconds:2};yield {action:'wait',seconds:2};
  for(const Ur of [2,7,12,17,22,27,32,37]){
   yield*retard(Ur);const r=raw();
   darkRows.push({Vc:recoverAcceleration(r.voltage,standards)-r.retarding,rawI:recoverCurrent(r.current,currentStandards),glassC:r.glassC});
  }
  let inlet=0,lo=0,hi=1;
  for(let k=0;k<9;k++){
   const next=(lo+hi)/2;
   yield {...click('turn','inlet'),turns:(next-inlet)/.25};inlet=next;
   yield {action:'wait',seconds:2};
   if(raw().pressurePa<.5)lo=inlet;else hi=inlet;
  }
  yield {...click('turn','shutter'),turns:20};
  const rows=[],end=Math.min(39,Math.ceil(measured().U+3));
  for(let Ur=4;Ur<=end;Ur+=2){
   yield*retard(Ur);rows.push(measured());
  }
  // Only an author's differences of separately observed readings.
  const edges=spectrumEdges(rows);
  const lossEdge=yield*refine(edges.loss);
  yield inspect([218,-92,212],3);yield {action:'front'};
  yield {...click('turn','inlet'),turns:-20};yield*evacuate();
  const blankEdge=yield*refine(edges.blank);
  yield inspect([-125,-92,100],3.4);yield {action:'front'};
  yield inspect([218,-92,212],3);yield {action:'front'};
  yield {action:'answer',E:Number((blankEdge-lossEdge).toFixed(3))};
 }
 const it=run();return {next(){return it.next().value??null;}};
}
