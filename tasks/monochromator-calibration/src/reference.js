import {compactReference} from './reference-compact.js';
import {FRONT as REFERENCE_FRONT} from './geometry.js';
import {nearest, referenceTools} from '../shared/bench-metrology.js';
import {G, FRONT} from './geometry.js';
import {calibrationView, meterView, drumView, detectorView, slitView, exitSlitView, heightView} from './render.js';

const LEAD=1.50, DATUM=6.00;
function centerOfPeak(rows) {
 let sum=0,moment=0;
 for(const row of rows) {sum+=row.signal;moment+=row.x*row.signal;}
 if(!(sum>0)) throw Error('No observed spectral line');
 return moment/sum;
}
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front}=referenceTools(state,renderer,view);
 let dial,activeSource,refNM,settle,tau,lastResponse=null;
 const read=channel=>{
  const value=readDisplay(channel);
  if(value===null) throw Error('Native channel is not visibly presented: '+channel);
  return value;
 };
 const nativePosition=m=>m.variant==='encoder'?m.scanMM:nearest(DATUM+LEAD*m.turns+m.drumMM,.01);
 function* photo(name,caption,pose) {
  yield front();
  if(pose.zoom>FRONT.zoom*10) {
   yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,FRONT.zoom*10);
   note(name,caption); yield {action:'look',zoom:pose.zoom/view().zoom};
  } else {
   note(name,caption); yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  }
 }
 function* align(name) {
  yield* photo(name+'-beam','Light Spot on the Incident Edge and Common-Mean Millimeter Marking',slitView());
  const field=read('beam');
  summary.readings.push({source:activeSource,beamMM:field.beamMM});
  if(Math.abs(field.beamMM)>.05) {
   yield* photo(name+'-height','Displacement of the light source platform and pitch mark plate',heightView());
   const old=read('height');
   // Lead is engraved here; the correction comes from the observed stripe,
   // not an internal port location, target wavelength or hidden ray trace.
   yield camera.hit('height','turn',-field.beamMM/.50); lastResponse=null;
   yield {action:'wait',seconds:settle};
   summary.readings.push({launchBeforeMM:old.heightMM,launchAfterMM:read('height').heightMM});
   yield* photo(name+'-beam-check','Injected light spot after lifting and millimeter scale markings',slitView());
   const measured=read('beam');
   if(Math.abs(measured.beamMM)>.15) throw Error('Observed input is not on the optical datum');
   summary.readings.push({source:activeSource,beamMM:measured.beamMM});
  }
 }
 function* responseSample() {
  const before=read('detector').signalMV;
  if(before===null) throw Error('The displayed detector is OFF');
  yield {action:'wait',seconds:settle};
  const after=read('detector').signalMV, q=Math.exp(-settle/tau);
  // Both inputs are actual 0.1 mV native readings. The time interval is the
  // public wait request, not a hidden clock. Recover constant optical input.
  lastResponse={meterBeforeMV:before,meterAfterMV:after,intervalS:settle,
   signal:Math.max(0,(after-q*before)/(1-q))};
 }
 function* position(x) {
  const desired=nearest(Math.max(G.scanMin,Math.min(G.scanMax,x)),.01);
  if(Math.abs(desired-dial)>1e-6) {
   yield camera.hit('scan','turn',(desired-dial)/LEAD); dial=desired;
   yield* responseSample();
  }
 }
 function* slit(width) {
  const m=read('slit');
  if(Math.abs(m.slitMM-width)>.0005) {
   yield camera.hit('slit','turn',(width-m.slitMM)/.05);
   yield* responseSample();
  }
 }
 function* reading(x) {
  yield* position(x);
  if(lastResponse===null) yield* responseSample();
  const row={source:activeSource,x:dial,...lastResponse};
  summary.readings.push(row); return row;
 }
 function* findLines(count) {
  yield* position(G.scanMin);
  const centers=[];let group=[];
  for(let i=0;i<=Math.ceil((G.scanMax-G.scanMin)/.36);i++) {
   const row=yield* reading(G.scanMin+i*.36);
   if(row.signal>.3) group.push(row);
   else if(group.length) {
    if(group.some(sample=>sample.signal>1)) centers.push(centerOfPeak(group));
    group=[];if(centers.length===count) return centers;
   }
  }
  throw Error('Reference could not find enough spectral lines');
 }
 function* measure(center,chapter,caption) {
  const mid=nearest(center,.01),rows=[];
  yield* position(mid-.28);
  for(let i=-4;i<=4;i++) rows.push(yield* reading(mid+i*.04));
  const x=centerOfPeak(rows);
  yield* position(x-.15);yield* position(x);
  yield* photo(chapter+'-drum',caption+'. Read the whole-turn count and the graduated drum.',drumView());
  const m=read('scan'),check=nativePosition(m);
  if(Math.abs(check-dial)>.011) throw Error('Observed drum disagrees with counted turns');
  summary.readings.push({source:activeSource,nativePosition:check,
   ...(m.variant==='micrometer'?{turns:m.turns,drumMM:m.drumMM}:{}),centerFromSamples:x});
  dial=check;
  // The following console view includes the same native detector reading.
  yield* photo(chapter+'-console','Scanning mechanism, slit width, and light intensity meter',meterView());
  return x;
 }
 function* actions() {
  note('overview','Light source status, scanning mechanism, light source lifting platform, and photodetector',false);
  const status=read('status'); activeSource=status.source;
  yield* photo('native-scale','Whole turns and fine drum divisions',drumView());
  const initial=read('scan');dial=nativePosition(initial);
  summary.readings.push({initialNativePosition:dial,
   ...(initial.variant==='micrometer'?{turns:initial.turns,drumMM:initial.drumMM}:{})});
  yield front();
  if(!status.power) yield camera.hit('power','press');
  if(activeSource!=='reference') yield camera.hit('source','press');
  activeSource=read('status').source;
  yield* photo('detector-spec','Photoelectric meter\'s mV scale and time constant label',detectorView());
  tau=read('detector').tauS;
  settle=Math.min(2,5*tau); // fixed public schema: each wait is at most 2 s
  yield {action:'wait',seconds:settle}; lastResponse=null;
  yield* align('reference-input');
  yield* photo('calibration','Hg Standard Spectrum Line Card, unit: nm',calibrationView());
  refNM=read('standards').wavelengthsNM.slice(0,2);
  yield* photo('console','Slit width, scanning scale, and detector',meterView());
  yield* slit(.36);
  const [a,b]=yield* findLines(2);
  yield* slit(.080);
  // The input slit was inspected during the physical beam-alignment step.
  // Exit-slit construction is inspected separately; the measured slit readout is on the console.
  yield* photo('scan','Width: 0.080 mm; Scanning mechanism and light intensity meter',meterView());
  const x1=yield* measure(a,'reference-blue','standard blue line');
  const x2=yield* measure(b,'reference-green','standard green line');
  yield front();note('source','Switching Input to Test');
  yield camera.hit('source','press'); activeSource=read('status').source;
  lastResponse=null; yield {action:'wait',seconds:settle};
  yield* align('unknown-input');
  yield* photo('unknown-scan','Input scanning and light intensity readings to be measured',meterView());
  yield* slit(.36);
  const [u]=yield* findLines(1);
  yield* slit(.080);
  const x=yield* measure(u,'unknown-line','target spectral line');
  const lambda=refNM[0]+(refNM[1]-refNM[0])*(x-x1)/(x2-x1);
  note('result','The instrument maintains the position of the spectral line to be measured; submit the wavelength after calibration conversion.',true,5.5);
  yield {action:'answer',lambda};
 }
 const iterator=actions();return compactReference(iterator,view,REFERENCE_FRONT);
}
