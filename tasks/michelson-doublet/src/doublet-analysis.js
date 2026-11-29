// The input is the physical screen's quantized grayscale texture. Undo its
// tone curve and compare horizontal fringe-band energy to the local beam.
const intensity=Array.from({length:256},(_,g)=>g<234?Math.max(0,2*(g-24)/(234-g)):0);

export function squaredContrast({gray,count,width}){
 const pixelSize=width/(count-1),center=Math.floor((count-1)/2);
 const radius=Math.round(8/pixelSize),offset=Math.round(.3/pixelSize);
 const weights=Array.from({length:2*radius+1},(_,i)=>Math.exp(-.5*((i-radius)*pixelSize/3)**2));
 let band=0,beam=0;
 for(let dy=-radius;dy<=radius;dy++){
  const row=(center+dy)*count;
  for(let dx=-radius;dx<=radius;dx++){
   const i=row+center+dx,w=weights[dy+radius]*weights[dx+radius];
   const c=intensity[gray[i]],a=intensity[gray[i-offset]],b=intensity[gray[i+offset]];
   band+=w*(c-(a+b)/2)**2;
   beam+=w*(c/2+(a+b)/4)**2;
  }
 }
 return beam>1e-4?band/beam:0;
}

// For a coarse position x, the phase difference of the two fringe carriers
// changes as 4πx(1/λ₁−1/λ₂). Its squared visibility repeats every P mm.
function separation(centerNm,period){
 const a=2e6*period;
 return 2*centerNm**2/(Math.hypot(a,centerNm)+a);
}

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// Least squares without forming normal equations.
function qrFit(columns, y) {
  const m = columns.length;
  const Q = [];
  const R = Array.from({ length: m }, () => new Float64Array(m));

  for (let j = 0; j < m; j++) {
    const v = Float64Array.from(columns[j]);
    const initialNorm = Math.sqrt(dot(v, v));

    // Two passes of modified Gram–Schmidt.
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < j; k++) {
        const r = dot(Q[k], v);
        R[k][j] += r;
        for (let i = 0; i < v.length; i++) v[i] -= r * Q[k][i];
      }
    }

    const norm = Math.sqrt(dot(v, v));
    if (!(norm > 1e-10 * initialNorm)) return null;
    R[j][j] = norm;
    for (let i = 0; i < v.length; i++) v[i] /= norm;
    Q.push(v);
  }

  const beta = Float64Array.from(Q, q => dot(q, y));
  for (let j = m - 1; j >= 0; j--) {
    for (let k = j + 1; k < m; k++) beta[j] -= R[j][k] * beta[k];
    beta[j] /= R[j][j];
  }

  let sse = 0;
  for (let i = 0; i < y.length; i++) {
    let prediction = 0;
    for (let j = 0; j < m; j++) prediction += columns[j][i] * beta[j];
    sse += (y[i] - prediction) ** 2;
  }
  return { sse, beta };
}

function goldenMinimum(fn, lo, hi) {
  const r = (Math.sqrt(5) - 1) / 2;
  let a = hi - r * (hi - lo);
  let b = lo + r * (hi - lo);
  let fa = fn(a), fb = fn(b);

  for (let i = 0; i < 32; i++) {
    if (fa <= fb) {
      hi = b;
      b = a;
      fb = fa;
      a = hi - r * (hi - lo);
      fa = fn(a);
    } else {
      lo = a;
      a = b;
      fa = fb;
      b = lo + r * (hi - lo);
      fb = fn(b);
    }
  }
  return fa <= fb ? a : b;
}

// Fit a sinusoid on a gently drifting baseline, with no absolute phase
// constraint. The spatial filter's fixed gain cancels when fitting a period.
export function estimateSeparation(samples,centerNm){
 if(samples.length<32)throw Error('Too few contrast observations');
 const origin=samples[0].position,span=samples.at(-1).position-origin;
 const x=samples.map(sample=>sample.position-origin-span/2);
 const y=samples.map(sample=>sample.contrast);
 const one=x.map(()=>1);
 const baseline=qrFit([one,x],y);
 if(!baseline||baseline.sse/y.length<.000025)throw Error('Insufficient contrast modulation');

 let maxGap=0;
 for(let i=1;i<x.length;i++){
  const gap=x[i]-x[i-1];
  if(gap<=0)throw Error('Contrast observations must have increasing positions');
  maxGap=Math.max(maxGap,gap);
 }
 const low=2/span,high=.45/maxGap;
 if(high<=low)throw Error('Insufficient scan coverage');

 function cost(frequency){
  const phase=x.map(p=>2*Math.PI*frequency*p);
  return qrFit([one,x,phase.map(Math.cos),phase.map(Math.sin)],y)?.sse??Infinity;
 }
 // Sample the frequency interval before refining, to avoid a local alias.
 const steps=Math.max(96,Math.ceil((high-low)*span*24));
 const step=(high-low)/steps;
 let best=low,error=cost(low);
 for(let i=1;i<=steps;i++){
  const frequency=low+i*step,current=cost(frequency);
  if(current<error){best=frequency;error=current;}
 }
 const frequency=goldenMinimum(cost,Math.max(low,best-step),Math.min(high,best+step));
 const explained=1-cost(frequency)/baseline.sse;
 if(explained<.9)throw Error('No well-resolved visibility period');
 const period=1/frequency;
 return {period,delta:separation(centerNm,period),explained};
}
