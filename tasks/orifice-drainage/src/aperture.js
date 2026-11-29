// Bench aperture metrology. Hydraulic d is the unchanged upstream sharp-edge bore.
export const AP=Object.freeze({
 boreMinMm:4.4,boreMaxMm:5.4,masterMm:4,masterToleranceMm:.005,masterLengthMm:4,
 minSpanMm:3,maxSpanMm:6,spreadPitchMm:.5,resolutionMm:.01,
 tipRadiusMm:.35,stemRadiusMm:.15,fineStemLengthMm:2.5,contactForceN:.02,plateThicknessMm:.5,landMm:.05,reliefSlope:1,
 masterY:-140,serviceY:-75,carrierTravelMm:140,carrierPitchMm:20,
 trackTravelMm:65,trackPitchMm:10,probeTravelMm:10,probePitchMm:2,
 crossTravelMm:1.5,crossPitchMm:.25,
 collarPitch:.5,sealLiftMm:1,holderRadiusMm:14
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const q=x=>Number((Math.round(x/AP.resolutionMm)*AP.resolutionMm).toFixed(2));
function mixed(seed,salt) {
 let n=(seed^salt)>>>0;n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))>>>0;
}
export function apertureInstance(seed) {
 // These two instances are unchanged from the independently evaluated v1.1.
 const d=4.4+(mixed(seed,0xb06a9e37)%1001)/1000,word=mixed(seed,0x6472c98b);
 const origin=(word&1?1:-1)*(.08+((word>>>1)%11)*.01);
 const datumWord=mixed(seed,0x73d29a4b);
 const crossDatumMm=(datumWord&1?1:-1)*(.55+((datumWord>>>1)%46)/100);
 return {diameterMm:d,originMm:origin,crossDatumMm};
}
export const serviceExitX=L=>L.nozzle[0]+AP.sealLiftMm;
export const gaugeTrackY=s=>AP.masterY+s.trackMm;
export const gaugeY=s=>gaugeTrackY(s)+s.crossMm+s.crossDatumMm;
export const plateY=(s,L)=>L.nozzle[1]-s.carrierMm;
export const plateExitX=(s,L)=>L.nozzle[0]+(1-s.collar)*AP.sealLiftMm;
export const tipX=(s,L)=>serviceExitX(L)+8-s.probeMm;
export const sealed=s=>s.carrierMm===0&&s.collar===1;
export function station(s){return s.trackMm===0?'MASTER':s.trackMm===AP.trackTravelMm?'APERTURE':'TRAVERSE';}
export function boreProfile(diameterMm,type='master') {
 const R=diameterMm/2;
 return type==='master'?[{a:-AP.masterLengthMm,b:0,R,k:0}]:[
  {a:-AP.plateThicknessMm,b:-AP.plateThicknessMm+AP.landMm,R,k:0},
  {a:-AP.plateThicknessMm+AP.landMm,b:0,R,k:AP.reliefSlope}
 ];
}
function boreAtGauge(s) {
 if(s.trackMm===0)return {d:AP.masterMm,type:'master'};
 if(s.trackMm===AP.trackTravelMm&&s.carrierMm===AP.carrierTravelMm&&s.collar===0)return {d:s.diameterMm,type:'aperture'};
 return null;
}
// Radial room for the centres of a spherical contact and its cylindrical stem.
// For each profile segment minimise R(x)-sqrt(r^2-(x-centreX)^2) analytically.
export function probeEnvelope(diameterMm,probeMm,type='master') {
 if(diameterMm===null)return {ball:Infinity,stem:Infinity};
 const u=8-probeMm,r=AP.tipRadiusMm,rs=AP.stemRadiusMm;
 let ball=Infinity,stem=Infinity;
 for(const p of boreProfile(diameterMm,type)) {
  const lo=Math.max(p.a,u-r),hi=Math.min(p.b,u+r);
  if(lo<=hi) {
   const x=clamp(u-p.k*r/Math.sqrt(1+p.k*p.k),lo,hi);
   for(const t of [lo,x,hi])ball=Math.min(ball,p.R+p.k*(t-p.a)-Math.sqrt(Math.max(0,r*r-(t-u)**2)));
  }
  const a=Math.max(p.a,u);
  if(a<=p.b)stem=Math.min(stem,p.R+p.k*(a-p.a)-rs);
 }
 return {ball,stem};
}
export function contactSpanLimit(boreMm,probeMm,type='master',offsetY=0) {
 const e=probeEnvelope(boreMm,probeMm,type),room=Math.min(e.ball,e.stem);
 if(!Number.isFinite(room))return AP.maxSpanMm;
 if(Math.abs(offsetY)>room)return 0;
 return Math.min(AP.maxSpanMm,2*(AP.tipRadiusMm+Math.sqrt(Math.max(0,room*room-offsetY*offsetY))));
}
export function tipWallClearance(boreMm,probeMm,spanMm,type='master',offsetY=0) {
 const e=probeEnvelope(boreMm,probeMm,type),centreR=Math.hypot(offsetY,spanMm/2-AP.tipRadiusMm);
 return Math.min(e.ball,e.stem)-centreR;
}
export function createAperture(seed) {
 const specimen=apertureInstance(seed);
 const state={diameterMm:specimen.diameterMm,crossDatumMm:specimen.crossDatumMm,
  carrierMm:0,collar:1,trackMm:0,crossMm:0,probeMm:0,spanMm:AP.minSpanMm,clutch:false};
 const report={max_recorded_penetration:0,penetration_units:'mm',motion_sweeps:0,current_clearance_mm:{},minimum_recorded_clearance_mm:{},worst_penetration:null};
 const record=(name,x)=>{
  if(!Number.isFinite(x))return;
  report.current_clearance_mm[name]=x;
  report.minimum_recorded_clearance_mm[name]=Math.min(report.minimum_recorded_clearance_mm[name]??Infinity,x);
  if(-x>report.max_recorded_penetration){report.max_recorded_penetration=-x;report.worst_penetration={pair:name,penetration_mm:-x};}
 };
 const cap=(probe=state.probeMm,cross=state.crossMm)=>{
  const b=boreAtGauge(state);
  return b?contactSpanLimit(b.d,probe,b.type,cross+state.crossDatumMm):AP.maxSpanMm;
 };
 function audit() {
  const s=state,b=boreAtGauge(s),y=s.crossMm+s.crossDatumMm;
  if(b) {
   const e=probeEnvelope(b.d,s.probeMm,b.type),cr=Math.hypot(y,s.spanMm/2-AP.tipRadiusMm);
   record('gauge/ballBore',e.ball-cr);record('gauge/stemBore',e.stem-cr);
   record('gauge/tipBore',Math.min(e.ball,e.stem)-cr);
  }
  record('gauge/minSpan',s.spanMm-AP.minSpanMm);record('gauge/maxSpan',AP.maxSpanMm-s.spanMm);
  record('probe/retractedStop',s.probeMm);record('probe/insertedStop',AP.probeTravelMm-s.probeMm);
  record('probe/supportArmFaceGap',8-s.probeMm+AP.fineStemLengthMm);
  record('traverse/masterStop',s.trackMm);record('traverse/apertureStop',AP.trackTravelMm-s.trackMm);
  record('cross/negativeStop',s.crossMm+AP.crossTravelMm);record('cross/positiveStop',AP.crossTravelMm-s.crossMm);
  record('carrier/workStop',s.carrierMm);record('carrier/serviceStop',AP.carrierTravelMm-s.carrierMm);
  record('seal/face',(1-s.collar)*AP.sealLiftMm);
  record('collar/openStop',s.collar*AP.sealLiftMm);record('collar/shutStop',(1-s.collar)*AP.sealLiftMm);
  record('carrier/guideBore',3.15-3);record('gauge/guideBore',3.15-3);
  return report;
 }
 function approach(key,next) {
  const s=state,start=s[key],b=boreAtGauge(s);
  if(next===start)return;
  const direction=Math.sign(next-start),points=[next];
  if(key==='probeMm'&&b) {
   // Explicit profile/ball breakpoints include the entire throat minimum;
   // a long turn cannot jump through a narrow blocked axial interval.
   for(const p of boreProfile(b.d,b.type))for(const edge of [p.a,p.b])
    for(const delta of [-AP.tipRadiusMm,0,AP.tipRadiusMm]) {
     const t=8-(edge+delta);if(direction*(t-start)>0&&direction*(next-t)>0)points.push(t);
    }
  }
  points.sort((a,b)=>direction*(a-b));
  let current=start;
  for(const target of points) {
   const allowed=key==='probeMm'?cap(target):cap(s.probeMm,target);
   if(s.spanMm>allowed+1e-12) {
    let lo=0,hi=1;
    for(let i=0;i<55;i++) {
     const f=(lo+hi)/2,v=current+(target-current)*f;
     const c=key==='probeMm'?cap(v):cap(s.probeMm,v);
     if(s.spanMm<=c)lo=f;else hi=f;
    }
    s[key]=current+(target-current)*lo;return;
   }
   current=target;
  }
  s[key]=next;
 }
 function turn(id,turns,gate) {
  const s=state;
  if(id==='collar') {
   if(gate>0||s.carrierMm!==0)return true;
   s.collar=clamp(s.collar+turns*AP.collarPitch,0,1);
  } else if(id==='carrier') {
   if(gate>0||s.collar!==0||(s.trackMm===AP.trackTravelMm&&s.probeMm>0))return true;
   s.carrierMm=clamp(s.carrierMm+turns*AP.carrierPitchMm,0,AP.carrierTravelMm);
  } else if(id==='traverse') {
   if(s.probeMm>0)return true;
   s.trackMm=clamp(s.trackMm+turns*AP.trackPitchMm,0,AP.trackTravelMm);
  } else if(id==='cross') {
   approach('crossMm',clamp(s.crossMm+turns*AP.crossPitchMm,-AP.crossTravelMm,AP.crossTravelMm));s.clutch=false;
  } else if(id==='probe') {
   if(turns>0&&boreAtGauge(s)===null)return true;
   approach('probeMm',clamp(s.probeMm+turns*AP.probePitchMm,0,AP.probeTravelMm));s.clutch=false;
  } else if(id==='bore') {
   const requested=s.spanMm+turns*AP.spreadPitchMm,upper=cap();
   s.spanMm=clamp(requested,AP.minSpanMm,upper);s.clutch=requested>upper&&upper<AP.maxSpanMm;
  } else return false;
  report.motion_sweeps++;audit();return true;
 }
 function read() {
  const s=state;
  return {rawMm:q(s.spanMm+specimen.originMm),carrierMm:Number(s.carrierMm.toFixed(1)),
   collarPercent:Number((100*s.collar).toFixed(0)),trackMm:Number(s.trackMm.toFixed(1)),
   crossMm:q(s.crossMm),probeMm:q(s.probeMm),station:station(s),sealed:sealed(s),clutch:s.clutch,
   masterMm:AP.masterMm,masterToleranceMm:AP.masterToleranceMm};
 }
 audit();return {state,turn,read,audit};
}
