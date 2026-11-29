import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {WINDOW} from './window-optics.js';
import {FIELD,visibleProfile,greenAt} from './readout.js';
import {meterView,stageView,chipView,alignmentView,comparatorView,comparisonView} from './render.js';

// Only native displayed pixels, at deliberately conservative pixel reading
// resolution. No optical angle, specimen ID or pose is supplied by the world.
export function inspectProfile(profile) {
 const {values,firstPixel,binWidth,width}=profile;
 const lo=Math.min(...values),hi=Math.max(...values),peaks=[];
 const threshold=lo+.35*(hi-lo);
 if(hi-lo>=6)for(let i=0;i<values.length;) {
  if(values[i]<=threshold){i++;continue;}
  let weight=0,moment=0;
  while(i<values.length && values[i]>threshold) {
   const w=values[i]-lo;weight+=w;moment+=(firstPixel+(i+.5)*binWidth)*w;i++;
  }
  const x=nearest(moment/weight,2);
  if(x>=45 && x<=width-45)peaks.push(x);
 }
 return {contrast:hi-lo,light:values.reduce((a,b)=>a+b,0),peaks};
}
export function imageOrientation(raster) {
 let xx=0,xy=0,yy=0;
 for(let y=4;y<raster.height-4;y+=2)for(let x=4;x<raster.width-4;x+=2) {
  const gx=greenAt(raster,x+1,y)-greenAt(raster,x-1,y);
  const gy=greenAt(raster,x,y+1)-greenAt(raster,x,y-1);
  xx+=gx*gx;xy+=gx*gy;yy+=gy*gy;
 }
 if(xx+yy<1000)throw Error('No resolved line orientation');
 return nearest(.5*Math.atan2(-2*xy,xx-yy)*180/Math.PI,.5);
}
export function fiducialPixel(raster) {
 // Separate actual red image components. At the deliberately unclipped large
 // excursions used below, the innermost transmitted image is the primary.
 // No hidden ray, transmission-order label or pose enters this extraction.
 const W=raster.width,H=raster.height,p=raster.pixels;
 const weights=new Uint16Array(W*H),mask=new Uint8Array(W*H),components=[];
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++) {
  const j=y*W+x,i=4*j,w=Math.max(0,p[i]-p[i+1]+FIELD.background[1]-FIELD.background[0]);
  if(w>=8){weights[j]=w;mask[j]=1;}
 }
 for(let start=0;start<mask.length;start++) {
  if(!mask[start])continue;
  const queue=[start];mask[start]=0;let mass=0,mx=0,my=0,count=0;
  for(let k=0;k<queue.length;k++) {
   const j=queue[k],x=j%W,y=Math.floor(j/W),w=weights[j];
   mass+=w;mx+=(x+.5)*w;my+=(y+.5)*w;count++;
   for(const d of [-W-1,-W,-W+1,-1,1,W-1,W,W+1])if(mask[j+d]){mask[j+d]=0;queue.push(j+d);}
  }
  if(count>=4&&mass>=100)components.push({x:mx/mass,y:my/mass});
 }
 if(!components.length)throw Error('No complete reference image is visible');
 components.sort((a,b)=>Math.hypot(a.x-W/2,a.y-H/2)-Math.hypot(b.x-W/2,b.y-H/2));
 return {x:nearest(components[0].x,2),y:nearest(components[0].y,2)};
}

