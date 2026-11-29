// Data reduction of the native scope ADC record only. No optical model or specimen state.
export function measuredPeaks(display){
 const n=display.adcMax+1,sum=new Float64Array(n),count=new Uint32Array(n);
 for(const [x,y] of display.trace){sum[x]+=y;count[x]++;}
 let lo=count.findIndex(x=>x>0),hi=n-1;
 while(hi>lo&&!count[hi])hi--;
 if(lo<0||hi-lo<40)throw Error('A completed, nonzero-span scope acquisition is required');
 const a=new Float64Array(n);
 let previous=lo;
 for(let i=lo;i<=hi;i++)if(count[i]){
  a[i]=sum[i]/count[i];
  for(let j=previous+1;j<i;j++)a[j]=a[previous]+(a[i]-a[previous])*(j-previous)/(i-previous);
  previous=i;
 }
 const smooth=new Float64Array(n);
 for(let i=lo+3;i<=hi-3;i++){
  // A symmetric seven-sample smoothing filter does not move a peak with scan direction.
  smooth[i]=(a[i-3]+2*a[i-2]+3*a[i-1]+4*a[i]+3*a[i+1]+2*a[i+2]+a[i+3])/16;
 }
 const max=Math.max(...smooth),candidates=[];
 const flank=Math.ceil(3.5*display.adcMax/display.xFullScaleNm);
 for(let i=lo+flank+3;i<hi-flank-3;i++)if(smooth[i]>.095*max&&smooth[i]>=smooth[i-1]&&smooth[i]>smooth[i+1]&&
  smooth[i]-Math.max(smooth[i-flank],smooth[i+flank])>.02*max){
  const denominator=smooth[i-1]-2*smooth[i]+smooth[i+1];
  const sub=denominator?Math.max(-.5,Math.min(.5,.5*(smooth[i-1]-smooth[i+1])/denominator)):0;
  candidates.push({x:(i+sub)/display.adcMax*display.xFullScaleNm,height:smooth[i]/display.adcMax*display.yFullScaleV});
 }
 const picked=[];
 for(const p of candidates.sort((a,b)=>b.height-a.height))if(picked.every(q=>Math.abs(q.x-p.x)>7))picked.push(p);
 return picked.sort((a,b)=>a.x-b.x);
}
export function zeroOrderPair(peaks){
 const candidates=[];
 for(let i=0;i<peaks.length-1;i++){
  const distance=peaks[i+1].x-peaks[i].x;
  if(distance>100&&distance<400)candidates.push({a:peaks[i].x,b:peaks[i+1].x,height:Math.min(peaks[i].height,peaks[i+1].height)});
 }
 if(!candidates.length)throw Error('Resolve adjacent zero-field longitudinal modes');
 return candidates.sort((a,b)=>b.height-a.height)[0];
}
export function piOrderPlan(peaks,zeroFSR){
 for(let i=0;i<peaks.length-3;i++){
  const [a,b,c,d]=peaks.slice(i,i+4).map(p=>p.x),u=b-a,v=c-b;
  if(u>7&&v>7&&Math.abs(u-v)<.16*(u+v)&&d-c>2*Math.max(u,v)&&Math.abs((d-a)/zeroFSR-1)<.03)
   return {a,b:c,next:d,adjacent:b};
 }
 throw Error('Need resolved pi triplets and next mode: '+JSON.stringify({zeroFSR,peaks}));
}
export function sigmaPair(peaks,piOuterDistance){
 const expected=piOuterDistance/2;
 for(let i=0;i<peaks.length-2;i++){
  const [a,b,c]=peaks.slice(i,i+3).map(p=>p.x);
  if(Math.abs((b-a)/expected-1)<.16&&Math.abs((c-b)/expected-1)<.16)return {a,b};
 }
 throw Error('No resolved same-group sigma adjacent pair in the measured trace');
}
