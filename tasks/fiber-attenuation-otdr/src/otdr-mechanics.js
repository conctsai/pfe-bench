import {THREE} from '../shared/stage.js';

export const MANDREL_LEAD_RADIUS_MM=.6;
export const mandrelLeadPoints=r=>[
 [[29,-95,75],[-62,-50,90],[-r-9,0,62.6],[-r-1,0,62.6]],
 [[99,-33,75],[99,-10,98],[67,25,92],[r+9,0,62.6],[r+1,0,62.6]]
];

const corner=(a,b)=>Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0);
function boxDistance(p,center,size) {
 const d=[p.x,p.y,p.z].map((x,i)=>Math.abs(x-center[i])-size[i]/2);
 return Math.hypot(...d.map(x=>Math.max(x,0)))+Math.min(Math.max(...d),0);
}
function obstacleDistance(p,r) {
 const rho=Math.hypot(p.x,p.y);
 let d=Math.min(
  corner(rho-r+.8,Math.abs(p.z-43.5)-23.5),
  corner(Math.max(r+1.8-rho,rho-r-4),Math.abs(p.z-69)-1),
  corner(Math.max(105-rho,rho-114),Math.abs(p.z-83)-1.5),
  boxDistance(p,[-88,0,49],[10,116,69]),
  boxDistance(p,[88,0,49],[10,116,69]),
  boxDistance(p,[0,-49,26],[155,5,5])
 );
 for(const a of [0,2*Math.PI/3,4*Math.PI/3]){
  const q={x:p.x*Math.cos(a)+p.y*Math.sin(a),y:-p.x*Math.sin(a)+p.y*Math.cos(a),z:p.z};
  d=Math.min(d,boxDistance(q,[75,0,83],[70,7,3]));
 }
 return d;
}

export function mandrelLeadClearance(geometry,r) {
 const {path,tubularSegments,radius}=geometry.parameters;
 let clearance=Infinity;
 const p=new THREE.Vector3();
 // Tube triangles lie inside the radius envelope around each centerline chord.
 // The half-sample spacing gives a conservative distance bound between samples.
 for(let i=0;i<tubularSegments;i++){
  const a=path.getPointAt(i/tubularSegments),b=path.getPointAt((i+1)/tubularSegments);
  const length=a.distanceTo(b),n=Math.max(1,Math.ceil(length/.1));
  for(let j=0;j<=n;j++){
   p.lerpVectors(a,b,j/n);
   clearance=Math.min(clearance,obstacleDistance(p,r)-radius-length/(2*n));
  }
 }
 return clearance;
}
