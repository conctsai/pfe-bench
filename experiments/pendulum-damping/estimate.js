export function angleReading(position){
 const angle=Math.atan2(position[0],1000-position[2])*180/Math.PI;
 return Math.round(angle*4)/4;
}

export function timerReading(clock,kind){
 return kind==='analog'?Math.round(clock*5)/5:Math.floor((clock+1e-7)*100)/100;
}

export function turningPoints(samples){
 const result=[{time:samples[0].time,deg:samples[0].deg}];
 let lo=1;
 // One extremum per contiguous half-wave. This avoids duplicate peaks when
 // several neighboring frames show the same graduation near a turning point.
 while(lo<samples.length){
  const sign=Math.sign(samples[lo].deg);
  if(sign===0){lo++;continue;}
  let hi=lo+1,best=lo;
  while(hi<samples.length&&Math.sign(samples[hi].deg)===sign){
   if(sign*samples[hi].deg>sign*samples[best].deg)best=hi;
   hi++;
  }
  if(hi===samples.length)break;
  if(lo>1&&best>lo&&best<hi-1){
   let last=best;
   while(last+1<hi&&samples[last+1].deg===samples[best].deg)last++;
   const center=(samples[best].time+samples[last].time)/2;
   let amplitude=Math.abs(samples[best].deg),time=center;
   if(last===best){
    const left=sign*samples[best-1].deg,right=sign*samples[best+1].deg;
    const offset=.5*(left-right)/(left-2*amplitude+right);
    time+=offset*(samples[best+1].time-samples[best].time);
    amplitude-=.25*(left-right)*offset;
   }
   if(amplitude>=3)result.push({time,deg:sign*amplitude});
  }
  lo=hi;
 }
 return result;
}

export function estimateDamping(samples,seconds){
 const duration=samples.at(-1).time;
 const peaks=turningPoints(samples).map(({time,deg})=>({time:time*seconds/duration,deg}));
 if(peaks.length<5||!(seconds>0))throw Error('Too few completed swings');
 const rows=peaks.map(({time,deg})=>{
  const a=Math.abs(deg)*Math.PI/180;
  // The libration action, up to a constant factor, decays approximately
  // exponentially under weak viscous damping. Keep its leading nonlinear term.
  return {time,logAction:Math.log(a*a*(1-5*a*a/96))};
 });
 const mt=rows.reduce((sum,row)=>sum+row.time,0)/rows.length;
 const my=rows.reduce((sum,row)=>sum+row.logAction,0)/rows.length;
 const slope=rows.reduce((sum,row)=>sum+(row.time-mt)*(row.logAction-my),0)/rows.reduce((sum,row)=>sum+(row.time-mt)**2,0);
 return {gamma:-slope,peaks};
}
