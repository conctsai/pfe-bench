import {referenceTools} from '../shared/bench-metrology.js';
import {readSpanMarks,readHMarks,spanReadingView,hReadingView,hContactView,hFeedView} from './elastic-native-readings.js';
import {protocolDimensionsView,protocolApparatusView,protocolScopeView,
 protocolSpectrumView,protocolPlaqueView,protocolGateView} from './protocol-geometry.js';

// Independent inversion of the equation in the human guide; the plate is calibration-only.
// Arguments are recorded, quantized observations, not a world/model handle.
export function elasticInverse({lengthMM,widthMM,thicknessMM,massG},frequencyHz,k,movingMassG=0) {
 const L=lengthMM/1000,b=widthMM/1000,h=thicknessMM/1000,m=massG/1000;
 const w=2*Math.PI*frequencyHz,ratio=(k/(w*w)-movingMassG/1000)/m;
 if(!(ratio>1)) throw Error('Frequency exceeds the support rigid-translation limit');
 const residual=x=>ratio*x*(1+Math.cosh(x)*Math.cos(x))
  -(Math.sinh(x)*Math.cos(x)+Math.cosh(x)*Math.sin(x));
 let lo=.0001,hi=1.875104068711961;
 for(let i=0;i<64;i++) {const mid=(lo+hi)/2;if(residual(mid)>0) lo=mid;else hi=mid;}
 const beta=(lo+hi)/2;
 return m*L**3*w*w/(beta**4*(b*h**3/12))/1e9;
}
// Independent static + first-mode inverse. C is obtained from two native DC
// bridge readings and the DRAW encoder, never from geometry/state extensions.
export function elasticStaticInverse({lengthMM,widthMM,thicknessMM,massG},frequencyHz,compliance,movingMassG=24) {
 const L=lengthMM/1000,I=widthMM/1000*(thicknessMM/1000)**3/12,m=massG/1000,M0=movingMassG/1000;
 const w=2*Math.PI*frequencyHz;
 const kFor=b=>w*w*(M0+m*(Math.sinh(b)*Math.cos(b)+Math.cosh(b)*Math.sin(b))/
  (b*(1+Math.cosh(b)*Math.cos(b))));
 const C=b=>1/kFor(b)+b**4/(3*m*w*w);
 let lo=.0001,hi=1.875104068711961-1e-9;
 if(!(compliance>C(lo)&&compliance<C(hi))) throw Error('Inconsistent static/first-mode readings');
 for(let i=0;i<64;i++) {const b=(lo+hi)/2;if(C(b)<compliance) lo=b;else hi=b;}
 const beta=(lo+hi)/2;
 return {modulus:m*L**3*w*w/(beta**4*I)/1e9,springNM:kFor(beta)};
}
export function createElasticPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 const setCursor=f=>turnTo('cursorCoarse',Math.round(f*20)/20,()=>read().cursorHz,5);
 function* photo(name,caption,pose) {
  yield front();note('elastic-clamp-'+name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* scan(lo,hi,step) {
  let best=null;
  for(let i=0;i<=Math.round((hi-lo)/step);i++) {
   yield* setCursor(lo+i*step);
   const r=read();if(r.cursorMagnitudeMN===null) throw Error('Need an acquired FFT');
   const p={frequencyHz:r.cursorHz,forceMN:r.cursorMagnitudeMN};summary.readings.push(p);
   if(!best||p.forceMN>best.forceMN) best=p;
  }
  return best;
 }
 function* firstLine() {
  // Native cursor walk, not an instrument peak finder. A resolved line must be
  // followed for 2 Hz without a larger reading; this crosses its Hann sidelobes.
  // 0.25 Hz spacing avoids stepping over a narrow first line at half-integer Hz.
  let best=null;
  for(let f=2;f<=60;f+=.25) {
   yield* setCursor(f);const r=read();
   if(r.cursorMagnitudeMN===null) throw Error('Need an acquired FFT');
   const p={frequencyHz:r.cursorHz,forceMN:r.cursorMagnitudeMN};summary.readings.push(p);
   if(!best||p.forceMN>best.forceMN) best=p;
   if(best.forceMN>=.05&&f-best.frequencyHz>=2) return best;
  }
  throw Error('No resolved first line in the native scan');
 }
 function* actions() {
  note('elastic-clamp-overview','The beam’s left end rests on a rotation-guided force sensor. Release the pre-bent beam and measure the force response to this free motion.',false);
  yield* photo('boundary',read().cartridge?
   'The replaceable spring core box does not have a specified stiffness; the nameplate is independently calibrated for the moving mass M0=24.00 g, DC force bridge, and transient acquisition channel. The root-end retention angle is limited, with translational compliance.':
   'The nameplate indicates that the root end angle is limited, the translation compliance is considered, and the free end is loaded at a specific position. The calibration parameters are k=1200 N/m, M0=24.00 g, and the force bridge range is specified. The inversion equation is provided in the operating instructions.',protocolPlaqueView());
  yield front();
  if(!read().power) yield camera.hit('power','press');
  if(!read().measuring) yield camera.hit('measure','press');
  for(const id of ['length','width']) yield camera.hit(id,'turn',-20);
  let d;
  if(read().cartridge) {
   const r=read();d={lengthMM:readSpanMarks(r.lengthScale),widthMM:r.widthMM};
   if(!r.contact.length||!r.contact.width) throw Error('Incomplete L/b contact');
   // View the actual rule from above before focusing past the end carriage.
   yield {action:'look',vertical:30};
   const lv=spanReadingView(d);yield camera.lookAt(lv.target,lv.horizontal,lv.vertical,8);
   note('elastic-clamp-span',`Read the free-span vernier. The main scale reads ${r.lengthScale.mainMM} mm and vernier division ${r.lengthScale.coincidentDivision} coincides, giving ${d.lengthMM.toFixed(1)} mm from the end face of the root support.`);
   yield camera.lookAt(lv.target,lv.horizontal,lv.vertical,lv.zoom);
   summary.readings.push({kind:'native-span',marks:r.lengthScale,lengthMM:d.lengthMM});
   yield front();yield camera.hit('thickness','turn',-20);
   if(!read().contact.thickness) throw Error('No specimen h contact');
   const sampleMarks=read().hScale,sample=readHMarks(sampleMarks);
   function* hPhoto(empty,marks,raw) {
    yield front();const v=hReadingView(d,empty);
    yield camera.lookAt(v.target,v.horizontal,v.vertical,8);
    note('elastic-clamp-h-'+(empty?'zero':'sample'),`${empty?'empty anvil contact':'Contact at specimen height h'}. Sleeve reading ${marks.sleeveHalfMM.toFixed(1)} mm, thimble reading ${marks.thimbleDivision} divisions, and uncorrected reading ${raw.toFixed(2)} mm. Each division is 0.01 mm.`);
    yield {action:'look',zoom:v.zoom/8};
   }
   yield* hPhoto(false,sampleMarks,sample);
   yield* photo('h-contact','The knife-edge anvils contact the top and bottom of the rectangular bar. Its width is b and its vertical thickness is h. The micrometer screw drives the upper anvil.',hContactView(d));
   yield front();yield camera.hit('thickness','turn',20);
   // Separate hand cross-feed and screw actions; no station/zero macro.
   yield* photo('h-feed','Inspect the transverse lead screw below the h head. The handwheel advances 5 mm per revolution. The guide and travel stops are visible.',hFeedView(d));
   yield camera.hit('hTraverse','turn',20);yield front();yield camera.hit('thickness','turn',-20);
   const z=read();if(!z.hAnvilContact) throw Error('Empty anvils have not contacted');
   const zero=readHMarks(z.hScale);yield* hPhoto(true,z.hScale,zero);
   yield* photo('h-empty','The measuring head has been moved laterally away from the specimen; the upper and lower cutting edges are directly connected, and the specimen remains on the original elastic support.',hContactView(d,true));
   d.thicknessMM=Math.round((sample-zero)*100)/100;
   summary.readings.push({kind:'native-h',sampleMarks,zeroMarks:z.hScale,sampleIndicationMM:sample,zeroIndicationMM:zero,thicknessMM:d.thicknessMM});
   yield front();yield camera.hit('thickness','turn',20);
   yield* photo('h-return','Move the handwheel horizontally along the guide rail; at this point, the anvil is open, and it is possible to return to the specimen position.',hFeedView(d));
   yield camera.hit('hTraverse','turn',-20);
   if(read().hStation!=='SPECIMEN') throw Error('h carriage did not return');
   yield* photo('dimensions',`The b encoder shows ${d.widthMM.toFixed(2)} mm at the contact point. The L vernier scale and h mechanical scale are independent physical readings and are not displayed on this panel.`,protocolDimensionsView());
  } else {
   yield camera.hit('thickness','turn',-20);d=read();
   if(!Object.values(d.contact).every(Boolean)) throw Error('Incomplete contact metrology');
   yield* photo('dimensions',`Contact measurement: L=${d.lengthMM.toFixed(1)} mm, b=${d.widthMM.toFixed(2)} mm, h=${d.thicknessMM.toFixed(2)} mm.`,protocolDimensionsView());
  }
  summary.readings.push({lengthMM:d.lengthMM,widthMM:d.widthMM,thicknessMM:d.thicknessMM});
  yield front();yield camera.hit('measure','press');yield wait(3.5);
  const mass=read();if(!mass.massStable) throw Error('Balance is not stable');
  summary.readings.push({massG:mass.massG,springNM:mass.springNM,movingMassG:mass.movingMassG});
  yield* photo('mass',`Release the measuring jaws and weigh the specimen on the tared fixture. Record m = ${mass.massG.toFixed(2)} g before measuring the dynamic force signal.`,protocolDimensionsView());
  yield front();
  let zero=null,compliance=null;
  if(mass.cartridge) {
   yield camera.hit('bridge','press');zero=read();
   summary.readings.push({drawMM:zero.drawMM,dcForceMN:zero.dcForceMN});
   yield* photo('static-zero',`On the DC force bridge, DRAW = ${zero.drawMM.toFixed(3)} mm and F = ${zero.dcForceMN.toFixed(2)} mN. The fixture is tared, so this reading includes the specimen weight.`,protocolScopeView());
   yield front();
  }
  yield* turnTo('draw',.6,()=>read().drawMM,.1);
  if(mass.cartridge) {
   const raised=read();compliance=(raised.drawMM-zero.drawMM)/(zero.dcForceMN-raised.dcForceMN);
   summary.readings.push({drawMM:raised.drawMM,dcForceMN:raised.dcForceMN,staticComplianceMPerN:compliance});
   yield* photo('static-draw',`The hook was raised to ${raised.drawMM.toFixed(3)} mm, and the DC force bridge was ${raised.dcForceMN.toFixed(2)} mN. After eliminating the gravity and zero points using the difference between the two points, the first frequency after release was used.`,protocolScopeView());
   yield front();yield camera.hit('bridge','press');
  }
  yield camera.hit('arm','press');
  yield* photo('prebend','The DRAW screw lifts the free end 0.600 mm while the hook supports it. The ADC is armed to trigger on release.',protocolApparatusView());
  yield front();yield camera.hit('latch','press');yield wait(.15);
  yield* photo('release','The hook detaches downward; the beam and force sensor oscillate freely at the same actual time, with the ADC sampling.',protocolScopeView());
  yield wait(4.05);yield front();yield camera.hit('time','press');
  yield* photo('decay','Complete 4-second force response: 1024 S/s sampling, recording includes decay and superposition of various modes; FFT not calculated for the screen below.',protocolScopeView());
  yield front();yield camera.hit('fft','press');
  const coarse=yield* firstLine();
  const refined=yield* scan(Math.max(2,coarse.frequencyHz-1),coarse.frequencyHz+1,.1);
  const peak=yield* scan(refined.frequencyHz-.1,refined.frequencyHz+.1,.05);
  yield* setCursor(peak.frequencyHz);yield camera.hit('band','press');
  yield* photo('spectrum',`Move the FFT cursor point by point and compare the two sides. The first peak is approximately ${peak.frequencyHz.toFixed(2)} Hz. The recording resolution is 1/T = 0.25 Hz. Zero-padding is used for interpolation only; it does not increase independent information.`,protocolSpectrumView());
  const inferred=compliance===null?null:elasticStaticInverse({...d,massG:mass.massG},peak.frequencyHz,compliance,mass.movingMassG);
  const modulus=inferred?.modulus??elasticInverse({...d,massG:mass.massG},peak.frequencyHz,mass.springNM,mass.movingMassG);
  summary.readings.push({measuredFrequencyHz:peak.frequencyHz,modulusGPa:modulus,
   ...(inferred?{inferredSpringNM:inferred.springNM}:{})});
  yield front();note('elastic-clamp-result',inferred?
   `Use the change in static force per unit displacement and the first modal frequency to estimate the cartridge stiffness, ${inferred.springNM.toFixed(1)} N/m, and dynamic Young’s modulus, ${modulus.toFixed(2)} GPa.`:
   `Substituting the measured dimensions, mass, frequency, and calibrated elastic end stiffness into the characteristic equation, the dynamic Young's modulus of ${modulus.toFixed(2)} GPa is obtained.`,true,6);
  yield {action:'answer',modulus};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
