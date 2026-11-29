// Ohms, volts, amperes. The detector receives only solved branch current.
export function solveBridge({r1,r2,standard,unknown,supply,detectorResistance,connected=true}){
 if(!connected)return {left:supply*r2/(r1+r2),right:supply*unknown/(standard+unknown),current:0,kcl:[0,0]};
 const a=1/r1+1/r2+1/detectorResistance,b=-1/detectorResistance,c=1/standard+1/unknown+1/detectorResistance;
 const u=supply/r1,v=supply/standard,det=a*c-b*b,left=(u*c-b*v)/det,right=(a*v-b*u)/det;
 const current=(left-right)/detectorResistance;
 return {left,right,current,kcl:[(left-supply)/r1+left/r2+current,(right-supply)/standard+right/unknown-current]};
}
export const DECADES=[1000,100,10,1,.1];
export function resistance(s){return Math.max(.01,s.dials.reduce((sum,p,i)=>sum+Math.round(p)*DECADES[i],0));}
export function circuit(s){
 const factor=s.swap?-1:1,r1=1000*(1+factor*s.armError),r2=1000*(1-factor*s.armError);
 const connected=s.dials.every(p=>Math.abs(p-Math.round(p))<.36)&&s.key;
 return solveBridge({r1,r2,standard:resistance(s),unknown:s.unknown,supply:s.power?s.voltage:0,detectorResistance:100+(s.protected?100000:0),connected});
}
export function advanceDetector(s,seconds){
 const target=circuit(s).current*1e6/30+s.zeroError+s.zeroAdjust,dtMax=1/480;
 if(s.instrument.detector==='digital'){
  // First-order electrical input filter and finite ADC input range. No
  // mechanical needle dynamics are used for the digital instrument.
  s.pointer=Math.max(-1.08,Math.min(1.08,target+(s.pointer-target)*Math.exp(-seconds/.12)));s.pointerVelocity=0;s.time+=seconds;return;
 }
 for(let t=0;t<seconds-1e-12;){const dt=Math.min(dtMax,seconds-t),acc=144*(target-s.pointer)-18*s.pointerVelocity;
  s.pointerVelocity+=acc*dt;s.pointer+=s.pointerVelocity*dt;
  if(s.pointer>1.08){s.pointer=1.08;s.pointerVelocity=Math.min(0,s.pointerVelocity);}if(s.pointer< -1.08){s.pointer=-1.08;s.pointerVelocity=Math.max(0,s.pointerVelocity);}t+=dt;
 }s.time+=seconds;
}
