import {cameraFor,project} from '../shared/stage.js';
import {SCOPE,scopeKnobs,CH2_INPUT_LABEL} from './geometry.js';
import {TIMES,VOLTS} from './physics.js';
import {nativePanel} from './calibration.js';
import {captureSignalAudit} from './metrology-audit.js';

const TAU=2*Math.PI,PLANE=-107.1,quantize=(x,q)=>Math.round(x/q)*q;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0);
// Native CRT palette, independent of circuit parameters. Unmix the two trace
// colours from the background/graticule before finding a centreline per column.
function palette(kind){
 const background=kind==='analog'?[8,35,25]:[16,29,39];
 const [grid,green,yellow]=[[53,100,82],[121,229,176],[255,216,117]].map(c=>c.map((v,i)=>v-background[i])),det=dot(grid,cross(green,yellow));
 return {background,greenRow:cross(yellow,grid).map(v=>v/det),yellowRow:cross(grid,green).map(v=>v/det)};
}
function solve3(matrix,rhs){
 const a=matrix.map((r,i)=>[...r,rhs[i]]);
 for(let k=0;k<3;k++){
  let p=k;for(let j=k+1;j<3;j++)if(Math.abs(a[j][k])>Math.abs(a[p][k]))p=j;
  if(Math.abs(a[p][k])<1e-10)return null;[a[k],a[p]]=[a[p],a[k]];
  const d=a[k][k];for(let j=k;j<4;j++)a[k][j]/=d;
  for(let i=0;i<3;i++)if(i!==k){const f=a[i][k];for(let j=k;j<4;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(r=>r[3]);
}
export function fitVisibleSine(points,k){
 if(points.length<24||!Number.isFinite(k)||k<=0)return null;
 const m=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];let xmin=Infinity,xmax=-Infinity;
 for(const [x,y]of points){const p=[1,Math.sin(k*x),Math.cos(k*x)];xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);for(let i=0;i<3;i++){b[i]+=p[i]*y;for(let j=0;j<3;j++)m[i][j]+=p[i]*p[j];}}
 if((xmax-xmin)*k<Math.PI)return null;
 const fit=solve3(m,b);if(!fit)return null;
 const [offset,a,c]=fit,amplitude=Math.hypot(a,c),phase=Math.atan2(c,a);
 const rms=Math.sqrt(points.reduce((v,[x,y])=>v+(y-offset-a*Math.sin(k*x)-c*Math.cos(k*x))**2,0)/points.length);
 const hasPeak=angle=>{const first=Math.ceil((k*xmin+phase-angle)/TAU);const x=(angle+first*TAU-phase)/k;return x>xmin+.02&&x<xmax-.02;};
 return {offset,amplitude,phase,rms,highVisible:hasPeak(Math.PI/2),lowVisible:hasPeak(3*Math.PI/2),count:points.length};
}
function screenPoint(x,y){return [-95+x*SCOPE.grid[0]/10,PLANE,180+y*SCOPE.grid[1]/8];}
function pixelMetric(view,width,height){
 const corners=[[-5,-4],[5,-4],[5,4],[-5,4]].map(([x,y])=>project(view,screenPoint(x,y)));
 const distance=(a,b)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height);
 return {corners,px:Math.min(distance(corners[0],corners[1]),distance(corners[3],corners[2]))/10,py:Math.min(distance(corners[0],corners[3]),distance(corners[1],corners[2]))/8};
}
function planeMapper(view,width,height){
 const camera=cameraFor(view),e=camera.matrixWorld.elements,p=camera.position,projection=camera.projectionMatrix.elements;
 return (x,y)=>{const nx=(2*x/width-1+projection[8])/projection[0],ny=(1-2*y/height+projection[9])/projection[5],dx=e[0]*nx+e[4]*ny-e[8],dy=e[1]*nx+e[5]*ny-e[9],dz=e[2]*nx+e[6]*ny-e[10],t=(PLANE-p.y)/dy;
  return [(p.x+t*dx+95)/(SCOPE.grid[0]/10),(p.z+t*dz-180)/(SCOPE.grid[1]/8)];};
}
function inside(p,margin=.003){return p.x>margin&&p.x<1-margin&&p.y>margin&&p.y<1-margin;}
export function createNativeReadout(s,st,canvas,getLines){
 const realCanvas=!!canvas&&typeof document!=='undefined'&&canvas.dataset?.ulabBuildOnly!=='1';
 const {background,greenRow,yellowRow}=palette(s.instrument.kind);
 let copy=null,context=null;
 const evidence=s.nativeReadoutEvidence={raster_reads:0,close_raster_reads:0,dry_run_reads:0,off_view_rejections:0,max_raster_fit_residual_div:0,max_raster_polyline_endpoint_difference_div:0,max_raster_polyline_lag_difference_div:0,max_close_endpoint_difference_div:0,max_close_lag_difference_div:0,xy_raster_reads:0,max_xy_curve_difference_div:0,minimum_close_pixels_per_div:null};
 function fieldVisible(view,center,size,glyphHeight,minPixels=8,id=null){
  const [x,y,z]=center,ps=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>project(view,[x+a*size[0]/2,y,z+b*size[1]/2]));
  if(!ps.every(p=>inside(p,.006)))return false;
  const scale=Math.min(Math.hypot((ps[3].x-ps[0].x)*1280,(ps[3].y-ps[0].y)*720),Math.hypot((ps[2].x-ps[1].x)*1280,(ps[2].y-ps[1].y)*720))/size[1];
  if(scale*glyphHeight<minPixels)return false;
  const p=project(view,center);
  if(id)return st.hit(p.x,p.y)?.id===id;
  const hit=st.focus(p.x,p.y);return !!hit&&hit[1]<-98&&hit[1]>-116&&Math.abs(hit[2]-z)<3;
 }
 function panel(view){
  const out={};
  if(fieldVisible(view,[80,-103.5,55],[141,11],5.5,9))out.frequency=nativePanel(s).frequency;
  if(fieldVisible(view,[-95,-103.5,55],[123,11],5.5,9))out.addedResistance=nativePanel(s).addedResistance;
  if(s.task==='rlc-capacitor'&&fieldVisible(view,[-92,-103,45],[140,4],2.5,8))out.capacitanceMicrofarad=nativePanel(s).capacitanceMicrofarad;
  if(!Object.keys(out).length)evidence.off_view_rejections++;
  return out;
 }
 function ranges(view){
  const knobs=scopeKnobs(s.task,s.instrument.kind),out={};
  for(const id of ['time','volts1','volts2']){const k=knobs[id];if(fieldVisible(view,[k.p[0],-110,k.p[1]],[2*(k.r+15),2*(k.r+15)],1.9,7,id)){
   const value=(id==='time'?TIMES:VOLTS)[Math.round(s.knobs[id])];out[id==='time'?'timeMs':id==='volts1'?'v1':'v2']=value;
  }}
  for(const id of ['rampSpan','rampCenter','rampUp']){const k=knobs[id];if(k&&fieldVisible(view,[k.p[0],-110,k.p[1]],[34,34],2.5,8,id))out[id]=quantize(s.knobs[id],(k.max-k.min)/40);}
  if(!Object.keys(out).length)evidence.off_view_rejections++;
  return out;
 }
 function rasterPoints(view,metric,width,height){
  if(!copy){copy=document.createElement('canvas');context=copy.getContext('2d',{willReadFrequently:true});}
  copy.width=width;copy.height=height;context.drawImage(canvas,0,0,width,height);
  const rgba=context.getImageData(0,0,width,height).data,map=planeMapper(view,width,height);
  const left=Math.max(0,Math.floor(Math.min(...metric.corners.map(p=>p.x))*width)),right=Math.min(width-1,Math.ceil(Math.max(...metric.corners.map(p=>p.x))*width));
  const top=Math.max(0,Math.floor(Math.min(...metric.corners.map(p=>p.y))*height)),bottom=Math.min(height-1,Math.ceil(Math.max(...metric.corners.map(p=>p.y))*height));
  const sums=[new Float64Array(width*2),new Float64Array(width*2)];
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const i=(y*width+x)*4,r=rgba[i]-background[0],g=rgba[i+1]-background[1],b=rgba[i+2]-background[2];
   if(rgba[i+1]<65)continue;
   const alpha=[greenRow[0]*r+greenRow[1]*g+greenRow[2]*b,yellowRow[0]*r+yellowRow[1]*g+yellowRow[2]*b];
   for(let ch=0;ch<2;ch++)if(alpha[ch]>.16&&alpha[ch]<1.4){sums[ch][2*x]+=alpha[ch];sums[ch][2*x+1]+=alpha[ch]*(y+.5);}
  }
  return sums.map(sum=>{const points=[];for(let x=left;x<=right;x++)if(sum[2*x]>.2){const p=map(x+.5,sum[2*x+1]/sum[2*x]);if(p[0]>-5&&p[0]<5&&p[1]>-4&&p[1]<4)points.push(p);}return points;});
 }
 function scope(view,hints){
  // Match the delivered 1280x720 measuring viewport, even for a larger backing buffer.
  const width=1280,height=720,metric=pixelMetric(view,width,height);
  const clear=metric.corners.every(p=>inside(p))&&[[0,0],[-4.6,-3.6],[4.6,-3.6],[-4.6,3.6],[4.6,3.6]].every(([x,y])=>{const p=project(view,screenPoint(x,y)),hit=st.focus(p.x,p.y);return hit&&Math.abs(hit[1]-PLANE)<.3;});
  if(!clear||metric.px<18||metric.py<18){evidence.off_view_rejections++;return {visible:false};}
  const blur=(1-s.knobs.focus)*9,pitches=[.025,.05,.1,.2,.5,1],qy=pitches.find(q=>q>=Math.max(2/metric.py,2*(1+blur)/120)-1e-10)??1,qx=pitches.find(q=>q>=2/metric.px-1e-10)??1;
  const base={visible:true,ordinateQuantum:qy,lagQuantum:2*qx,rasterValidated:realCanvas};
  if(s.switches.mode!=='TIME'||!s.power||s.knobs.intensity<.35||!Number.isFinite(hints?.frequency)||!Number.isFinite(hints?.timeMs))return base;
  const k=TAU*hints.frequency*hints.timeMs*.001;
  let points;
  if(realCanvas){points=rasterPoints(view,metric,width,height);evidence.raster_reads++;if(qy===.025){evidence.close_raster_reads++;const p=Math.min(metric.px,metric.py);evidence.minimum_close_pixels_per_div=Math.min(evidence.minimum_close_pixels_per_div??p,p);}}
  else {points=[[],[]];for(const line of getLines())points[line.color==='#79e5b0'?0:1]=line.points.filter(p=>p[0]>=-5&&p[0]<=5&&p[1]>=-4&&p[1]<=4);evidence.dry_run_reads++;}
  const fits=points.map(p=>fitVisibleSine(p,k));
  for(let ch=0;ch<2;ch++){
   const f=fits[ch];if(!f||f.rms>Math.max(.05,2*qy))continue;
   evidence.max_raster_fit_residual_div=Math.max(evidence.max_raster_fit_residual_div,realCanvas?f.rms:0);
   const lo=f.offset-f.amplitude,hi=f.offset+f.amplitude;
   const c={clipped:lo<=-4+.02||hi>=4-.02,resolvedExtrema:f.rms<=Math.max(.003,qy/4)};
   if(!c.clipped&&c.resolvedExtrema&&f.highVisible)c.high=quantize(hi,qy);
   if(!c.clipped&&c.resolvedExtrema&&f.lowVisible)c.low=quantize(lo,qy);
   base['ch'+(ch+1)]=c;
  }
  if(fits.every(f=>f&&f.amplitude>2*qy&&f.rms<Math.max(.05,2*qy))){const d=fits[0].phase-fits[1].phase;const lag=Math.atan2(Math.sin(d),Math.cos(d))/k;base.lag=quantize(lag,base.lagQuantum);}
  // Author QA only: compare raster extraction to the independently generated
  // display polyline. These differences NEVER enter the returned measurements.
  if(realCanvas){
   const ideal=[null,null];for(const line of getLines())ideal[line.color==='#79e5b0'?0:1]=fitVisibleSine(line.points.filter(p=>Math.abs(p[0])<5&&Math.abs(p[1])<4),k);
   for(let ch=0;ch<2;ch++)if(fits[ch]&&ideal[ch]&&!base['ch'+(ch+1)]?.clipped){const error=Math.abs(fits[ch].offset-ideal[ch].offset)+Math.abs(fits[ch].amplitude-ideal[ch].amplitude);evidence.max_raster_polyline_endpoint_difference_div=Math.max(evidence.max_raster_polyline_endpoint_difference_div,error);if(qy===.025)evidence.max_close_endpoint_difference_div=Math.max(evidence.max_close_endpoint_difference_div,error);}
   if(ideal.every(Boolean)&&fits.every(Boolean)){const d=(fits[0].phase-fits[1].phase)-(ideal[0].phase-ideal[1].phase),error=Math.abs(Math.atan2(Math.sin(d),Math.cos(d))/k);evidence.max_raster_polyline_lag_difference_div=Math.max(evidence.max_raster_polyline_lag_difference_div,error);if(qx===.025)evidence.max_close_lag_difference_div=Math.max(evidence.max_close_lag_difference_div,error);}
  }
  return base;
 }
 function xy(view,levels=[]){
  const width=1280,height=720,metric=pixelMetric(view,width,height);
  const clear=metric.corners.every(p=>inside(p))&&[[0,0],[-4.6,-3.6],[4.6,-3.6]].every(([x,y])=>{const p=project(view,screenPoint(x,y)),hit=st.focus(p.x,p.y);return hit&&Math.abs(hit[1]-PLANE)<.3;});
  if(!clear||metric.px<18||metric.py<18){evidence.off_view_rejections++;return {visible:false};}
  const pitches=[.025,.05,.1,.2,.5,1],q=pitches.find(v=>v>=Math.max(2/metric.px,2/metric.py,2*(1+(1-s.knobs.focus)*9)/120)-1e-10)??1;
  const out={visible:true,quantum:q,rasterValidated:realCanvas,crossings:[]};
  if(s.switches.mode!=='XY'||!s.power||s.knobs.intensity<.35)return out;
  let points=[];
  if(realCanvas){
   if(!copy){copy=document.createElement('canvas');context=copy.getContext('2d',{willReadFrequently:true});}
   copy.width=width;copy.height=height;context.drawImage(canvas,0,0,width,height);const data=context.getImageData(0,0,width,height).data,map=planeMapper(view,width,height);
   const bg=s.instrument.kind==='analog'?[8,35,25]:[16,29,39],g=[53,100,82].map((v,i)=>v-bg[i]),t=[166,241,154].map((v,i)=>v-bg[i]);
   const v=t.map((x,i)=>x-g[i]*dot(t,g)/dot(g,g)),den=dot(v,v),rowBounds=Array.from({length:height},()=>[Infinity,-Infinity]);
   const left=Math.max(0,Math.floor(Math.min(...metric.corners.map(p=>p.x))*width)),right=Math.min(width-1,Math.ceil(Math.max(...metric.corners.map(p=>p.x))*width)),top=Math.max(0,Math.floor(Math.min(...metric.corners.map(p=>p.y))*height)),bottom=Math.min(height-1,Math.ceil(Math.max(...metric.corners.map(p=>p.y))*height));
   for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const i=(y*width+x)*4,a=(v[0]*(data[i]-bg[0])+v[1]*(data[i+1]-bg[1])+v[2]*(data[i+2]-bg[2]))/den;
    if(a>.35&&a<1.5&&data[i+1]-data[i]>20&&data[i+1]-data[i+2]>20){const p=map(x+.5,y+.5);if(Math.abs(p[0])<5&&Math.abs(p[1])<4){points.push(p);rowBounds[y][0]=Math.min(rowBounds[y][0],x+.5);rowBounds[y][1]=Math.max(rowBounds[y][1],x+.5);}}
   }
   // A row midpoint treats the two near-null branches equally, rather than
   // weighting one more heavily because the phosphor trace is brighter.
   out._rows=[];for(let y=top;y<=bottom;y++)if(Number.isFinite(rowBounds[y][0]))out._rows.push(map((rowBounds[y][0]+rowBounds[y][1])/2,y+.5));
   evidence.raster_reads++;evidence.xy_raster_reads++;if(q===.025){evidence.close_raster_reads++;const p=Math.min(metric.px,metric.py);evidence.minimum_close_pixels_per_div=Math.min(evidence.minimum_close_pixels_per_div??p,p);}
  }else {points=getLines().flatMap(l=>l.points).filter(p=>Math.abs(p[0])<5&&Math.abs(p[1])<4);evidence.dry_run_reads++;}
  if(points.length<20){delete out._rows;return out;}
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
  out.xLow=quantize(xmin,q);out.xHigh=quantize(xmax,q);out.yLow=quantize(ymin,q);out.yHigh=quantize(ymax,q);out.xClipped=xmin< -4.98||xmax>4.98;
  // Author-only extraction audit. Never correct, choose or increase the
  // precision of an observed raster endpoint using the generated polyline.
  if(realCanvas){
   const ideal=getLines().flatMap(l=>l.points).filter(p=>Math.abs(p[0])<5&&Math.abs(p[1])<4);
   if(ideal.length){const ix=ideal.map(p=>p[0]),iy=ideal.map(p=>p[1]),bounds=[Math.min(...ix),Math.max(...ix),Math.min(...iy),Math.max(...iy)];
    evidence.max_xy_extent_difference_div=Math.max(evidence.max_xy_extent_difference_div??0,...[xmin,xmax,ymin,ymax].map((v,i)=>Math.abs(v-bounds[i])));
    // Author-only budget record: raw raster endpoints are not corrected by this oracle.
    (evidence.xy_raster_diagnostics??=[]).push({step:s.action_index,quantum:q,pixelsPerDiv:Math.min(metric.px,metric.py),rasterHalfSpanDiv:(ymax-ymin)/2,polylineHalfSpanDiv:(bounds[3]-bounds[2])/2,halfSpanDifferenceDiv:(ymax-ymin-bounds[3]+bounds[2])/2,...captureSignalAudit(s)});
   }
  }
  if(!realCanvas){
   // Non-raster interaction dry-run: sample the two curve branches at each
   // requested ordinate. This is never the browser reference's measurement path.
   const lines=getLines();for(const level of levels){const hits=[];for(const line of lines)for(let i=1;i<line.points.length;i++){const a=line.points[i-1],b=line.points[i];if((a[1]-level)*(b[1]-level)<=0&&a[1]!==b[1]){const x=a[0]+(b[0]-a[0])*(level-a[1])/(b[1]-a[1]);if(Math.abs(x)<4.9)hits.push(x);}}if(hits.length)out.crossings.push({level,x:quantize((Math.min(...hits)+Math.max(...hits))/2,q)});}
  }else for(const level of levels){
   if(level<=ymin+q||level>=ymax-q)continue;
   const rows=out._rows.filter(p=>Math.abs(p[1]-level)<.16&&Math.abs(p[0])<4.9);
   if(rows.length<8)continue;const m=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
   for(const [x,y]of rows){const d=y-level,p=[1,d,d*d];for(let i=0;i<3;i++){b[i]+=p[i]*x;for(let j=0;j<3;j++)m[i][j]+=p[i]*p[j];}}
   const fit=solve3(m,b);if(fit){
    out.crossings.push({level,x:quantize(fit[0],q)});
    // Validation only: these polyline crossings never choose/correct the raster result.
    const hits=[];for(const line of getLines())for(let i=1;i<line.points.length;i++){const a=line.points[i-1],b=line.points[i];if((a[1]-level)*(b[1]-level)<=0&&a[1]!==b[1]){const x=a[0]+(b[0]-a[0])*(level-a[1])/(b[1]-a[1]);if(Math.abs(x)<4.9)hits.push(x);}}
    if(hits.length)evidence.max_xy_curve_difference_div=Math.max(evidence.max_xy_curve_difference_div,Math.abs(fit[0]-(Math.min(...hits)+Math.max(...hits))/2));
   }
  }
  delete out._rows;return out;
 }
 return {scope,xy,panel,ranges};
}
