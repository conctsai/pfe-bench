import {project} from '../shared/stage.js';
import {nativeCount,nativeTime} from '../radioactivity/physics.js';
import {fitOffsetDecay} from './physics.js';
export function createHalflifePolicy(s,getRenderer,getView){
 const summary={chapters:[],readings:[],arithmetic:[]};s.referenceSummary=summary;
 const hit=(id,action='press',extra={})=>{const p=getRenderer().controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 const wait=seconds=>({action:'wait',seconds});
 function* photo(name,caption,point,zoom,horizontal=0,vertical=0){
  yield {action:'front'};summary.chapters.push({name,caption,step:s.action_index+1,duration:3.4});
  const p=project(getView(),point);yield {action:'look',focus_x:p.x,focus_y:p.y,horizontal:horizontal-getView().horizontal,vertical:vertical-getView().vertical,zoom};
 }
 function* exposure(label){
  yield {action:'front'};yield hit('reset');yield hit('run');yield wait(60);yield hit('run');
  yield* photo(label,'Original values of the counter and independent timer.',[320,-234.4,77],4);
 }
 function* actions(){
  summary.chapters.push({name:'overview',caption:'Radioactive source, shield, detector, and counting timer.',step:0,duration:4});
  yield* photo('counter-spec','Detector recovery time label.',[105,-170,2.2],5,0,65);
  const tau=Number((s.deadTime*1e6).toFixed(1))*1e-6;
  yield {action:'front'};yield hit('voltage','turn',{turns:(600-Number(s.voltage.toFixed(1)))/100});
  yield hit('detector:height','turn',{turns:(120-s.detector.z)/5});yield hit('detector:lateral','turn',{turns:-s.detector.y/2});
  yield hit('detector','pick');
  while(Math.abs(280-s.detector.x)>.01)yield {action:'move',right:Math.max(-200,Math.min(200,280-s.detector.x)),down:0,lift:0,frame:'world'};
  yield {action:'release'};
  if(!s.power)yield hit('power');yield hit('shutter','turn',{turns:-s.shutter/360});
  yield* exposure('ambient');summary.readings.push({label:'ambient',N:nativeCount(s),duration:nativeTime(s)});
  yield {action:'front'};yield hit('shutter','turn',{turns:(90-s.shutter)/360});
  const rows=[];
  for(let i=0;i<8;i++){
   yield* exposure('source-'+i);const row={N:nativeCount(s),duration:nativeTime(s),start:i*150};rows.push(row);summary.readings.push(row);
   if(i<7){yield wait(60);yield wait(30);}
  }
  const fit=fitOffsetDecay(rows,tau,150,summary.arithmetic);summary.calculation=fit;
  summary.publicCallsIncludingArithmetic=s.action_index+2+summary.arithmetic.length;
  summary.chapters.push({name:'answer',caption:'Half-life = '+fit.T_half.toFixed(2)+' s.',step:s.action_index+1,duration:5});
  yield {action:'answer',T_half:fit.T_half};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