// Inversion of the visibly specified skew comparator, not hidden optics.
function calibratedCoordinates(height) {
 const t=Math.asin(height/G.comparatorArmMM),a=G.comparatorBeamAxisDeg*Math.PI/180;
 const d=2*(t-G.comparatorDatumDeg*Math.PI/180),s=Math.sin(a),c=Math.cos(a);
 const den=c*c+s*s*Math.cos(d),x=s*Math.sin(d)/den,y=s*c*(Math.cos(d)-1)/den;
 // Primary intercept after both faces of the visibly specified window.
 const ci=1/Math.hypot(x,y,1),cg=Math.sqrt(1-(1-ci*ci)/WINDOW.index**2);
 const f=(WINDOW.detectorMM-WINDOW.thicknessMM+WINDOW.thicknessMM*ci/(WINDOW.index*cg))/WINDOW.detectorMM;
 return {x:x*f,y:y*f};
}

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,front}=referenceTools(state,renderer,view);
 const image=()=>renderer.readImage();
 const profile=()=>inspectProfile(visibleProfile(image()));
 const encoder=()=>Number(renderer.readEncoder());
 let commandedDistance=null,commandedPan=null;
 function* distance(value) {
  if(commandedDistance!==value)yield camera.hit('focus','turn',(value-commandedDistance)/G.focusPitch);
  commandedDistance=value;
 }
 function* pan(value) {
  while(Math.abs(value-commandedPan)>1e-9) {
   const turns=Math.max(-20,Math.min(20,(value-commandedPan)/G.panPitch));
   yield camera.hit('pan','turn',turns);commandedPan+=turns*G.panPitch;
  }
  commandedPan=value;
 }
 function* photo(name,caption,pose) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* toView(pose) {
  yield front();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','Microscope, Rotatable Micro Scale, and Mirror Angle Comparator',false);
  yield* photo('stage','Micro-scale division and control of lateral movement, orientation, and inclination',stageView());
  yield* photo('chip','Transparent slide aperture and tiltable stage micrometer',chipView());
  yield front();
  yield* photo('comparator','Sine arm, optical window, receiving plane, and encoder calibration',comparatorView());
  yield front();
  if(!state.power)yield camera.hit('power','press'); // visible lamp indicator
  yield* photo('initial-field','Comparison of Field of View with Receiver after Lighting Activation',comparisonView());
  yield* toView(alignmentView());
  yield camera.hit('scan','turn',-20); // move the spot away from the central row
  yield camera.hit('tilt','turn',-20);
  yield camera.hit('tilt','turn',-G.tiltMin/G.tiltPitch); // labelled symmetric tilt stroke
  yield camera.hit('focus','turn',-20);commandedDistance=G.distanceMin;
  yield camera.hit('pan','turn',-20);yield camera.hit('pan','turn',-10);commandedPan=G.panMin;
  yield* distance((G.distanceMin+G.distanceMax)/2);
  let bestPan=commandedPan,bestLight=-1;
  for(let i=0;i<=12;i++) {
   const x=G.panMin+(G.panMax-G.panMin)*i/12;yield* pan(x);
   const {light}=profile();
   if(light>bestLight||(light===bestLight&&Math.abs(x)<Math.abs(bestPan))) {bestLight=light;bestPan=x;}
  }
  if(bestLight<=0)throw Error('No specimen found in transverse scan');
  yield* pan(bestPan);
  let bestDistance=commandedDistance,bestContrast=-1;
  const examine=()=>{const {contrast}=profile();if(contrast>bestContrast){bestContrast=contrast;bestDistance=commandedDistance;}};
  for(let d=G.distanceMin;d<=G.distanceMax;d+=1){yield* distance(d);examine();}
  const coarse=bestDistance;bestContrast=-1;
  for(let i=-10;i<=10;i++) {
   yield* distance(nearest(Math.max(G.distanceMin,Math.min(G.distanceMax,coarse+.05*i)),.05));examine();
  }
  yield* distance(bestDistance);
  yield* photo('clocked','Focused physical micro-scale image and its orientation',meterView());
  for(let i=0;i<3;i++) {
   const tilt=imageOrientation(image());
   if(Math.abs(tilt)<=.5)break;
   yield* toView(alignmentView());
   yield camera.hit('azimuth','turn',-tilt/G.azimuthPitch);
   yield* photo('aligned','Azimuthal Microscale Marking',meterView());
  }
  const residual=imageOrientation(image()),specimen=profile(),peaks=specimen.peaks;
  if(peaks.length<6)throw Error('Too few complete specimen intervals');
  const intervals=peaks.length-1,span=peaks.at(-1)-peaks[0],mean=span/intervals;
  if(span<450 || peaks.slice(1).some((p,i)=>Math.abs(p-peaks[i]-mean)>.12*mean))
   throw Error('Ambiguous visible specimen count');

  yield* toView(comparisonView());
  yield camera.hit('scan','turn',20);
  yield camera.hit('datum','press');
  yield camera.hit('scan','turn',-20);
  yield* photo('datum','Incremental encoder reading when the stop contact is engaged and the reference plaque',comparatorView());
  const datumReading=encoder(),origin=datumReading-G.datumHeightMM;
  yield* toView(comparisonView());
  yield camera.hit('datum','press');
  yield camera.hit('scan','turn',-20); // large excursion; primary clear of the physical stop
  yield* photo('fiducial-a','First Receiving State: Red Reference Image and Displacement Reading',comparisonView());
  const r1=encoder(),p1=fiducialPixel(image());
  yield camera.hit('scan','turn',20);
  yield* photo('fiducial-b','Second Receiving State: Red Reference Image and Displacement Reading',comparisonView());
  const r2=encoder(),p2=fiducialPixel(image());
  const h1=r1-origin,h2=r2-origin;
  const q1=calibratedCoordinates(h1),q2=calibratedCoordinates(h2);
  const angularSpan=Math.hypot(q2.x-q1.x,q2.y-q1.y);
  const pixelSpan=Math.hypot(p2.x-p1.x,p2.y-p1.y);
  if(pixelSpan<200)throw Error('Fiducial calibration baseline is too short');
  const M=angularSpan/pixelSpan*span*Math.cos(residual*Math.PI/180)*G.referenceMM/(intervals*G.samplePitchMM);
  summary.readings.push({datumReadingMM:datumReading,r1MM:r1,r2MM:r2,
   fiducialPixels:[p1,p2],specimenPixels:[peaks[0],peaks.at(-1)],intervals,
   residualOrientationDeg:residual,pixelInterpolation:2});
  note('result','Comparing the Field of View and the Current Reading of the Encoder',true,5.5);
  yield {action:'answer',M};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
