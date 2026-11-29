import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,pathView,launchView} from './geometry.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setRoute=n=>turnTo('route',n,()=>read().selector,6);
 const setAlign=(id,n)=>turnTo(id,n,()=>read()[id],G.alignmentPitch);
 const setDrive=n=>turnTo('drive',n,()=>read().driveDbm,G.drivePitchDb);
 function observe(kind) {
  const d=read();
  if(d.overload || !Number.isFinite(d.powerUw)) throw Error('Power meter out of range, unable to take measurements.');
  const r={kind,powerUw:d.powerUw,range:d.range,shortKm:d.shortKm,longKm:d.longKm,
   wavelengthNm:d.wavelengthNm,portMismatchDb:d.portMismatchDb};
  summary.readings.push(r);return r;
 }
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','Reversible truncation equivalence method: Keeping the light source and incident coupling constant, only long and short branches are selected.',false);
  yield* photo('calibration','Reading the wavelength on the screen and two calibration lengths; the additional loss difference in the branch circuit has been calibrated to zero.');
  const calibration=read(); // These same quantized values are on the meter LCD.
  yield front();
  if(calibration.source) yield camera.hit('source','press');
  if(calibration.range!=='200') yield camera.hit('range','press');
  yield* setRoute(0);
  if(!read().connected) yield camera.hit('connect','press');
  yield* photo('connection','Plug the common output plug into the power meter socket; use the same detector throughout the process.',pathView(state));
  yield front();
  yield wait(4);
  const dark=observe('dark reading');
  yield* photo('dark',`The light source is turned off, the selector is set to zero, and a dark bias of ${dark.powerUw.toFixed(2)} µW is recorded.`);
  yield front();
  yield* setAlign('alignX',0);yield* setAlign('alignY',0);yield* setDrive(-3);
  yield* setRoute(-1);yield camera.hit('source','press');yield wait(4);
  yield* photo('launch','The coupling plate is placed at the zero mark of the scale, using a safe incident power; no further adjustments to the light source or coupling are made thereafter.',launchView(state));
  yield front();
  const short=observe('Short segments');
  yield* photo('short',`Short segment of ${short.shortKm.toFixed(3)} km: Reading of ${short.powerUw.toFixed(2)} µW.`);
  yield front();yield* setRoute(1);yield wait(3.2);
  const long=observe('total length');
  yield* photo('long',`By simply rotating the selector, the total length of ${long.longKm.toFixed(3)} km: reading ${long.powerUw.toFixed(2)} µW.`);
  yield front();yield* setRoute(-1);yield wait(3.2);
  const repeat=observe('Short Segment Re-measurement');
  yield* photo('repeat',`Cut back to short segments, re-measure ${repeat.powerUw.toFixed(2)} µW, and verify that the incident conditions have not changed.`);
  if(Math.abs(repeat.powerUw-short.powerUw)>.05) throw Error('Inconsistency in short-term re-measurements');
  const shortNet=(short.powerUw+repeat.powerUw)/2-dark.powerUw;
  const longNet=long.powerUw-dark.powerUw;
  if(!(longNet>0 && shortNet>longNet)) throw Error('Insufficient effective optical power');
  const lossDb=10*Math.log10(shortNet/longNet)-calibration.portMismatchDb;
  const attenuation=lossDb/(calibration.longKm-calibration.shortKm);
  note('result',`Two readings were taken, first subtracting the dark bias, and then calculating the power ratio. The difference in loss is ${lossDb.toFixed(3)} dB, and the attenuation coefficient is ${attenuation.toFixed(3)} dB/km.`,true,6);
  yield {action:'answer',attenuation};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
