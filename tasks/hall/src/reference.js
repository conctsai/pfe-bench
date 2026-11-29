// Author-only public-action replay: four polarities at three excitations.
// Only actual native current and voltage readings enter the zero-power limit.
import {project} from '../shared/stage.js';
import {Q,meterReading,currentReading,sampleCurrentReading} from './physics.js';
export function createHallPolicy(s,renderer,getView){let queue=null,done=false;const readings={R:[],X:[]};
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 const inspect=(point,zoom,vertical=0)=>({kind:'inspect',point,zoom,vertical});
 function measure(id,current){const q=[{action:'front'},{kind:'select',id},{kind:'pick',id:'carriage'},{kind:'move',to:id==='R'?20:-20},{action:'release'},inspect([0,-93.2,73],4,0),{action:'front'},{kind:'set',id:'sample',value:current}];
  for(const [I,B]of [[false,false],[true,false],[true,true],[false,true]])q.push({kind:'reverse',id:'sampleReverse',value:I},{kind:'reverse',id:'coilReverse',value:B},{action:'wait',seconds:2},{action:'wait',seconds:2},inspect([260,-197.8,100],3.2),{kind:'record',id,group:current,sign:(I?-1:1)*(B?-1:1)},{action:'front'});return q;
 }
 const intercept=rows=>rows.reduce((sum,row,i)=>sum+row.y*rows.reduce((p,other,j)=>i===j?p:p*(-other.x)/(row.x-other.x),1),0);
 const reduce=id=>intercept([2,4,6].map(group=>{const r=readings[id].filter(v=>v.group===group);if(r.length!==4)throw Error('Incomplete polarity set');return {x:r[0].I**2,y:r.reduce((a,v)=>a+v.sign*v.V/(v.I*.001),0)/4};}));
 return {next(){for(;;){if(done)return null;if(queue===null){queue=[{action:'front'},inspect([-180,-155,.9],3,75),{action:'front'}];if(!s.power)queue.push({kind:'press',id:'power'});queue.push({action:'wait',seconds:2},{kind:'set',id:'coil',value:1.5},{kind:'turn',id:'range',turns:.25},{kind:'turn',id:'lateral',turns:-s.y/4},{kind:'turn',id:'height',turns:(160-s.z)/4},{kind:'turn',id:'angle',turns:-s.angle/30});for(const id of ['R','X'])for(const current of [2,4,6])queue.push(...measure(id,current));}
  if(!queue.length){done=true;const K_R=reduce('R'),K_X=reduce('X'),B=K_R*.001/s.referenceK,n=B/(Q*s.thickness*.001*(K_X*.001));s.evidence={source:'native signed voltage and current',rows:readings,zeroPowerSlopes:{R:K_R,X:K_X}};return {action:'answer',B:Number(B.toPrecision(7)),n:Number(n.toPrecision(7))};}
  const q=queue[0];if(q.kind==='move'){const d=q.to-s.x;if(Math.abs(d)<.001){queue.shift();continue;}return {action:'move',right:d,down:0,lift:0,frame:'world'};}
  queue.shift();if(q.action)return q;if(q.kind==='select'){if(s.selected!==q.id)return click('press','select');continue;}if(q.kind==='reverse'){if(s[q.id]!==q.value)return click('press',q.id);continue;}if(q.kind==='set')return click('turn',q.id,{turns:(q.value-(q.id==='coil'?currentReading(s):sampleCurrentReading(s)))/(q.id==='coil'?.5:2)});if(q.kind==='turn')return click('turn',q.id,{turns:q.turns});if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);
  if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}
  if(q.kind==='record'){const V=meterReading(s);if(V===null)throw Error('Hall meter out of range');readings[q.id].push({V,I:sampleCurrentReading(s),Im:currentReading(s),sign:q.sign,group:q.group});}
 }}};
}
