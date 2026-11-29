const wrap=(x,period)=>((x%period)+period)%period;
const round=(x,n)=>Number(x.toFixed(n));
const radians=x=>x*Math.PI/180;

// e0 = +Y and e1 = -Z. Each mode is a Jones field in the stage's (+Y,+Z)
// components. Their incoherent powers sum to 1.
export function coherencyModes([s1,s2,s3]) {
  const det=Math.max(0,1-s1*s1-s2*s2-s3*s3)/4;
  if(s1>=0){
    const a=Math.sqrt((1+s1)/2);
    return [[[a,0],[-s2/(2*a),-s3/(2*a)]],[[0,0],[Math.sqrt(det)/a,0]]];
  }
  const b=Math.sqrt((1-s1)/2);
  return [[[-s2/(2*b),s3/(2*b)],[b,0]],[[Math.sqrt(det)/b,0],[0,0]]];
}

export function stokesCertificate(s) {
  return {
    retardance:round(s.delta,2),
    analyzerZero:round(wrap(-s.offsets.analyzer,180),2)%180,
    plateZero:round(wrap(-s.offsets.waveplate,180),2)%180,
    extinction:Math.round(s.extinction.analyzer),
  };
}

// Opposite analyzer readings share a power sum; the ratio cancels source
// intensity and, when inserted, the retarder transmission.
export function inferStokes({dark,direct,plus,minus},certificate) {
  const k=(certificate.extinction-1)/(certificate.extinction+1);
  const sine=Math.sin(radians(certificate.retardance));
  function difference(a,b) {
    const sum=a+b-2*dark;
    if(!(sum>0.01)||!(k>0))throw Error('Invalid analyzer pair or dark level');
    return (a-b)/(sum*k);
  }
  if(Math.abs(sine)<.3)throw Error('Retarder has inadequate circular sensitivity');
  const s1=difference(direct[0],direct[2]),s2=difference(direct[1],direct[3]);
  const qPlus=difference(...plus),qMinus=difference(...minus);
  const s3=(qPlus-qMinus)/(2*sine);
  if(![s1,s2,s3].every(Number.isFinite))throw Error('Invalid Stokes estimates');
  return {s1,s2,s3,degree:Math.hypot(s1,s2,s3),qPlus,qMinus};
}
