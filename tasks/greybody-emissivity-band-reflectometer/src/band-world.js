import {common, keys, number} from '../shared/validate.js';
import {B} from './band-geometry.js';
import {clamp, quantize, relax} from './physics.js';
import {approach, heatStep, filterFractions, shutterFraction,
 sourceBandPower, opticalCoupling, sphereDetectorPower, compressSignal,
 carrierStep, temperatureScales,mixQuadratures,transmittedCoupling,lowerCollectorPower} from './band-physics.js';

export function createBandWorld(config) {
 const seed=common(config,'greybody-emissivity');
 keys(config.instrument,['design'],'instrument');
 if(config.instrument.design!==B.design) throw Error('Invalid instrument.design');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['sourceOn','driveW','band','station','liftMM','shutterOpen'],'initial');
 const bool=(key,fallback)=>{
  const v=initial[key]===undefined?fallback:initial[key];
  if(typeof v!=='boolean') throw Error('Invalid initial.'+key); return v;
 };
 const band=initial.band===undefined?'B1':initial.band;
 const bandIndex=B.bands.findIndex(b=>b.id===band);
 if(bandIndex<0) throw Error('Invalid initial.band');
 const station=initial.station===undefined?'GOLD':initial.station;
 if(!B.stations.some(s=>s.id===station)) throw Error('Invalid initial.station');
 const driveW=initial.driveW===undefined?25:number(initial.driveW,10,50,'initial.driveW');
 const liftMM=initial.liftMM===undefined?0:number(initial.liftMM,0,12,'initial.liftMM');
 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Same seeded total emissivity distribution; the remainder now splits into
 // hemispherical reflection and transmission through a scattering slab.
 // All three bands see the SAME scalar. These parameters never enter state/read().
 const emissivity=.38+.48*random();
 const detectorGain=[6000,7200,8500].map(g=>g*(.9+.2*random()));
 const monitorGain=[900,1000,1100].map(g=>g*(.9+.2*random()));
 const saturationMV=B.bands.map(()=>140+80*random());
 const darkD=B.bands.map(()=>.5+1.3*random()), darkM=B.bands.map(()=>.25+.8*random());
 const ambientC=quantize(20+6*random(),.1), ambientK=ambientC+273.15;
 // Preserve the original specimen's RNG position.
 for(let i=0;i<6;i++)random();
 const darkY=B.bands.map(()=>[.3+.9*random(),-.8+.6*random()]);
 const offsetSlope=B.bands.map(()=>Array.from({length:4},()=>-.04+.08*random()));
 const sampleSpecular=B.bands.map(()=>.25+.5*random());
 const slowGain=detectorGain.map(g=>g*(.65+.2*random()));
 const slowSaturationMV=B.bands.map(()=>85+55*random());
 const sampleTau=(1-emissivity)*(.30+.35*random()),sampleRho=1-emissivity-sampleTau;
 const lowerGain=[240,280,340].map(g=>g*(.85+.3*random()));
 const lowerSlowGain=lowerGain.map(g=>g*(.55+.3*random()));
 const lowerSaturationMV=B.bands.map(()=>75+50*random());
 const open=bool('shutterOpen',false), sourceOn=bool('sourceOn',false);
 const state={phase:'active',action_index:0,clicks:[],result:null,design:B.design,
  elapsedS:0,quietS:0,sourceOn,driveW:quantize(driveW,.1),sourceK:ambientK,ambientC,sampleC:ambientC,
  filterSetDeg:bandIndex*120,filterDeg:bandIndex*120,
  slideSetMM:B.stations.find(s=>s.id===station).x,slideMM:B.stations.find(s=>s.id===station).x,
  liftSetMM:quantize(liftMM,.1),liftMM:quantize(liftMM,.1),
  shutterOpen:open,shutterMM:open?B.shutterTravel:0,
  frequencySetHz:B.chopperHz,frequencyHz:B.chopperHz,chopperPhaseRad:0,phaseDeg:57,
  headC:ambientC,quadratures:[darkD[bandIndex],darkY[bandIndex][0],darkM[bandIndex],darkY[bandIndex][1]],
  capSetMM:B.capInitialMM,capMM:B.capInitialMM,
  zeroTaps:[darkD[bandIndex],darkY[bandIndex][0],darkM[bandIndex],darkY[bandIndex][1]],
  channel:'UP',held:null,interlock:'CLEAR'};
 let carrierD=[0,0],carrierSlow=[0,0],carrierLower=[0,0],carrierLowerSlow=[0,0],
  carrierM=[0,0],noise=Array(8).fill(0),noiseTarget=Array(8).fill(0),nextNoiseS=0;
 let destroyed=false;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const detent=()=>B.stations.some(s=>Math.abs(state.slideMM-s.x)<1e-8);
 const moving=()=>Math.abs(state.filterDeg-state.filterSetDeg)>1e-8
  ||Math.abs(state.slideMM-state.slideSetMM)>1e-8||Math.abs(state.liftMM-state.liftSetMM)>1e-8
  ||Math.abs(state.shutterMM-(state.shutterOpen?22:0))>1e-8||Math.abs(state.capMM-state.capSetMM)>1e-8;
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='drive') state.driveW=quantize(clamp(state.driveW+turns*B.drivePitch,10,50),.1);
  else if(id==='filter') state.filterSetDeg=quantize(clamp(state.filterSetDeg+turns*120,0,240),.1);
  else if(id==='frequency') state.frequencySetHz=quantize(clamp(state.frequencySetHz+turns*B.chopperPitchHz,B.chopperMinHz,B.chopperMaxHz),.1);
  else if(id==='phase') state.phaseDeg=quantize(clamp(state.phaseDeg+turns*B.phasePitchDeg,-180,180),.1);
  else if(id==='cap') state.capSetMM=quantize(clamp(state.capSetMM+turns*B.capPitchMM,0,B.capTravelMM),.1);
  else if(id==='lift') {
   let target=quantize(clamp(state.liftSetMM+turns*B.liftPitch,0,12),.1);
   if((!detent()||state.slideSetMM!==state.slideMM)&&target>B.slideReleaseLift) {
    target=B.slideReleaseLift; state.interlock='Z LOCK';
   } else state.interlock='CLEAR';
   state.liftSetMM=target;
  } else return false;
  state.quietS=0; return true;
 }
 function press(id) {
  active();
  if(id==='power') state.sourceOn=!state.sourceOn;
  else if(id==='channel')state.channel=state.channel==='UP'?'DOWN':'UP';
  else if(id==='shutter') state.shutterOpen=!state.shutterOpen;
  else if(id==='capture') {
   const fractions=filterFractions(state.filterDeg),idx=fractions.findIndex(x=>x>1-1e-8);
   const voltages=[...state.quadratures,...state.zeroTaps].map(x=>quantize(x,B.resolutionMV));
   state.held={voltages,headC:quantize(state.headC,.1),phaseDeg:state.phaseDeg,
    frequencyHz:quantize(state.frequencyHz,.1),capMM:quantize(state.capMM,.1),band:idx<0?'BETWEEN':B.bands[idx].id,
    station:detent()?B.stations.find(s=>Math.abs(state.slideMM-s.x)<1e-8).id:'TRANSIT',channel:state.channel,
    overload:voltages.some(x=>Math.abs(x)>B.fullScaleMV)};
   return true;
  }
  else if(id==='slide') {
   // A locating key on the raised platen cannot pass the fixed port collar.
   // Electrical limit switches prevent driving into it. No grading condition.
   if(state.liftMM>B.slideReleaseLift+1e-8||state.liftSetMM>B.slideReleaseLift) {
    state.interlock='X LOCK'; return true;
   }
   state.slideSetMM=(state.slideSetMM+B.stationPitch)%(B.slideTravel+B.stationPitch); state.interlock='CLEAR';
  } else return false;
  state.quietS=0; return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  const power=state.sourceOn?state.driveW:0, endTime=state.elapsedS+seconds;
  while(state.elapsedS<endTime-1e-9) {
   if(state.elapsedS>=nextNoiseS-1e-9) {
    // Independent bounded, band-limited input noise; reading or rendering never
    // draws randomness. Fixed physical ticks preserve replay and time partitioning.
    noiseTarget=noiseTarget.map(()=>B.noisePeakMV*(random()+random()+random()+random()-2)/2);
    nextNoiseS+=B.noisePeriodS;
   }
   const dt=Math.min(.05,endTime-state.elapsedS,nextNoiseS-state.elapsedS);
   const Tmid=heatStep(state.sourceK,ambientK,power,dt/2);
   const filter=approach(state.filterDeg,state.filterSetDeg,B.filterSpeedDegS,dt/2);
   const slide=approach(state.slideMM,state.slideSetMM,B.slideSpeedMMS,dt/2);
   const lift=approach(state.liftMM,state.liftSetMM,B.liftSpeedMMS,dt/2);
   const shutter=approach(state.shutterMM,state.shutterOpen?22:0,B.shutterSpeedMMS,dt/2);
   const cap=approach(state.capMM,state.capSetMM,B.capSpeedMMS,dt/2);
   const fractions=filterFractions(filter), amp=clamp(Math.round(filter/120),0,2);
   const headEquilibrium=ambientC+(B.headIdleW+B.headSourceCoupling*power)/B.headConductanceWK;
   const headMid=relax(state.headC,headEquilibrium,dt/2,B.headCapacityJK/B.headConductanceWK);
   const scales=temperatureScales(headMid);
   let d=0,slow=0,lower=0,lowerSlow=0,m=0,absorbedW=0;
   for(let i=0;i<3;i++) if(fractions[i]>0) {
    const b=B.bands[i], incident=sourceBandPower(Tmid,ambientK,b)*fractions[i]*shutterFraction(shutter);
    const main=incident*(1-B.pickoffFraction), coupling=opticalCoupling(slide,lift,sampleRho,b,cap,sampleSpecular[i]);
    const detected=sphereDetectorPower(main,coupling.first,coupling.portRho,b,cap);
    const transmission=transmittedCoupling(slide,lift,sampleTau);
    const transmitted=lowerCollectorPower(main,detected,transmission);
    d+=2/Math.PI*compressSignal(1000*detectorGain[i]*scales.detector
     *detected,saturationMV[i]*scales.saturation);
    slow+=2/Math.PI*compressSignal(1000*slowGain[i]*scales.detector*detected,slowSaturationMV[i]*scales.saturation);
    lower+=2/Math.PI*compressSignal(1000*lowerGain[i]*scales.detector*transmitted,
     lowerSaturationMV[i]*scales.saturation);
    lowerSlow+=2/Math.PI*compressSignal(1000*lowerSlowGain[i]*scales.detector*transmitted,
     lowerSaturationMV[i]*.7*scales.saturation);
    m+=2/Math.PI*1000*monitorGain[i]*scales.monitor*incident*B.pickoffFraction;
    absorbedW+=main*coupling.sampleFraction*emissivity*.5; // 50% open chopper duty
   }
   const frequency=relax(state.frequencyHz,state.frequencySetHz,dt/2,B.motorTauS);
   carrierD=carrierStep(carrierD,d,frequency,B.bands[amp].poleFastS,dt);
   carrierSlow=carrierStep(carrierSlow,slow,frequency,B.bands[amp].poleSlowS,dt);
   carrierLower=carrierStep(carrierLower,lower,frequency,B.collectorFastS,dt);
   carrierLowerSlow=carrierStep(carrierLowerSlow,lowerSlow,frequency,B.collectorSlowS,dt);
   carrierM=carrierStep(carrierM,m,frequency,B.bands[amp].poleMonitorS,dt);
   const phase=state.phaseDeg*Math.PI/180,c=Math.cos(phase),s=Math.sin(phase);
   const totalD=state.channel==='UP'?carrierD.map((v,i)=>v+carrierSlow[i])
    :carrierLower.map((v,i)=>v+carrierLowerSlow[i]);
   const rotate=v=>[v[0]*c+v[1]*s,v[1]*c-v[0]*s];
   const signal=mixQuadratures(rotate(totalD),rotate(carrierM),frequency);
   const bases=[darkD[amp],darkY[amp][0],darkM[amp],darkY[amp][1]];
   noise=noise.map((x,i)=>relax(x,noiseTarget[i],dt,B.noiseTauS));
   for(let j=0;j<4;j++) {
    const zero=bases[j]+offsetSlope[amp][j]*(headMid-B.referenceC);
    const tau=j<2?B.detectorTauS:B.monitorTauS;
    state.quadratures[j]=relax(state.quadratures[j],signal[j]+zero+noise[j],dt,tau);
    state.zeroTaps[j]=relax(state.zeroTaps[j],zero+noise[j+4],dt,tau);
   }
   state.sampleC=relax(state.sampleC,ambientC+absorbedW/.18,dt,8/.18);
   state.sourceK=heatStep(state.sourceK,ambientK,power,dt);
   state.filterDeg=approach(state.filterDeg,state.filterSetDeg,B.filterSpeedDegS,dt);
   state.slideMM=approach(state.slideMM,state.slideSetMM,B.slideSpeedMMS,dt);
   state.liftMM=approach(state.liftMM,state.liftSetMM,B.liftSpeedMMS,dt);
   state.shutterMM=approach(state.shutterMM,state.shutterOpen?22:0,B.shutterSpeedMMS,dt);
   state.capMM=approach(state.capMM,state.capSetMM,B.capSpeedMMS,dt);
   state.headC=relax(state.headC,headEquilibrium,dt,B.headCapacityJK/B.headConductanceWK);
   state.frequencyHz=relax(state.frequencyHz,state.frequencySetHz,dt,B.motorTauS);
   state.chopperPhaseRad=(state.chopperPhaseRad+2*Math.PI*frequency*dt/B.chopperSectors)%(2*Math.PI);
   state.elapsedS+=dt;
   state.quietS=moving()?0:state.quietS+dt;
  }
  state.elapsedS=endTime;
 }
 function read() {
  alive();
  const fractions=filterFractions(state.filterDeg), idx=fractions.findIndex(x=>x>1-1e-8);
  const held=state.held,overload=held?.overload??false,v=held&&!overload?held.voltages:Array(8).fill(null);
  return {sourceOn:state.sourceOn,driveW:state.driveW,sourceK:quantize(state.sourceK,.1),
   ambientC,sampleC:quantize(state.sampleC,.1),band:idx<0?'BETWEEN':B.bands[idx].id,
   filterSetDeg:state.filterSetDeg,filterDeg:quantize(state.filterDeg,.1),
   station:!detent()?'TRANSIT':B.stations.find(s=>Math.abs(state.slideMM-s.x)<1e-8).id,
   slideMM:quantize(state.slideMM,.1),slideSetMM:state.slideSetMM,
   liftMM:quantize(state.liftMM,.1),liftSetMM:state.liftSetMM,
   capMM:quantize(state.capMM,.1),capSetMM:state.capSetMM,readingCapMM:held?.capMM??null,
   seated:detent()&&Math.abs(state.liftMM-12)<1e-8,channel:state.channel,readingChannel:held?.channel??'--',
   shutterOpen:state.shutterOpen,shutterMM:quantize(state.shutterMM,.1),
   shutter:state.shutterMM<1e-8?'DARK':state.shutterMM>=22-1e-8?'OPEN':'MOVING',
   frequencyHz:quantize(state.frequencyHz,.1),frequencySetHz:state.frequencySetHz,phaseDeg:state.phaseDeg,
   detectorXMV:v[0],detectorYMV:v[1],monitorXMV:v[2],monitorYMV:v[3],
   zeroDXMV:v[4],zeroDYMV:v[5],zeroMXMV:v[6],zeroMYMV:v[7],
   readingBand:held?.band??'--',readingStation:held?.station??'--',
   readingHeadC:held?.headC??null,readingPhaseDeg:held?.phaseDeg??null,
   readingFrequencyHz:held?.frequencyHz??null,hasReading:held!==null,overload,
   interlock:state.interlock};
 }
 function answer(action) {
  active(); keys(action,['action','emissivity'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const value=number(action.emissivity,-Number.MAX_VALUE,Number.MAX_VALUE,'emissivity');
  const ok=value>=0&&value<=1&&Math.abs(value-emissivity)<=B.tolerance;
  state.result={correct:ok,submitted:{emissivity:value},checks:{emissivity:ok}};
  state.phase=ok?'success':'failed'; return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
