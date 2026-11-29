// Shared rigid transforms. No analytical measurement or answer-to-opening path.
export const rad=x=>x*Math.PI/180;
export const visual=x=>x;
export function quaternion(p) {
  const [a,b,c]=[p.pitch,p.yaw,p.roll].map(x=>rad(x)/2),[s1,s2,s3]=[a,b,c].map(Math.sin),[c1,c2,c3]=[a,b,c].map(Math.cos);
  return [s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3+s1*s2*c3,c1*c2*c3-s1*s2*s3];
}
export function axis(p) {const [x,y,z,w]=quaternion(p);return [2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];}
export function initialPose(params,seed) {
  // Paired instances start in the same pose.
  const family=seed===1002?1001:seed===1004?1003:seed;
  return {x:148+(family%5)*3,y:69,z:-90+visual(params.H)/2,pitch:0,yaw:0,roll:(family%12)*15};
}

