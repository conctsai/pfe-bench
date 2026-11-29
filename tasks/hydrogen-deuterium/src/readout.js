// Human-guide arithmetic on explicitly supplied public readings only.
// No imports of world/physics, no device state and no detector-array access.
export const PLATE=Object.freeze({scale:8000,knee:20,tauS:.000820,scanS:.150,pixels:1024,
 standardNm:Object.freeze([653.2882,659.8953]),D:656.1098,H:656.2883});
export const linearize=code=>PLATE.knee*Math.expm1(code/PLATE.scale);
export const nominalK=()=>1/Math.expm1(PLATE.scanS/(PLATE.pixels*PLATE.tauS));
export function inputGate(samples,left,right,baseline,k) {
 const codes=new Map(samples.map(x=>[x.pixel,x.code]));
 const value=p=>{
  const c=codes.get(p);
  if(!Number.isInteger(c)||c<0||c>65535)throw Error('Missing native endpoint code at '+p);
  return linearize(c);
 };
 let sum=0,moment=0;
 for(let p=left;p<=right;p++) {
  const y=value(p)-baseline;sum+=y;moment+=p*y;
 }
 const before=value(left-1)-baseline,end=value(right)-baseline;
 const area=sum+k*(end-before);
 const firstMoment=moment-k*sum+k*((right+1)*end-left*before);
 return {area,centroid:area>0?firstMoment/area:null,linearSum:sum};
}
// Optional analysis quadrature: interpolate LINEARIZED observations for
// integration. Interpolants are never labelled as measured ADC codes/traces.
export function quadratureGate(observed,left,right,baseline,k) {
 const points=observed.map(x=>({p:x.pixel,y:linearize(x.code)})).sort((a,b)=>a.p-b.p);
 if(points[0]?.p!==left-1||points.at(-1)?.p!==right)throw Error('Quadrature needs observed end boundaries');
 const value=p=>{
  let j=0;while(j+1<points.length&&points[j+1].p<p)j++;
  if(points[j].p===p)return points[j].y;
  const a=points[j],b=points[j+1];if(!b)throw Error('Missing quadrature bracket');
  return a.y+(b.y-a.y)*(p-a.p)/(b.p-a.p);
 };
 let sum=0,moment=0;
 for(let p=left;p<=right;p++){const y=value(p)-baseline;sum+=y;moment+=p*y;}
 const before=value(left-1)-baseline,end=value(right)-baseline;
 const area=sum+k*(end-before);
 const firstMoment=moment-k*sum+k*((right+1)*end-left*before);
 return {area,centroid:area>0?firstMoment/area:null};
}
// Smooth continuum calibration from actual five-pixel gate observations.
// Inverse-of-mean Jensen error and cubic interpolation are independently tested.
export function flatFromBlocks(blocks,left,right,dark,background,k) {
 const light=background-dark;if(light<=0||blocks.length<4)throw Error('Insufficient continuum blocks');
 const points=blocks.map(b=>({p:(b.left+b.right)/2,
  r:(linearize(b.mean)+k/b.n*(linearize(b.end)-linearize(b.before))-dark)/light}));
 return Array.from({length:right-left+1},(_,j)=>{
  const pixel=left+j;let i=0;
  while(i+1<points.length&&points[i+1].p<=pixel)i++;
  const start=Math.max(0,Math.min(points.length-4,i-1));let response=0;
  for(let a=start;a<start+4;a++) {
   let weight=1;
   for(let b=start;b<start+4;b++)if(b!==a)weight*=(pixel-points[b].p)/(points[a].p-points[b].p);
   response+=weight*points[a].r;
  }
  return {pixel,response};
 });
}
export function inputSamples(samples,left,right,k) {
 const codes=new Map(samples.map(x=>[x.pixel,x.code]));
 const get=p=>{
  const c=codes.get(p);
  if(!Number.isInteger(c)||c<0||c>=65535)throw Error('Missing or clipped native code at '+p);
  return linearize(c);
 };
 return Array.from({length:right-left+1},(_,j)=>{
  const pixel=left+j,y=get(pixel),previous=get(pixel-1);
  return {pixel,value:y+k*(y-previous)};
 });
}
export function relativeFlat(samples,left,right,dark,background,k) {
 const light=background-dark;
 if(light<=0)throw Error('No illuminated flat-field signal');
 return inputSamples(samples,left,right,k).map(({pixel,value})=>({pixel,response:(value-dark)/light}));
}
export function averageFlats(flats) {
 if(!flats.length)throw Error('No flat-field observations');
 return flats[0].map(({pixel},j)=>({pixel,response:flats.reduce((s,f)=>{
  if(f[j]?.pixel!==pixel)throw Error('Flat-field grids differ');return s+f[j].response;
 },0)/flats.length}));
}
export function correctedOpticalGate(samples,flat,left,right,dark,background,k,bandwidthRatio=()=>1) {
 const response=new Map(flat.map(x=>[x.pixel,x.response]));
 const continuum=background-dark;let area=0,moment=0;
 for(const {pixel,value} of inputSamples(samples,left,right,k)) {
  const r=response.get(pixel);if(!(r>0))throw Error('Invalid measured relative response');
  const signal=((value-dark)/r-continuum)*bandwidthRatio(pixel);
  area+=signal;moment+=pixel*signal;
 }
 return {area,centroid:area>0?moment/area:null};
}
