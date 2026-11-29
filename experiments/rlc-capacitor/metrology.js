const TAU=2*Math.PI;

export function dividePhasors(a,b){
 const d=b.re*b.re+b.im*b.im;
 if(!(d>1e-12))throw Error('Reference channel has no measurable signal');
 return {re:(a.re*b.re+a.im*b.im)/d,im:(a.im*b.re-a.re*b.im)/d};
}

function fitTrace(points,volts,cyclesPerDivision){
 const rows=points.filter(([x])=>Math.abs(x)<=5).filter((_,i)=>i%3===0).map(([x,y])=>{
  if(Math.abs(y)>=3.9)throw Error('Waveform clips the vertical graticule');
  const phase=TAU*cyclesPerDivision*Math.round(x*100)/100;
  return [Math.cos(phase),Math.sin(phase),Math.round(y*100)/100];
 });
 if(rows.length<20)throw Error('Too few visible waveform points');
 const m=[0,1,2].map(i=>rows.reduce((sum,r)=>sum+r[i],0)/rows.length);
 let cc=0,ss=0,cs=0,cy=0,sy=0;
 for(const row of rows){
  const [c,s,y]=row.map((v,i)=>v-m[i]);
  cc+=c*c;ss+=s*s;cs+=c*s;cy+=c*y;sy+=s*y;
 }
 const det=cc*ss-cs*cs;
 if(det<1e-10)throw Error('Insufficient phase span');
 return {re:volts*(cy*ss-sy*cs)/det,im:-volts*(sy*cc-cy*cs)/det};
}

export function traceTransfer(lines,scales,frequency){
 const periodPerDiv=frequency*scales.time/1000;
 if(lines.length!==2||periodPerDiv<.08)throw Error('Two visible time traces are required');
 const first=fitTrace(lines[0].points,scales.v1,periodPerDiv);
 const second=fitTrace(lines[1].points,scales.v2,periodPerDiv);
 const amplitudes=[first,second].map(z=>Math.hypot(z.re,z.im));
 if(amplitudes[0]<.03||amplitudes[1]<.012)throw Error('Weak waveform');
 return {first,second,amplitudes,H:dividePhasors(second,first)};
}

export function capacitorEstimate(rows,shunt){
 const samples=rows.map(({frequency,sense,cap})=>{
  const z=dividePhasors(cap.H,sense.H),re=shunt*z.re,im=shunt*z.im;
  if(!(im<0&&re>0))throw Error('Invalid capacitor impedance');
  return {frequency,re,im,ESR:re,C:-1/(TAU*frequency*im)};
 });
 if(!samples.length)throw Error('No impedance measurements');
 const n=samples.length;
 return {C:samples.reduce((sum,r)=>sum+r.C,0)/n,
  ESR:samples.reduce((sum,r)=>sum+r.ESR,0)/n,samples};
}
