import {G,tapContact} from './geometry.js';
export const STANDARD_EMF=1.0186;
export function wireResistance(s,length){
 const rhoPerMm=s.resistivity*.001/(Math.PI*(G.wireRadius*.001)**2),n=Math.min(10,Math.floor(length/G.span)),x=length-G.span*n,w=s.wireVariation[n];
 return rhoPerMm*(length+w.amplitude*G.span/(2*Math.PI)*(Math.cos(w.phase)-Math.cos(w.phase+2*Math.PI*x/G.span)));
}
export function sourceVoltage(s,time=s.time){return s.supplyBase/(1+Math.max(-.35,Math.min(.35,50*s.drift*time)));}
export function solvePotentiometer({low,middle,high,rheostat,supply,emf,detectorResistance,connected=true,workingConnected=true}){
 // Two loaded wire nodes. The cell and detector form a real parallel branch
 // across the selected segment, with the cell represented as a Norton source.
 const gl=1/Math.max(1e-8,low),gm=1/Math.max(1e-8,middle),gt=workingConnected?1/Math.max(1e-8,high+rheostat):0,gd=connected?1/detectorResistance:0;
 const a=gt+gm+gd,b=-gm-gd,c=gl+gm+gd,u=supply*gt+emf*gd,v=-emf*gd,det=a*c-b*b;
 const upper=(u*c-b*v)/det,lower=(a*v-b*u)/det,current=connected?(emf-upper+lower)/detectorResistance:0;
 return {upper,lower,current,workingCurrent:workingConnected?(supply-upper)/(high+rheostat):0,kcl:[(upper-supply)*gt+(upper-lower)*gm-current,lower*gl+(lower-upper)*gm+current]};
}
export function circuit(s,time=s.time){
 const contact=tapContact(s.tapY),n=contact?.index??0,total=wireResistance(s,11*G.span),low=wireResistance(s,G.span-s.fine),upper=wireResistance(s,G.span*(n+1)),middle=Math.max(1e-8,upper-low),high=total-upper;
 const emf=s.cell==='standard'?STANDARD_EMF:s.unknown;
 const rCell=s.cell==='standard'?1000:80;
 return {...solvePotentiometer({low,middle,high,rheostat:s.rheostat+1,supply:sourceVoltage(s,time),emf,detectorResistance:120+rCell+(s.protected?100000:0)+(contact?.resistance??0),connected:!!contact&&s.key,workingConnected:s.power}),length:contact?n*G.span+s.fine:null,contact};
}
export function advanceDetector(s,seconds){
 const maxDt=1/240;for(let t=0;t<seconds-1e-12;){const dt=Math.min(maxDt,seconds-t),target=circuit(s,s.time+dt/2).current*1e6+s.zeroError+s.zeroAdjust;
  if(s.instrument.detector==='digital'){s.pointer=target+(s.pointer-target)*Math.exp(-dt/.12);s.pointerVelocity=0;}
  else{s.pointerVelocity+=(144*(target-s.pointer)-18*s.pointerVelocity)*dt;s.pointer+=s.pointerVelocity*dt;}
  if(s.pointer>11){s.pointer=11;s.pointerVelocity=Math.min(0,s.pointerVelocity);}if(s.pointer< -11){s.pointer=-11;s.pointerVelocity=Math.max(0,s.pointerVelocity);}s.time+=dt;t+=dt;
 }
}
