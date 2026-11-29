// Ideal equidistant angular lens. No specimen, trajectory, RNG or e inputs.
// Pinhole coordinates in the same focal pixel units are a ray representation.
export function distortRay(u,v,optics) {
 const {focalPX:f,centerUPX:cx,centerVPX:cy}=optics;
 const x=(u-cx)/f,y=(v-cy)/f,r=Math.hypot(x,y);
 const s=r?Math.atan(r)/r:1;
 return {u:cx+f*x*s,v:cy+f*y*s};
}
export function rectifyPixel(u,v,optics) {
 const {focalPX:f,centerUPX:cx,centerVPX:cy}=optics;
 const x=(u-cx)/f,y=(v-cy)/f,r=Math.hypot(x,y);
 if(r>=Math.PI/2)throw Error('Pixel ray is outside the forward hemisphere');
 const s=r?Math.tan(r)/r:1;
 return {u:cx+f*x*s,v:cy+f*y*s};
}
// Human/reference inversion: only printed raw standards and manually acquired
// pixels. Return physical X after angular and planar calibration, not a device
// readout. No access to camera poses, hidden dimensions, target or frame arrays.
export function calibratedPosition(certificate,optics) {
 const p=certificate.map(k=>({...k,...rectifyPixel(k.uPX,k.vPX,optics)}));
 const[left,zero,right]=p;
 if(zero.xMM!==0||left.xMM!==-right.xMM)throw Error('Symmetric raw plane standards required');
 const L=right.xMM,dp=right.u-zero.u,dm=left.u-zero.u;
 const b=(dp+dm)/(L*(dp-dm)),a=dp*(1-b*L)/L;
 return {a,b,origin:zero.u,x:(u,v)=>{
  const q=rectifyPixel(u,v,optics).u-zero.u;return q/(a+b*q);
 }};
}
