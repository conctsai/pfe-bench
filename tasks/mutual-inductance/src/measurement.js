function median(values){
 const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[i]:(sorted[i]+sorted[i-1])/2;
}

export function magnitude(line){
 let low=Infinity,high=-Infinity;
 for(const [,y] of line.points){low=Math.min(low,y);high=Math.max(high,y);}
 return {peak:(high-low)/2,clipped:low<=-3.985||high>=3.985,center:(high+low)/2};
}

function periodDivisions(line){
 const {center,peak}=magnitude(line),periods=[];
 for(const sign of [-1,1]){
  let last=null,armed=false,crossing=null;
  for(let i=1;i<line.points.length;i++){
   const [x0,y0]=line.points[i-1],[x1,y1]=line.points[i];
   const a=sign*(y0-center),b=sign*(y1-center);
   if(a<-.08*peak)armed=true;
   if(armed&&a<0&&b>=0)crossing=x0+(x1-x0)*(-a)/(b-a);
   if(crossing!==null&&b>.08*peak){
    if(last!==null)periods.push(crossing-last);
    last=crossing;
    armed=false;
    crossing=null;
   }
  }
 }
 if(periods.length<2)throw Error('Display at least two complete periods');
 const period=median(periods);
 if(median(periods.map(p=>Math.abs(p-period)))>.03*period)throw Error('Unstable period');
 return period;
}

function sineFit(line,period){
 const rows=line.points.map(([x,y])=>{
  const t=2*Math.PI*x/period;
  return [Math.cos(t),Math.sin(t),y];
 });
 const n=rows.length;
 const [mc,ms,my]=rows.reduce((means,row)=>means.map((v,i)=>v+row[i]/n),[0,0,0]);
 let cc=0,ss=0,cs=0,cy=0,sy=0;
 for(const [c,s,y] of rows){
  const a=c-mc,b=s-ms,v=y-my;
  cc+=a*a;ss+=b*b;cs+=a*b;cy+=a*v;sy+=b*v;
 }
 const det=cc*ss-cs*cs;
 const a=(cy*ss-sy*cs)/det,b=(sy*cc-cy*cs)/det;
 const dc=my-a*mc-b*ms;
 const amplitude=Math.hypot(a,b);
 const rms=Math.sqrt(rows.reduce((sum,[c,s,y])=>sum+(y-dc-a*c-b*s)**2,0)/n);
 if(!Number.isFinite(amplitude)||amplitude<.055||rms/amplitude>.06)throw Error('Unresolved or distorted sine trace');
 return {a,b,amplitude};
}

// Estimate from the quantized waveform vertices and the visible V/div,
// ms/div and shunt nameplate. Faraday phase also validates the measurement.
export function measureMutual({scale,lines},shunt){
 if(lines.length!==2||lines.some(line=>line.points.length<40||magnitude(line).clipped))throw Error('Missing or clipped trace');
 const period=periodDivisions(lines[0]);
 const i=sineFit(lines[0],period),v=sineFit(lines[1],period);
 const cross=i.a*v.b-i.b*v.a,dot=i.a*v.a+i.b*v.b;
 if(!(cross>0)||Math.abs(dot/cross)>.08)throw Error('Unexpected phase between the traces');
 const seconds=period*scale.time/1000,omega=2*Math.PI/seconds;
 const currentPeak=i.amplitude*scale.ch1/shunt,secondaryPeak=v.amplitude*scale.ch2;
 return {mH:1000*secondaryPeak/(omega*currentPeak),frequencyHz:1/seconds,periodMs:seconds*1000,
  shuntVoltageV:i.amplitude*scale.ch1,secondaryVoltageV:secondaryPeak,scale};
}

// Complex inverse transfer derived only from the two drawn voltage traces.
export function measureLoaded({scale,lines},shunt){
 if(lines.length!==2||lines.some(v=>magnitude(v).clipped))throw Error('Missing unclipped traces');
 const period=periodDivisions(lines[0]),i=sineFit(lines[0],period),v=sineFit(lines[1],period),
 gain=scale.ch2*shunt/scale.ch1,den=i.a*i.a+i.b*i.b,
 Hr=(i.a*v.a+i.b*v.b)/den*gain,Hi=(i.b*v.a-i.a*v.b)/den*gain,
 omega=2*Math.PI/(period*scale.time/1000),d=Hr*Hr+Hi*Hi;
 if(!(d>0)||!(Hi<0))throw Error('No measurable passive loaded response');
 return {inverseReal:-omega*Hi/d,inverseImag:-omega*Hr/d,frequencyHz:omega/(2*Math.PI),Hr,Hi,periodDivisions:period};
}
export function loadedMutual(a,b,Ra,Rb){
 const intercept=(Rb*b.inverseReal-Ra*a.inverseReal)/(Rb-Ra);
 if(!(intercept>0))throw Error('Load substitution did not identify a positive inductance');
 return 1000/intercept;
}
