// Public data reduction only. Inputs are the numbers engraved or displayed;
// no world, seed, hidden offsets or simulated currents are available here.
const rad=d=>d*Math.PI/180;
export function opticalCalibration(samples){
 const powers=[0,45,90,135].map(a=>{
  const s=samples.find(m=>m.angleDeg===a);if(!s)throw Error('Four DC calibration angles required');return s.dcUW;
 });
 const c=powers[0]-powers[2],s=powers[1]-powers[3];
 return {betaDeg:Math.atan2(s,c)*90/Math.PI,spanUW:Math.hypot(c,s),midUW:powers.reduce((a,b)=>a+b)/4};
}
export function j1(z){
 let term=z/2,total=term;
 for(let k=1;k<24;k++){term*=-(z*z/4)/(k*(k+1));total+=term;}
 return total;
}
export function invertJ1(y){
 if(!Number.isFinite(y)||Math.abs(y)>j1(1))throw Error('Outside unambiguous small-rotation branch');
 let lo=-1,hi=1;
 for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(j1(mid)<y)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export function measuredPeakRotation(m,cal){
 if(m.overload)throw Error('Lock-in overload');
 const slope=cal.spanUW*Math.sin(2*rad(m.angleDeg-cal.betaDeg));
 if(Math.abs(slope)<cal.spanUW*.2)throw Error('Analyzer is too near extinction: set quadrature');
 // Rotate the signed (X,Y) vector back to the physical TTL reference, not |R|.
 const inPhase=m.xUW*Math.cos(rad(m.phaseDeg))-m.yUW*Math.sin(rad(m.phaseDeg));
 return invertJ1(Math.SQRT2*inPhase/slope)/2;
}
export function reducePair(plus,minus,cal){
 const blDifference=Math.SQRT2*(plus.polarity*plus.fieldRmsMT-minus.polarity*minus.fieldRmsMT)*1e-3*plus.lengthMM*1e-3;
 if(Math.abs(blDifference)<1e-7)throw Error('Insufficient AC field');
 return (measuredPeakRotation(plus,cal)-measuredPeakRotation(minus,cal))/blDifference;
}

// Four signed analyzer/polarity observations remove angle-independent
// synchronous pickup before using the measured current phasor. The field
// integral below is an analytic Biot-Savart reduction of manufacturer
// winding geometry, not a measurement provided by the instrument.
export function geometricBLperA({length,radius,turns,sampleLength}) {
 const a=length/1000,R=radius/1000,L=sampleLength/1000;
 const F=x=>Math.hypot(R,x+a/2)-Math.hypot(R,x-a/2);
 return 4e-7*Math.PI*turns/(2*a)*(F(L/2)-F(-L/2));
}
export function reduceDifferential(rows,cal,coil) {
 const [p0,p1,m0,m1]=rows;
 const x=(p0.xUW-p1.xUW-m0.xUW+m1.xUW)/4;
 const y=(p0.yUW-p1.yUW-m0.yUW+m1.yUW)/4;
 const slope=cal.spanUW*Math.sin(2*rad(p0.angleDeg-cal.betaDeg));
 const phase=rad(p0.currentPhaseDeg-p0.phaseDeg);
 const signal=x*Math.cos(phase)+y*Math.sin(phase);
 const theta=invertJ1(Math.SQRT2*signal/slope)/2;
 return theta/(Math.SQRT2*(p0.currentRmsA+m0.currentRmsA)/2*geometricBLperA(coil));
}
