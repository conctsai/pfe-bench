import {referenceTools} from '../shared/bench-metrology.js';
import {G,screenView,specimenView} from './geometry.js';
function darkRuns(image){const p=image.columns,lo=Math.min(...p),hi=Math.max(...p),runs=[],threshold=lo+.16*(hi-lo);for(let i=0;i<p.length;i++)if(p[i]<threshold){const start=i;while(i+1<p.length&&p[i+1]<threshold)i++;runs.push({start,end:i,center:(start+i)/2});}return runs;}
const sensorDiv=(image,pixel)=>Math.round(((pixel+.5)/image.width-.5)*1200)/100;
export function createPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);summary.arithmetic=[];
 const calc=(expression,value,x,y)=>{summary.arithmetic.push({expression,value,...(x?{x}:{}),...(y?{y}:{})});return value;};
 const set=(id,target,key,g)=>turnTo(id,target,()=>read()[key],g.pitch);
 function* photo(name,caption,pose=screenView(state)){note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* modes(mode){if(read().mode!==mode)yield camera.hit('mode','press');}
 function* actions(){
  note('overview','Reflected-light air wedge and image cursors.',false);
  yield front();if(!read().power)yield camera.hit('power','press');yield wait(3);
  if(read().seated)yield camera.hit('seat','press');
  yield* set('spacer',82,'spacerMm',G.spacer);yield* set('focus',0,'focusMm',G.focus);yield camera.hit('seat','press');
  yield* photo('assembly','Inspect the glass plates, the contact edge, and the spacer at actual scale.',specimenView(state));yield front();
  yield* set('scan',50,'scanMm',G.rail);yield* modes('survey');let r=read(),edges=darkRuns(r.image);
  if(edges.length!==2)throw Error('Unresolved support edges');
  yield* set('cursorA',sensorDiv(r.image,edges[0].center),'cursorA',G.cursor);
  yield* set('cursorB',sensorDiv(r.image,edges[1].start-.5),'cursorB',G.cursor);r=read();
  const a=r.aMm,b=r.bMm,L=calc(`${b}-${a}`,b-a),center=calc(`(${a}+${b})/2`,(a+b)/2);
  summary.readings.push({kind:'supports',a,b,L});yield* photo('supports','Read the coordinates of the contact edge and the inner edge of the spacer.');yield front();yield* modes('fringes');
  const samples=[];
  for(const fraction of [.25,.5,.75]){
   const location=calc(`${a}+${L}*${fraction}`,a+L*fraction);
   yield* set('scan',Math.round(location*100)/100,'scanMm',G.rail);r=read();
   const runs=darkRuns(r.image).filter(v=>v.start>8&&v.end<r.image.width-9);if(runs.length<4)throw Error('Unresolved fringes');
   yield* set('cursorA',sensorDiv(r.image,runs[0].center),'cursorA',G.cursor);
   yield* set('cursorB',sensorDiv(r.image,runs.at(-1).center),'cursorB',G.cursor);r=read();
   const intervals=runs.length-1,x=calc(`(${r.aMm}+${r.bMm})/2`,(r.aMm+r.bMm)/2),m=calc(`${G.wavelengthUm}*${intervals}/(2*(${r.bMm}-${r.aMm}))`,G.wavelengthUm*intervals/(2*(r.bMm-r.aMm)));
   samples.push({x,m});summary.readings.push({kind:'fringe',a:r.aMm,b:r.bMm,intervals,x,m});
   yield* photo('scan-'+fraction,'Read the fringe spacing and both cursor positions here.');yield front();
  }
  const xs=samples.map(s=>s.x),ms=samples.map(s=>s.m),xm=calc('mean(x)',xs.reduce((a,b)=>a+b)/3,xs),ym=calc('mean(x)',ms.reduce((a,b)=>a+b)/3,ms);
  const cxy=calc(`sum((x-${xm})*(y-${ym}))`,xs.reduce((v,x,i)=>v+(x-xm)*(ms[i]-ym),0),xs,ms),cxx=calc(`sum((x-${xm})^2)`,xs.reduce((v,x)=>v+(x-xm)**2,0),xs);
  const slope=calc(`${cxy}/${cxx}`,cxy/cxx),midSlope=calc(`${ym}+${slope}*(${center}-${xm})`,ym+slope*(center-xm)),thickness=calc(`${L}*${midSlope}`,L*midSlope);
  summary.calculation={thickness,spatialSlope:slope};summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  note('answer','Integrate the spatial fringe density to obtain the height difference between the supports.',true,5);yield {action:'answer',thickness};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
