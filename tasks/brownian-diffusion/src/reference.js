import {referenceTools} from '../shared/bench-metrology.js';
import {G,screenView} from './geometry.js';
// These algorithms consume the same raster drawn in the microscope display.
// No trajectories, identifiers, specimen values, PSF or image model are read.
function bars(im) {
 const groups=[];let group=[];
 for(let x=40;x<470;x++) {
  let w=0;for(let y=110;y<150;y++)w+=Math.max(0,150-im.data[4*(y*im.width+x)+1]);
  if(w>100)group.push({x,w});else if(group.length){groups.push(group);group=[];}
 }
 if(group.length)groups.push(group);
 return groups.filter(g=>g.length>=2).map(g=>g.reduce((s,p)=>s+p.x*p.w,0)/g.reduce((s,p)=>s+p.w,0));
}
function centroids(im) {
 const W=im.width,H=im.height,seen=new Uint8Array(W*H),out=[];
 const weight=k=>Math.max(0,125-im.data[4*k+1]);
 for(let y=35;y<H-40;y++)for(let x=30;x<W-30;x++) {
  const start=y*W+x;if(seen[start]||weight(start)<=0)continue;
  const queue=[start];seen[start]=1;let sw=0,sx=0,sy=0,n=0;
  for(let i=0;i<queue.length;i++) {
   const k=queue[i],xx=k%W,yy=Math.floor(k/W),w=weight(k);sw+=w;sx+=(xx+.5)*w;sy+=(yy+.5)*w;n++;
   for(const j of [k-1,k+1,k-W,k+W])if(j>=0&&j<W*H&&!seen[j]&&weight(j)>0){seen[j]=1;queue.push(j);}
  }
  if(n>=3&&n<110&&sw>40)out.push([sx/sw,sy/sw]);
 }
 return out;
}
function moments(frames,lag) {
 const pairs=[];
 for(let i=lag;i<frames.length;i++) {
  const a=frames[i-lag],b=frames[i],used=new Set();
  for(const p of a) {
   let index=-1,distance=18*Math.sqrt(lag);
   for(let j=0;j<b.length;j++)if(!used.has(j)) {
    const d=Math.hypot(b[j][0]-p[0],b[j][1]-p[1]);if(d<distance){index=j;distance=d;}
   }
   if(index>=0){used.add(index);pairs.push([b[index][0]-p[0],b[index][1]-p[1]]);}
  }
 }
 if(pairs.length<600)throw Error('Insufficient manually linked raster observations');
 const mx=pairs.reduce((q,p)=>q+p[0],0)/pairs.length,my=pairs.reduce((q,p)=>q+p[1],0)/pairs.length;
 return {pairs:pairs.length,variance:pairs.reduce((q,p)=>q+(p[0]-mx)**2+(p[1]-my)**2,0)/pairs.length};
}
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const r=readDisplay();return {power:r.power,slide:r.slide,focusUm:r.focusUm,cursorA:r.cursorA,cursorB:r.cursorB,
   intervalS:r.intervalS,frame:r.frame,frameCount:r.frameCount,recording:r.recording,timeS:r.timeS};
 };
 const set=(id,key,x,pitch)=>turnTo(id,x,()=>read()[key],pitch);
 function* actions() {
  const p=screenView(state);yield camera.lookAt([p.target[0],-20,p.target[2]],0,82,2);
  if(!read().power)yield camera.hit('power','press');if(read().slide!=='calibration')yield camera.hit('slide','press');
  let best=0,bestContrast=-Infinity;
  const contrast=()=>{
   const im=renderer.opticalPixels();let sum=0;
   for(let y=110;y<150;y++)for(let x=40;x<470;x++){const k=4*(y*im.width+x);sum+=(im.data[k+1]-im.data[k+5])**2;}
   return sum;
  };
  for(let i=0;i<=8;i++) {
   const x=-2+i*.5;yield* set('focus','focusUm',x,G.focus.pitch);const c=contrast();if(c>bestContrast){best=x;bestContrast=c;}
  }
  const center=best;
  for(let i=-4;i<=4;i++) {
   const x=Number((center+i*.05).toFixed(2));yield* set('focus','focusUm',x,G.focus.pitch);
   const c=contrast();if(c>bestContrast){best=x;bestContrast=c;}
  }
  yield* set('focus','focusUm',best,G.focus.pitch);
  const xs=bars(renderer.opticalPixels());if(xs.length<2)throw Error('Unresolved raster micrometer');
  yield* set('cursorA','cursorA',Math.round(xs[0]*10)/10,G.cursor.pitch);
  yield* set('cursorB','cursorB',Math.round(xs.at(-1)*10)/10,G.cursor.pitch);
  const cal=read(),scale=G.calibrationUm/(cal.cursorB-cal.cursorA);
  summary.readings.push({source:'raster endpoints and displayed cursor encoders',cursorA:cal.cursorA,cursorB:cal.cursorB,scale});
  note('Calibration','Find edges from the scale image and read the pixel positions of the two manual cursors.');
  yield camera.hit('slide','press');yield* set('interval','intervalS',.2,G.interval.pitch);
  yield camera.hit('record','press');yield wait(76.8);
  if(read().recording||read().frameCount!==G.bufferFrames)throw Error('Incomplete raw image buffer');
  const frames=[];
  for(let i=0;i<176;i++) {yield* set('frame','frame',i,G.frame.pitch);frames.push(centroids(renderer.opticalPixels()));}
  const rows=[1,2,3,4].map(lag=>({t:lag*read().intervalS,...moments(frames,lag)}));
  const mt=rows.reduce((q,p)=>q+p.t,0)/rows.length,my=rows.reduce((q,p)=>q+p.variance*scale**2,0)/rows.length;
  const diffusion=rows.reduce((q,p)=>q+(p.t-mt)*(p.variance*scale**2-my),0)/rows.reduce((q,p)=>q+(p.t-mt)**2,0)/4;
  summary.readings.push({source:'176 raw images; reference-side localization, linking and drift removal',rows,diffusion});
  note('Result','The experiment requires the operator to locate, match across frames, and fit the data manually. The instrument only provides the original images and time.');
  yield {action:'answer',diffusion};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
