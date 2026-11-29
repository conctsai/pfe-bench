import {G} from './geometry.js';
import {nativeScan, round} from './physics.js';
import {beamHeightMM} from './ray-optics.js';
import {cameraFor, project, THREE} from '../shared/stage.js';

export function nativeValue(state, channel) {
 if(channel==='scan') return state.variant==='micrometer'
  ? {variant:'micrometer',...nativeScan(state.scanMM)}
  : {variant:'encoder',scanMM:round(state.scanMM,2),display:state.scanMM.toFixed(2)};
 if(channel==='slit') return {slitMM:round(state.slitMM,3),display:state.slitMM.toFixed(3)};
 if(channel==='height') return {heightMM:round(state.heightMM,2),display:state.heightMM.toFixed(2)};
 if(channel==='beam') return state.power && Math.abs(beamHeightMM(state))<=9.5
  ? {beamMM:round(beamHeightMM(state),1)} : null;
 if(channel==='detector') return state.power
  ? {signalMV:round(state.signalMV,1),display:state.signalMV.toFixed(1),tauS:G.detectorTauS}
  : {signalMV:null,display:'OFF',tauS:G.detectorTauS};
 if(channel==='status') return {source:state.source,power:state.power,display:state.source==='reference'?'Hg':'UNK'};
 if(channel==='standards') return {wavelengthsNM:G.hgLines.map(line=>line.lambdaNM)};
 throw Error('Unknown native channel');
}

const region=(center,size,minPixels,extra={})=>({center,size,minPixels,...extra});
const incoming=G.slits.entrance, front=incoming.beam.map(x=>-x);
const beamPlane=incoming.center.map((x,i)=>x+1.55*front[i]);
const regions={
 micrometer:[region([415,-157,87.9],[96,96],[340,310]),region([548,-144,78.4],[83,83],[210,180])],
 encoder:[region([547,-139,75.2],[99,34],[180,45])],
 slit:[region([645,-205,75.2],[81,24],[130,30])],
 height:[region(G.launch.readout,[84,22],[190,35])],
 beam:[region(beamPlane,[17,19],[400,220],{
  u:incoming.across,v:[0,0,1],normal:front,tolerance:.08})],
 detector:[region([833,-153,75.9],[226,102],[400,150])],
 status:[region([290,-83,75.2],[62,23],[55,15]),region([290,-181,81.5],[30,20],[24,14])],
 standards:[region([1003,171,3.15],[201,133],[500,300])],
};

export function createNativeReader(stage,lastPresentation) {
 function visible(r,v,beamMM) {
  const center=r.center, [w,h]=r.size, u=r.u??[1,0,0], up=r.v??[0,1,0];
  const normal=r.normal??[0,0,1];
  const at=(x,y)=>center.map((p,i)=>p+x*u[i]+y*up[i]);
  const points=[center,...[-1,1].flatMap(a=>[-1,1].map(b=>at(a*w/2,b*h/2)))];
  if(beamMM!==undefined) points.push(at(-1,beamMM),at(1,beamMM),at(6.5,beamMM));
  const pixels=points.map(p=>project(v,p));
  if(pixels.some(p=>p.x<.005||p.x>.995||p.y<.005||p.y>.995)) return false;
  const width=1280*(Math.max(...pixels.map(p=>p.x))-Math.min(...pixels.map(p=>p.x)));
  const height=720*(Math.max(...pixels.map(p=>p.y))-Math.min(...pixels.map(p=>p.y)));
  if(width<r.minPixels[0]||height<r.minPixels[1]) return false;
  const camera=cameraFor(v), sight=camera.position.clone().sub(new THREE.Vector3(...center));
  if(sight.dot(new THREE.Vector3(...normal))<=0) return false;
  for(let i=0;i<points.length;i++) {
   const ray=new THREE.Raycaster();
   ray.setFromCamera(new THREE.Vector2(2*pixels[i].x-1,1-2*pixels[i].y),camera);
   const hits=ray.intersectObject(stage.root,true).filter(hit=>{
    for(let o=hit.object;o;o=o.parent) if(!o.visible||o.userData.ignoreRay) return false;
    return true;
   });
   const distance=camera.position.distanceTo(new THREE.Vector3(...points[i]));
   if(hits.length&&hits[0].distance<distance-(r.tolerance??4)) return false;
  }
  return true;
 }
 return channel=>{
  if(!['scan','slit','detector','status','standards','height','beam'].includes(channel))
   throw Error('Request one named visible channel; no unscoped snapshot or clock is available');
  const frame=lastPresentation(); if(!frame||frame.values[channel]===null) return null;
  const key=channel==='scan'?frame.values.scan.variant:channel;
  if(!regions[key].every(r=>visible(r,frame.view,channel==='beam'?frame.values.beam.beamMM:undefined))) return null;
  const value=structuredClone(frame.values[channel]);
  if(value.wavelengthsNM) Object.freeze(value.wavelengthsNM);
  return Object.freeze(value);
 };
}
