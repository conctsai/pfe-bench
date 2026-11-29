// One presentation format for physical printing, LCD painting and the
// reference-only visible-reading facade. Values are parsed FROM these strings.
const number=(x,d)=>Number(x).toFixed(d);
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export {freeze as freezeReadings};
export function hydraulicIndications(r) {
 const text={headMm:number(r.headMm,1),massG:r.overload?'OVER':number(r.massG,1),elapsedS:number(r.elapsedS,2),
  gatePercent:number(r.gatePercent,1),carriageMm:number(r.carriageMm,1),pump:r.pump?'ON':'OFF',timerRunning:r.timerRunning?'RUN':'HOLD'};
 const values={headMm:+text.headMm,massG:text.massG==='OVER'?null:+text.massG,elapsedS:+text.elapsedS,
  gatePercent:+text.gatePercent,carriageMm:+text.carriageMm,pump:text.pump==='ON',timerRunning:text.timerRunning==='RUN',overload:text.massG==='OVER'};
 return freeze({text,values});
}
export function comparatorIndications(r) {
 // One physical encoder code drives both the dial and revolution counter.
 // Carry therefore cannot create a fictitious half-millimetre discontinuity.
 const code=Math.round(r.rawMm*100),revolutions=Math.floor(code/50),division=code-50*revolutions;
 const text={revolutions:String(revolutions).padStart(2,'0'),division:String(division),
  carrierMm:number(r.carrierMm,1),collarPercent:number(r.collarPercent,0),crossMm:number(r.crossMm??0,2),
  trackMm:number(r.trackMm,1),probeMm:number(r.probeMm,2),station:r.station,
  sealed:r.sealed?'SEATED':'RELEASED',clutch:r.clutch?'CLUTCH SLIP':'READY'};
 const values={revolutions:+text.revolutions,fineDivision:+text.division,
  carrierMm:+text.carrierMm,collarPercent:+text.collarPercent,crossMm:+text.crossMm,
  trackMm:+text.trackMm,probeMm:+text.probeMm,station:text.station,sealed:text.sealed==='SEATED',clutch:text.clutch==='CLUTCH SLIP'};
 return freeze({text,values});
}
export function hydraulicCertificate(r) {
 const text={areaCm2:number(r.areaCm2,2),rho:number(r.rho,1),g:number(r.g,5),dropMm:number(r.dropMm,0),receiverWidthMm:number(r.receiverWidthMm,0)};
 const values=Object.fromEntries(Object.entries(text).map(([k,v])=>[k,+v]));
 if(r.holeMm!==undefined){text.holeMm=number(r.holeMm,3);values.holeMm=+text.holeMm;}
 else {text.aperture='INTERCHANGEABLE INSERT';values.aperture=text.aperture;}
 return freeze({text,values});
}
export function masterCertificate(r) {
 const text={masterMm:number(r.masterMm,3),masterToleranceMm:number(r.masterToleranceMm,3),temperatureC:'20'};
 return freeze({text,values:Object.fromEntries(Object.entries(text).map(([k,v])=>[k,+v]))});
}
export function nativePresentation(raw) {
 return freeze({hydraulic:hydraulicIndications(raw),calibration:hydraulicCertificate(raw.calibration),
  ...(raw.metrology?{metrology:comparatorIndications(raw.metrology),masterCertificate:masterCertificate(raw.metrology)}:{})});
}
