import {cameraFor,THREE} from '../shared/stage.js';
import {NATIVE_PANELS} from './design-geometry.js';

// Reference-only metrology facade, not a new agent control or observation tool.
// It presents a conservative subset of what is actually readable in the image.
// Neither a view change nor acquisition/time advancement happens in this code.
export function nativePanelVisible(view,renderer,name){
 const panel=NATIVE_PANELS[name];
 if(!panel||typeof renderer.hit!=='function')return false;
 const camera=cameraFor(view),[x,y,z]=panel.position,[w,h]=panel.size;
 const dx=camera.position.x-x,dy=y-camera.position.y,dz=camera.position.z-z;
 // Ink is on the -Y face. Reject the back and severe foreshortening.
 if(dy/Math.hypot(dx,dy,dz)<.85)return false;
 const point=(u,v)=>new THREE.Vector3(x+u*w,y,z+v*h).project(camera);
 const corners=[point(-.5,-.5),point(-.5,.5),point(.5,-.5),point(.5,.5)];
 if(corners.some(p=>p.z<=-1||p.z>=1||Math.abs(p.x)>.99||Math.abs(p.y)>.99))return false;
 const edge=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const pixelHeight=360*Math.min(edge(corners[0],corners[1]),edge(corners[2],corners[3]));
 // Always evaluate at the agent's 1280x720 view, even if an author recorder
 // uses a larger canvas. Minimum native numeral height is twelve pixels.
 if(pixelHeight*panel.readFont/panel.texture[1]<12)return false;
 for(const [u,v] of [[0,0],[-.4,-.4],[-.4,.4],[.4,-.4],[.4,.4]]){
  const p=point(u,v),hit=renderer.hit((p.x+1)/2,(1-p.y)/2);
  // The actual nearest surface must be the printed face, not an obstruction.
  // Headless tests omit texture planes: the supporting face is 0.2 mm behind.
  if(!hit?.point||Math.abs(hit.point[1]-y)>.4)return false;
 }
 return true;
}

const fixed=(value,digits)=>Number(value.toFixed(digits));
const exposure=value=>fixed(value*1000,1)/1000;

export function createNativeReadings(readModel,getView,renderer){
 return function readNative(){
  const view=getView();
  const calibrationVisible=nativePanelVisible(view,renderer,'calibration');
  const monitorVisible=nativePanelVisible(view,renderer,'monitor');
  if(!calibrationVisible&&!monitorVisible)return {};
  const raw=readModel(),out={};
  if(calibrationVisible){
   const c=raw.calibration;
   // Only printed Q/D/A calibration enters the optical inverse. Geometry,
   // source properties and unpresented matrix/ADC state are not returned.
   const d=c.diattenuator;
   out.calibration={plateZero:fixed(c.plateZero,2),retardance:fixed(c.retardance,2),
    analyzerAxis:fixed(c.analyzerAxis,2),extinction:c.extinction,
    diattenuator:{parallel:fixed(d.parallel,3),perpendicular:fixed(d.perpendicular,3),
     axisOffset:fixed(d.axisOffset,2),phase:fixed(d.phase,2)},
    field:{gradient:fixed(c.field.gradient,2)},
    pupil:{width:fixed(c.pupil.width,3),cells:c.pupil.cells,magnification:c.pupil.magnification},
    beam:{u:fixed(c.beam.u,3),v:fixed(c.beam.v,3),waist:fixed(c.beam.waist,3),radius:fixed(c.beam.radius,3)},
    detector:{bias:c.detector.bias,slope:c.detector.slope,referenceEnergyNJ:fixed(c.detector.referenceEnergyNJ,3)},
    source:{coefficient:fixed(c.source.coefficient,4),referenceTemperature:fixed(c.source.referenceTemperature,1)}};
  }
  if(monitorVisible){
   Object.assign(out,{power:!!raw.power,running:!!raw.running,
    encoder:fixed(raw.encoder,2),omega:fixed(raw.omega,2),jog:fixed(raw.jog,2),
    speed:fixed(raw.speed,1),exposure:exposure(raw.exposure),frame:null});
   if(raw.frame){
    const f=raw.frame;
    out.frame={endAngle:fixed(f.endAngle,2),travel:fixed(f.travel,2),
     exposure:exposure(f.exposure),rateOpen:fixed(f.rateOpen,1),rateClose:fixed(f.rateClose,1),
     code:Math.round(f.code),mode:f.mode,u:fixed(f.u,3),v:fixed(f.v,3),
     temperature:fixed(f.temperature,1),overload:!!f.overload};
   }
  }
  // Deliberately no time, id, adcSum, pixels, source fields or stored history.
  // Past readings must have been acquired while presented, then remembered
  // by the observer; an unseen log is not a second measurement channel.
  return out;
 };
}
