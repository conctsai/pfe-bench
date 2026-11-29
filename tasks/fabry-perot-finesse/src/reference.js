import {referenceTools} from '../shared/bench-metrology.js';
import {G,screenView,opticsView,controlsView} from './geometry.js';

export function createPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const snap=x=>Math.round(x/G.cursor.quantum)*G.cursor.quantum;
 const value=id=>id==='cursor'?read().cursor.xNm:read()[id==='scan'?'scanNm':id];
 const ranges={scan:G.scan,tiltX:G.tilt,tiltY:G.tilt,pupil:G.pupil,cursor:G.cursor};
 const set=(id,x)=>turnTo(id,Math.round(x/ranges[id].quantum)*ranges[id].quantum,()=>value(id),ranges[id].pitch);
 function* photo(name,caption,pose=screenView(state)){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* sweep(){yield camera.hit('sweep','press');yield wait(5.1);}
 // Only screen pixel rows are available here, not the hidden analogue trace.
 const plotted=r=>r.record.rows.map(row=>G.scope.maxV*(1-row/G.scope.plotH));
 const height=()=>G.scope.plotH-Math.min(...read().record.rows);
 function peaks(r,dark){
  const y=plotted(r),threshold=dark+.65*(Math.max(...y)-dark),list=[];
  for(let i=1;i<y.length-1;i++)if(y[i]>threshold&&y[i-1]<=threshold){
   const start=i;while(i<y.length&&y[i]>threshold)i++;
   if(i===y.length)break;
   const top=Math.max(...y.slice(start,i)),xs=[];
   for(let j=start;j<i;j++)if(y[j]===top)xs.push(j);
   const x=xs.reduce((a,b)=>a+b,0)/xs.length;
   if(x>35&&x<865)list.push(x);
  }
  if(list.length<2)throw Error('Two full transmission peaks must be visible');
  return list;
 }
 function* cursorAt(x){yield* set('cursor',snap(x));return {...read().cursor};}
 function* peakNear(x){
  const p=snap(x),a=yield* cursorAt(p-1),b=yield* cursorAt(p),c=yield* cursorAt(p+1);
  const den=a.volts-2*b.volts+c.volts;
  const offset=den<0?Math.max(-1,Math.min(1,.5*(a.volts-c.volts)/den)):0;
  return yield* cursorAt(p+offset);
 }
 function crossGuess(y,p,half,dir){
  let a=Math.round(p);while(a+dir>0&&a+dir<y.length-1&&y[a+dir]>half)a+=dir;
  const b=a+dir;
  return a+(b-a)*(half-y[a])/(y[b]-y[a]);
 }
 function* crossing(x,half){
  let a=yield* cursorAt(x-1),b=yield* cursorAt(x+1);
  for(let i=0;(a.volts-half)*(b.volts-half)>0&&i<5;i++){
   a=yield* cursorAt(a.xNm-1);b=yield* cursorAt(b.xNm+1);
  }
  if((a.volts-half)*(b.volts-half)>0)throw Error('Half-height crossing is not bracketed');
  while(b.xNm-a.xNm>G.cursor.quantum+.01){
   const c=yield* cursorAt((a.xNm+b.xNm)/2);
   if((a.volts-half)*(c.volts-half)<=0)b=c;else a=c;
  }
  const xNm=a.xNm+(b.xNm-a.xNm)*(half-a.volts)/(b.volts-a.volts);
  yield* cursorAt(xNm);
  return {xNm,bracket:[a,b]};
 }
 function* actions(){
  note('overview','Using real scanning mirror displacement to measure the transmission peak spacing and full width at half maximum; the answer is not derived from the mirror reflectivity.',false);
  yield* photo('cavity','The two reflecting surfaces are separated by 16 mm; the piezoelectric flexible guide only changes the axial distance, while two independent inclination regulators control the parallelism.',opticsView(state));
  yield front();
  if(read().shutterOpen)yield camera.hit('shutter','press');
  yield wait(.1);
  const dark=read().liveV;summary.readings.push({kind:'dark',volts:dark});
  yield* photo('dark','Closing the shutter to measure dark current baseline:'+dark.toFixed(3)+' V. Measure half-height relative to the dark baseline.');
  yield front();yield camera.hit('shutter','press');
  yield* set('pupil',G.pupil.standard);yield* set('tiltX',0);yield* set('tiltY',0);
  yield* sweep();
  yield* photo('unaligned','First, record a transmission curve over the range of 0–900 nm. In a finite aperture, non-parallel mirrors can cause the peaks to become shorter and wider.');
  yield front();
  // Coordinate ascent on observed screen peak height. Each trial is a real sweep.
  let bestHeight=height();
  for(const step of [10,4,1,.3])for(const id of ['tiltX','tiltY']){
   const center=value(id);let best=center;
   for(const offset of [-step,step]){
    const candidate=Math.max(G.tilt.min,Math.min(G.tilt.max,center+offset));
    yield* set(id,candidate);yield* sweep();
    const h=height();if(h>bestHeight){bestHeight=h;best=candidate;}
   }
   if(Math.abs(value(id)-best)>.001){yield* set(id,best);yield* sweep();}
  }
  const aligned=read();
  summary.readings.push({kind:'alignment',tiltX:aligned.tiltX,tiltY:aligned.tiltY,pupil:aligned.pupil});
  yield* photo('alignment','Adjust each axis separately and compare the peak heights. X = '+aligned.tiltX.toFixed(1)+' µrad, Y = '+aligned.tiltY.toFixed(1)+' µrad. The aperture radius is fixed at 1.50 mm.',controlsView(state));
  yield* photo('trace','Retained original scan after alignment. The horizontal axis represents the mirror displacement in nanometers, and the vertical axis represents the photoelectric receiver voltage in volts. The sampling interval is 1 nanometer.');
  const estimates=peaks(read(),dark);
  yield front();const p1=yield* peakNear(estimates[0]);
  summary.readings.push({kind:'peak1',...p1});
  yield* photo('peak1','Read the first peak with the cursor. x₁ = '+p1.xNm.toFixed(1)+' nm, U₁ = '+p1.volts.toFixed(3)+' V.');
  yield front();const p2=yield* peakNear(estimates[1]);
  const spacing=p2.xNm-p1.xNm;
  summary.readings.push({kind:'peak2',...p2});
  yield* photo('peak2','The adjacent peak is at x₂ = '+p2.xNm.toFixed(1)+' nm. Measured spacing Δx = '+spacing.toFixed(1)+' nm.');
  const half=dark+(p1.volts-dark)/2,y=plotted(read());
  yield front();const left=yield* crossing(crossGuess(y,p1.xNm,half,-1),half);
  summary.readings.push({kind:'halfLeft',halfV:half,...left});
  yield* photo('half-left','Half-height level = '+half.toFixed(3)+' V. Interpolate between the two adjacent cursor readings for the left crossing, x_left ≈ '+left.xNm.toFixed(2)+' nm.');
  yield front();const right=yield* crossing(crossGuess(y,p1.xNm,half,1),half);
  const width=right.xNm-left.xNm,finesse=Number((spacing/width).toFixed(2));
  summary.readings.push({kind:'halfRight',halfV:half,...right},{kind:'ratio',spacingNm:spacing,widthNm:width,finesse});
  yield* photo('half-right','Right half-height crossing x_right ≈ '+right.xNm.toFixed(2)+' nm. Full width at half maximum δx ≈ '+width.toFixed(2)+' nm.');
  note('result','Finesse F = Δx/δx = '+spacing.toFixed(1)+' / '+width.toFixed(2)+' ≈ '+finesse.toFixed(2)+' (dimensionless). Keep the aperture and tilt fixed for this scan.',true,6);
  yield {action:'answer',finesse};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
