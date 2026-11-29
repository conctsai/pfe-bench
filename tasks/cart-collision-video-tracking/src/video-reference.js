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
   note(chosen.name+cart,`回放帧 ${r.frame}，t=${r.timeS.toFixed(3)} s；${cart} 圆心处手动游标 U=${r.cursorUPX} px、V=${r.cursorVPX} px`,false);
  }
  summary.readings.push(sample);return sample;
 }
 function* actions() {
  note('overview','广角等距镜头、同高标尺、轴套轮式小车与非接触磁阻尼组件',false);
  const cv=VIDEO_CLOSEUPS.camera;
  note('camera-optics','侧置 EQ CAM 铭牌与镜头；镜头为等距角度投影');
  yield camera.lookAt(cv.target,cv.horizontal,cv.vertical,cv.zoom);
  yield {action:'front'};
  note('journal-view','轮套、固定轴与支架近景；转动部件保留轴向间隙');
  yield {action:'look',focus_x:.318,focus_y:.666,horizontal:57,vertical:-10,zoom:6.6666666667};
  yield {action:'front'};
  note('brake-A','A 小车的 MAG BRAKE 标记、跨越导体的支架与非接触磁极');
  yield {action:'look',focus_x:.309,focus_y:.625,horizontal:-38,vertical:35,zoom:6.6666666667};
  yield {action:'front'};
  note('brake-B','B 小车的 MAG BRAKE 标记、跨越导体的支架与非接触磁极');
  yield {action:'look',focus_x:.505,focus_y:.642,horizontal:-38,vertical:35,zoom:6.6666666667};
  yield {action:'front'};
  yield camera.hit('spring','turn',20);
  note('preload','发射器达到原有 75 mm 行程端；未搬动车辆',false);
  yield camera.hit('record','press');yield camera.hit('launch','press');
  note('motion','受控时钟推进两秒实际运动；不要求实时点击碰撞瞬间');
  yield {action:'wait',seconds:2};yield camera.hit('record','press');
  const close=VIDEO_CLOSEUPS.recorder;
  note('playback','录像机近景：上方磁阻尼标定，下沿原始 X:(U,V) 行标定和等距镜头 f/U0/V0 铭牌；游标不跟车');
  yield camera.lookAt(close.target,close.horizontal,close.vertical,close.zoom);
  const certificate=read().calibration,optics=read().opticalCalibration;
  const map=coordinateMap(certificate,optics),brakeCalibration=read().brakeCalibration;
  summary.calibration={certificate,optics,a:map.a,b:map.b,origin:map.origin,brakeCalibration};
  yield* seek(31);note('contact-before','帧 31：两车仍在接近；时钟 0.620 s',false);
  yield* seek(32);note('contact-after','帧 32：两车已分离；时钟 0.640 s',false);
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
  note('result','画面仍为帧 69 的 B 游标；结果由所取位置、帧时钟和印刷标定另行计算',true,5.5);
  yield {action:'answer',e:result.e};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
