// Lens-only replacement for the old author-side virtual focus search. No
// cloned-state propagation and no specimen truth: every focus score below is
// measured on a texture which the unchanged legacy renderer already displayed.
import {referenceCamera} from '../shared/bench-reference.js';
import {opticalPlaneOffset} from './geometry.js';

export function besselImageReading(renderer,darkBackground=null){
 const canvas=renderer.objects.screen.opticalFace?.material.map?.image;
 if(!canvas?.getContext)throw Error('Bessel metrology requires the rendered F screen');
 const {width:w,height:h}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const value=new Float64Array(w*h),border=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i;value[k]=(.2126*pixels[4*k]+.7152*pixels[4*k+1]+.0722*pixels[4*k+2]);
  if(i<2||j<2||i>=w-2||j>=h-2)border.push(value[k]);
 }
 border.sort((a,b)=>a-b);const background=darkBackground??border[border.length>>1];
 if(darkBackground!==null&&border.some(v=>v>darkBackground+.5))return null;
 // Suppress the unchanged legacy renderer's 3.6-pixel ray splats before
 // measuring edge spread. Normalize contrast so a small bright defocused
 // target cannot beat a large, dim but resolved F.
 for(let pass=0;pass<2;pass++){
  const horizontal=new Float64Array(value.length),blurred=new Float64Array(value.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let d=-2;d<=2;d++)horizontal[y*w+x]+=value[y*w+Math.max(0,Math.min(w-1,x+d))]/5;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let d=-2;d<=2;d++)blurred[y*w+x]+=horizontal[Math.max(0,Math.min(h-1,y+d))*w+x]/5;
  value.set(blurred);
 }
 let squared=0,edge=0,energy=0,energySquared=0,rim=false;
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const k=j*w+i,v=Math.max(0,value[k]-background),dx=(value[k+1]-value[k-1])/2,dy=(value[k+w]-value[k-w])/2;
  squared+=dx*dx+dy*dy;edge+=Math.hypot(dx,dy);energy+=v;energySquared+=v*v;
  if(v>5&&(i<3||j<3||i>=w-3||j>=h-3))rim=true;
 }
 // Average edge steepness (not raw optical spotMetrics). Reject a cropped F,
 // rather than treating a hard screen boundary as a sharp optical image.
 return energy>1000&&edge>1&&!rim?{sharpness:squared/edge/(energySquared/energy),energy,background}:darkBackground===null?{background}:null;
}
export function createBesselPolicy(s,renderer,getView){
 const camera=referenceCamera(renderer,getView),summary={chapters:[{name:'bessel-setup',caption:'On the Bessel optical bench, keep the object and screen fixed. Record a dark frame, then find the two lens positions that give sharp inverted images.',step:0,duration:4}],readings:[],measurements:[]};
 s.referenceSummary=summary;let dark=null;
 const cursor=id=>Math.round((s.devices[id].x+opticalPlaneOffset(s,id))*10)/10;
 const front=()=>({action:'front'});
 function* move(position,release=true){
  if(s.held!=='lens')yield camera.hit('lens','pick');
  for(let i=0;i<10;i++){
   const remaining=position-cursor('lens');if(Math.abs(remaining)<.05)break;
   yield {action:'move',right:Math.max(-240,Math.min(240,remaining)),down:0,lift:0,frame:'world'};
  }
  if(Math.abs(position-cursor('lens'))>.05)throw Error('Legacy carrier blocked');
  if(release)yield {action:'release'};
 }
 function* scan(lo,hi,step){
  let best=null,viewSet=false;
  for(let p=lo;p<=hi+.001;p+=step){
   yield* move(Math.round(p*10)/10,false);
   if(!viewSet){
    yield camera.lookAt([cursor('screen'),s.devices.screen.y,s.devices.screen.z],-70,0,10);viewSet=true;
   }
   const image=besselImageReading(renderer,dark),row={step:s.action_index,position:cursor('lens'),...(image??{rejected:true})};
   summary.readings.push(row);
   if(image&&(!best||row.sharpness>best.sharpness))best=row;
  }
  yield {action:'release'};yield front();
  if(!best)throw Error('No complete illuminated F in observed scan');return best.position;
 }
 function* inspectCursor(id){
  yield front();yield camera.lookAt([cursor(id),-47,26.65],0,68,7);yield {action:'wait',seconds:.5};yield front();
 }
 function* run(){
  for(const d of Object.values(s.devices))for(const [name,amount]of [['lock',-d.lock],['lateral',-d.y],['height',(110-d.z)/(s.instrument.mount==='fine'?2:5)]]){
   let turns=amount;
   while(Math.abs(turns)>1e-8){const t=Math.max(-20,Math.min(20,turns));yield camera.hit(d.id+':'+name,'turn',t);turns-=t;}
  }
  if(s.power)yield camera.hit('source:power','press');
  yield camera.lookAt([cursor('screen'),s.devices.screen.y,s.devices.screen.z],-70,0,10);
  dark=besselImageReading(renderer).background;summary.darkBackground=dark;
  yield front();yield camera.hit('source:power','press');
  const O=cursor('source'),S=cursor('screen'),middle=(O+S)/2;
  for(const [lo,hi]of [[O+100,middle-30],[middle+30,S-100]]){
   let best=yield* scan(lo,hi,45);
   best=yield* scan(best-27,best+27,6);
   best=yield* scan(best-6,best+6,2);
   yield* move(best);summary.measurements.push(cursor('lens'));
   yield front();
   summary.chapters.push({name:'bessel-image-'+summary.measurements.length,caption:`Bessel method, focused position ${summary.measurements.length}. Read the inverted image and the lens index at ${cursor('lens').toFixed(1)} mm.`,step:s.action_index+1,duration:5});
   yield camera.lookAt([S,s.devices.screen.y,s.devices.screen.z],-90,0,8);
   yield {action:'wait',seconds:1};yield* inspectCursor('lens');
  }
  yield* inspectCursor('source');yield* inspectCursor('screen');
  const L=S-O,d=Math.abs(summary.measurements[1]-summary.measurements[0]);
  summary.method='legacy Bessel: unchanged full-aperture spherical lens and native rail; finite-image systematic budget retained';
  summary.L=L;summary.displacement=d;
  const f=Number(((L*L-d*d)/(4*L)).toFixed(2));
  summary.chapters.push({name:'bessel-answer',caption:`From the object–screen distance L = ${L.toFixed(1)} mm and lens displacement d = ${d.toFixed(1)} mm, submit a focal length of ${f.toFixed(2)} mm. Allow for the paraxial approximation with this full-aperture setup.`,step:s.action_index+1,duration:5});
  yield {action:'answer',f};
 }
 const iterator=run();return {next:()=>iterator.next().value??null};
}
