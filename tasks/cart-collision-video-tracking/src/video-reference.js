import {referenceCamera} from '../shared/bench-reference.js';
import {VIDEO, DISPLAY, VIDEO_CLOSEUPS} from './video-geometry.js';
import {findFiducial} from './video-image-reader.js';
import {reduceBrakedVideo} from './video-reduction.js';
import {reduceByRecoil} from './video-arithmetic.js';
import {calibratedPosition} from './video-optics.js';

// Acquisition times only. Every coordinate comes from the current public
// main-view raster and the resulting manual cursor, never a stored pose.
const FRAMES = [12,18,24,30,33,39,45,51,57,63,69].map((frame,i)=>
  ({frame,name:i<4?`before${i+1}`:`after${i-3}`}));
function coordinateMap(certificate,optics) {
 return calibratedPosition(certificate,optics);
}
export function createVideoPolicy(state,renderer,view,read) {
 const camera=referenceCamera(renderer,view);
 const summary={chapters:[],readings:[],points:[],visualAcquisitions:[]};
 state.referenceSummary=summary;state.referenceChapters=summary.chapters;
 const note=(name,caption,after=true,duration=3.5)=>summary.chapters.push(
   {name,caption,step:state.action_index+Number(after),duration});
 function visiblePoint(cart) {
  const corners=[[0,DISPLAY.cropTop],[VIDEO.sensorWidth-1,DISPLAY.cropTop],
   [0,DISPLAY.cropTop+DISPLAY.cropHeight],[VIDEO.sensorWidth-1,DISPLAY.cropTop+DISPLAY.cropHeight]]
   .map(([u,v])=>renderer.imagePoint(u,v,view()));
  const region={left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
   top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
  const point=findFiducial(renderer.observePixels(),region,cart);
  summary.visualAcquisitions.push({cart,frame:read().frame,...point});
  return {action:'press',x:point.x,y:point.y};
 }
 function* seek(index) {
  for(let n=0;read().frame!==index;n++) {
   if(n===3)throw Error('Frame control did not reach the requested frame');
   yield camera.hit('frame','turn',(index-read().frame)/VIDEO.framesPerTurn);
  }
 }
 function* measure(chosen,map) {
  yield* seek(chosen.frame);
  if(read().mode!=='review')throw Error('Stop recording before digitizing');
  const sample={frame:read().frame,t:read().timeS};
  for(const cart of ['A','B']) {
   yield visiblePoint(cart);
   const r=read();if(r.frame!==sample.frame)throw Error('Frame changed during acquisition');
   sample['u'+cart]=r.cursorUPX;sample['v'+cart]=r.cursorVPX;
   sample['x'+cart]=map.x(r.cursorUPX,r.cursorVPX);
   summary.points.push({cart,frame:r.frame,timeS:r.timeS,uPX:r.cursorUPX,vPX:r.cursorVPX});
   note(chosen.name+cart,`Replaying frame ${r.frame}, t=${r.timeS.toFixed(3)} s; at the center of ${cart}, manual cursor U=${r.cursorUPX} px, V=${r.cursorVPX} px.`,false);
  }
  summary.readings.push(sample);return sample;
 }
 function* actions() {
  note('overview','Wide-angle equidistant lens, same height scale, shaft wheeled cart and non-contact magnetic damping component',false);
  const cv=VIDEO_CLOSEUPS.camera;
  note('camera-optics','Side-mounted EQ CAM nameplate and lens; the lens is an equidistant angular projection.');
  yield camera.lookAt(cv.target,cv.horizontal,cv.vertical,cv.zoom);
  yield {action:'front'};
  note('journal-view','Close-up view of the wheel hub, fixed shaft, and bracket; the rotating component retains an axial gap.');
  yield {action:'look',focus_x:.318,focus_y:.666,horizontal:57,vertical:-10,zoom:6.6666666667};
  yield {action:'front'};
  note('brake-A','The MAG BRAKE mark on the small car, the bracket that spans the conductor, and the non-contact magnetic pole');
  yield {action:'look',focus_x:.309,focus_y:.625,horizontal:-38,vertical:35,zoom:6.6666666667};
  yield {action:'front'};
  note('brake-B','The MAG BRAKE mark on the B car, the bracket that spans the conductor, and the non-contact magnetic pole');
  yield {action:'look',focus_x:.505,focus_y:.642,horizontal:-38,vertical:35,zoom:6.6666666667};
  yield {action:'front'};
  yield camera.hit('spring','turn',20);
  note('preload','The launcher has reached the 75 mm travel stop. The carts remain in place.',false);
  yield camera.hit('record','press');yield camera.hit('launch','press');
  note('motion','The controlled clock advances by two seconds for actual movement; real-time clicking at the moment of collision is not required.');
  yield {action:'wait',seconds:2};yield camera.hit('record','press');
  const close=VIDEO_CLOSEUPS.recorder;
  note('playback','On the recorder, check the magnetic damping calibration above and the X:(U,V) row calibration and equidistant-lens f/U0/V0 data below. The cursor stays fixed as the cart moves.');
  yield camera.lookAt(close.target,close.horizontal,close.vertical,close.zoom);
  const certificate=read().calibration,optics=read().opticalCalibration;
  const map=coordinateMap(certificate,optics),brakeCalibration=read().brakeCalibration;
  summary.calibration={certificate,optics,a:map.a,b:map.b,origin:map.origin,brakeCalibration};
  yield* seek(31);note('contact-before','Frame 31: Two vehicles are still approaching each other; time elapsed: 0.620 seconds.',false);
  yield* seek(32);note('contact-after','Frame 32: The two vehicles have separated; time elapsed 0.640 seconds.',false);
  const samples=[];for(const chosen of FRAMES)samples.push(yield* measure(chosen,map));
  const before=samples.slice(0,4),after=samples.slice(4),b0=before.reduce((s,p)=>s+p.xB,0)/before.length;
  if(before.some(p=>Math.abs(p.xB-b0)>1.5))throw Error('B was not observed stationary');
  const result=reduceBrakedVideo(before,after,brakeCalibration);
  const arithmetic=reduceByRecoil(before,after,brakeCalibration);
  if(!(result.uA>0&&result.vA<0&&result.vB>0&&result.lastVelocitiesMMPS[0]<0&&result.lastVelocitiesMMPS[1]>0))
   throw Error('Samples do not remain on free moving branches');
  if(result.maxFitResidualMM>1.5||Math.abs(arithmetic.e-result.e)>.03)
   throw Error('Independent measured-trajectory reductions disagree');
  summary.calculation={...result,calculatorCrossCheck:arithmetic,velocityUnit:'m/s'};
  note('result','The image is still in frame 69; the results are calculated separately based on the selected position, frame clock, and printing calibration.',true,5.5);
  yield {action:'answer',e:result.e};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
