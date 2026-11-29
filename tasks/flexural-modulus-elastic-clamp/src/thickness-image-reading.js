// Pure native-image metrology. No renderer, DOM, world, jaw, pose or target access.
// The engraved block numerals below are public typeface templates, not readings.
export const MICROMETER_DIGITS=Object.freeze([
 ['01110','10001','10001','10001','10001','10001','01110'],
 ['00100','01100','00100','00100','00100','00100','01110'],
 ['01110','10001','00001','00010','00100','01000','11111'],
 ['11110','00001','00001','01110','00001','00001','11110'],
 ['00010','00110','01010','10010','11111','00010','00010'],
 ['11111','10000','10000','11110','00001','00001','11110'],
 ['01110','10000','10000','11110','10001','10001','01110'],
 ['11111','00001','00010','00100','01000','01000','01000'],
 ['01110','10001','10001','01110','10001','10001','01110'],
 ['01110','10001','10001','01111','00001','00001','01110']
].map(rows=>Object.freeze(rows)));
export const THICKNESS_CALIBRATION=Object.freeze({pitch_mm:.5,divisions:50,division_mm:.01,
 sleeve_step_mm:.5,min_mm:1,max_mm:9,reading_quantum_mm:.01});
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const quantile=(a,q)=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor((b.length-1)*q)];};
const mod=(v,n)=>(v%n+n)%n;
function fail(reason,details={}) {throw Error('Unreadable native h micrometer: '+reason+' '+JSON.stringify(details));}
function canonical(image) {
 if(!image||!Number.isInteger(image.width)||!Number.isInteger(image.height)||
  image.width<1280||image.width>3840||image.width*9!==image.height*16||
  !image.data||image.data.length!==image.width*image.height*4) fail('invalid RGBA image');
 const {width:W,height:H,data}=image,g=new Float32Array(W*H);
 let low=255,high=0,opaque=0;
 // A lossless quarter-turn puts the physical vertical spindle along image X.
 // Every sample is an original native pixel; there is no resizing or synthesis.
 for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
  const k=(y*W+x)*4,v=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];
  if(!Number.isFinite(v)||!Number.isFinite(data[k+3])) fail('non-finite RGBA sample');
  g[x*H+(H-1-y)]=v;low=Math.min(low,v);high=Math.max(high,v);if(data[k+3]>240) opaque++;
 }
 if(high-low<50||opaque<W*H*.98) fail('blank, transparent or inadequate contrast');
 return {w:H,h:W,g,scale:W/1280};
}
const pixel=(im,x,y)=>im.g[Math.max(0,Math.min(im.h-1,Math.round(y)))*im.w+Math.max(0,Math.min(im.w-1,Math.round(x)))];
function runs(values,active) {
 const out=[];let run=[];
 for(let i=0;i<values.length;i++) {
  if(active(values[i],i)) run.push(i);
  else if(run.length) {out.push(run);run=[];}
 }
 if(run.length) out.push(run);return out;
}
function components(im,rect) {
 const [x0,y0,x1,y1]=rect.map(Math.round),w=x1-x0+1,h=y1-y0+1,mask=new Uint8Array(w*h),s=im.scale;
 if(w<1||h<1||x0<0||y0<0||x1>=im.w||y1>=im.h) fail('scale crop outside native frame');
 for(let y=0;y<h;y++) {
  const bg=quantile(Array.from({length:w},(_,x)=>pixel(im,x+x0,y+y0)),.8),threshold=Math.min(130,bg*.66);
  for(let x=0;x<w;x++) mask[y*w+x]=pixel(im,x+x0,y+y0)<threshold?1:0;
 }
 const boxes=[];
 for(let k=0;k<mask.length;k++) {
  if(mask[k]!==1) continue;mask[k]=2;const stack=[k],points=[];let loX=w,loY=h,hiX=0,hiY=0;
  while(stack.length) {
   const p=stack.pop(),x=p%w,y=Math.floor(p/w);points.push([x+x0,y+y0]);
   loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);
   for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
    const xx=x+dx,yy=y+dy,j=yy*w+xx;
    if(xx>=0&&xx<w&&yy>=0&&yy<h&&mask[j]===1) {mask[j]=2;stack.push(j);}
   }
  }
  if(points.length>=5*s&&hiY-loY>=7*s&&hiY-loY<50*s&&hiX-loX<65*s)
   boxes.push({x:loX+x0,y:loY+y0,w:hiX-loX+1,h:hiY-loY+1,points});
 }
 boxes.sort((a,b)=>a.x-b.x);const groups=[];
 for(const b of boxes) {
  const a=groups.find(a=>b.x-(a.x+a.w)<8*s&&b.x>=a.x&&
   Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.55*Math.min(a.h,b.h));
  if(!a) {groups.push({...b});continue;}
  const right=Math.max(a.x+a.w,b.x+b.w),bottom=Math.max(a.y+a.h,b.y+b.h);
  a.y=Math.min(a.y,b.y);a.w=right-a.x;a.h=bottom-a.y;a.points.push(...b.points);
 }
 return groups.filter(b=>b.h>=10*s&&b.w>=3*s&&b.w<65*s);
}
function normalized(box,shear=0) {
 const out=new Float32Array(32*32),points=new Set(box.points.map(([x,y])=>x+','+y));
 for(let y=0;y<32;y++) for(let x=0;x<32;x++) {
  const u=(x+.5)/32,v=(y+.5)/32-shear*(u-.5);
  const px=box.x+Math.min(box.w-1,Math.floor(u*box.w)),py=box.y+Math.floor(v*box.h);
  if(points.has(px+','+py)) out[y*32+x]=1;
 }
 return out;
}
function template(number) {
 const points=[];
 [...String(number)].forEach((digit,j)=>MICROMETER_DIGITS[+digit].forEach((row,y)=>
  [...row].forEach((v,x)=>{if(v==='1') for(let dy=0;dy<6;dy++) for(let dx=0;dx<6;dx++) points.push([(j*6+x)*6+dx,y*6+dy]);})));
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 return {number,pixels:normalized({x,y,w:Math.max(...xs)-x+1,h:Math.max(...ys)-y+1,points})};
}
const sleeveTemplates=Array.from({length:10},(_,i)=>template(i));
const thimbleTemplates=Array.from({length:10},(_,i)=>template(5*i));
function identify(box,templates) {
 const scores=templates.map(t=>{
  let error=Infinity;
  for(const shear of [-.12,-.06,0,.06,.12]) {
   const p=normalized(box,shear);let e=0;for(let i=0;i<p.length;i++) e+=Math.abs(p[i]-t.pixels[i]);
   error=Math.min(error,e/p.length);
  }
  return {number:t.number,error};
 }).sort((a,b)=>a.error-b.error);
 return {...box,number:scores[0].number,error:scores[0].error,margin:scores[1].error-scores[0].error};
}
function tickColumn(im,x,y0,y1) {
 const values=[],radius=Math.round(6*im.scale);
 for(let y=y0;y<=y1;y++) {
  const bg=quantile(Array.from({length:2*radius+1},(_,i)=>pixel(im,x,y+i-radius)),.8);
  values.push(Math.max(0,bg-pixel(im,x,y)));
 }
 return runs(values,v=>v>35).filter(r=>r.length<7*im.scale).map(r=>({
  y:y0+r.reduce((s,i)=>s+i*values[i],0)/r.reduce((s,i)=>s+values[i],0)}));
}

export function readThicknessImage(image,calibration=THICKNESS_CALIBRATION) {
 if(!calibration||calibration.pitch_mm!==.5||calibration.divisions!==50||calibration.division_mm!==.01||
  calibration.sleeve_step_mm!==.5||calibration.reading_quantum_mm!==.01||calibration.min_mm!==1||calibration.max_mm!==9)
  fail('unsupported public calibration');
 const im=canonical(image),s=im.scale,cy=im.h/2;
 let edge=0,best=-Infinity;
 for(let x=Math.round(240*s);x<=Math.min(im.w-190*s,Math.round(600*s));x++) {
  let score=0;
  for(let y=Math.round(cy-125*s);y<=cy+125*s;y++) {
   const ink=Math.min(pixel(im,x-s,y),pixel(im,x,y),pixel(im,x+s,y));
   score+=Math.max(0,(pixel(im,x-6*s,y)+pixel(im,x+6*s,y))/2-ink);
  }
  if(score>best) {best=score;edge=x;}
 }
 if(best<6000*s) fail('bevel edge not resolved',{edge,contrast:best});
 const rows=[];
 for(let y=Math.round(cy-25*s);y<=cy+25*s;y++) {
  let score=0,ink=0;
  for(let x=Math.max(15,Math.round(edge-280*s));x<edge-7*s;x++) {
   const v=Math.max(0,(pixel(im,x,y-5*s)+pixel(im,x,y+5*s))/2-pixel(im,x,y));
   score+=v;if(v>35) ink++;
  }
  rows.push({y,score,ink});
 }
 const peak=rows.reduce((a,b)=>a.score>b.score?a:b),band=rows.filter(r=>Math.abs(r.y-peak.y)<=2*s);
 if(peak.ink<65*s) fail('fixed sleeve datum missing',{edge,peak});
 const datum=band.reduce((a,r)=>a+r.y*r.score,0)/band.reduce((a,r)=>a+r.score,0);
 // Refine the physical rim locally at the datum, independently of the ruler.
 let total=0,weighted=0;
 for(let x=Math.round(edge-4*s);x<=edge+4*s;x++) for(let y=Math.round(datum-20*s);y<=datum+20*s;y++) {
  const v=Math.max(0,(pixel(im,x-5*s,y)+pixel(im,x+5*s,y))/2-pixel(im,x,y));
  total+=v;weighted+=x*v;
 }
 if(total<1000*s*s) fail('rim contrast vanished');edge=weighted/total;
 const y0=Math.round(datum-120*s),y1=Math.round(datum+120*s);
 const columns=[6,18,30].map(dx=>({x:dx*s,marks:tickColumn(im,edge+dx*s,y0,y1)}));
 if(columns.some(c=>c.marks.length<7)) fail('thimble ticks missing',{edge,datum,counts:columns.map(c=>c.marks.length)});
 const ticks=columns[0].marks.map(mark=>{
  const points=columns.map(c=>({x:c.x,y:c.marks.reduce((a,b)=>Math.abs(a.y-mark.y)<Math.abs(b.y-mark.y)?a:b).y}));
  if(points.some(p=>Math.abs(p.y-mark.y)>9*s)) return null;
  const mx=mean(points.map(p=>p.x)),my=mean(points.map(p=>p.y));
  const slope=points.reduce((a,p)=>a+(p.x-mx)*(p.y-my),0)/points.reduce((a,p)=>a+(p.x-mx)**2,0);
  const y=my-slope*mx,predicted=y+slope*90*s;
  const ink=Math.min(...[-2,-1,0,1,2].map(d=>pixel(im,edge+90*s,predicted+d*s)));
  const bg=(pixel(im,edge+90*s,predicted-7*s)+pixel(im,edge+90*s,predicted+7*s))/2;
  return {y,slope,major:bg-ink>40};
 }).filter(Boolean).sort((a,b)=>a.y-b.y);
 const labels=components(im,[edge+106*s,datum-154*s,edge+188*s,datum+154*s])
  .map(b=>identify(b,thimbleTemplates)).filter(b=>b.error<.26&&b.margin>.012);
 const sleeveLabels=components(im,[Math.max(10,edge-320*s),datum-140*s,edge-6*s,datum-65*s])
  .map(b=>identify(b,sleeveTemplates));
 const zero=sleeveLabels.find(b=>b.number===0&&b.error<.25&&b.margin>.012);
 const majors=ticks.map((t,index)=>({...t,index})).filter(t=>t.major);
 const anchors=labels.map(label=>{
  const x=label.x+label.w/2-edge;
  const tick=majors.reduce((a,b)=>!a||Math.abs(b.y+b.slope*x-(label.y+label.h/2))<Math.abs(a.y+a.slope*x-(label.y+label.h/2))?b:a,null);
  return tick&&Math.abs(tick.y+tick.slope*x-(label.y+label.h/2))<28*s?{...tick,number:label.number,error:label.error,label}:null;
 }).filter(Boolean).sort((a,b)=>Math.abs(a.y-datum)-Math.abs(b.y-datum));
 const diagnostics={edge,datum,contrast:best,ticks:ticks.map(t=>({y:t.y,major:t.major})),
  labels:labels.map(b=>({number:b.number,error:b.error,margin:b.margin,x:b.x,y:b.y,w:b.w,h:b.h})),
  sleeveLabels:sleeveLabels.map(b=>({number:b.number,error:b.error,margin:b.margin,x:b.x,y:b.y}))};
 if(!zero||anchors.length<2) fail('graduation numerals not independently identified',diagnostics);
 const anchor=anchors[0];
 if(!anchors.slice(1).some(a=>a.index!==anchor.index&&mod(a.number-anchor.number,50)===mod(a.index-anchor.index,50)))
  fail('thimble numeral/tick count inconsistency',diagnostics);
 const lower=ticks.findIndex(t=>t.y>datum),upper=lower-1;
 if(upper<0||lower<0) fail('datum not bracketed by divisions',diagnostics);
 const spacing=ticks[lower].y-ticks[upper].y;
 if(spacing<15*s||spacing>32*s) fail('insufficient native pixels per division',{...diagnostics,spacing});
 const fraction=(datum-ticks[upper].y)/spacing;
 const division=mod(anchor.number+upper+fraction-anchor.index,50);
 function sleeveMarks(side) {
  const x0=Math.max(10,Math.round(zero.x-14*s)),values=[];
  for(let x=x0;x<=edge-2*s;x++) {
   let ink=0;
   for(let k=Math.round(10*s);k<=40*s;k++) {
    const y=datum+side*k,bg=(pixel(im,x-4*s,y)+pixel(im,x+4*s,y))/2;
    if(pixel(im,x,y)<Math.min(130,bg*.66)) ink++;
   }
   values.push(ink);
  }
  return runs(values,v=>v>=18*s).filter(r=>r.length<=5*s).map(r=>x0+mean(r));
 }
 const whole=sleeveMarks(-1),half=sleeveMarks(1),zeroX=zero.x+zero.w/2;
 const origin=whole.reduce((a,b)=>a===null||Math.abs(b-zeroX)<Math.abs(a-zeroX)?b:a,null);
 if(origin===null||Math.abs(origin-zeroX)>12*s||whole.length<3) fail('sleeve zero/whole graduations missing',{...diagnostics,whole,half});
 const intervals=whole.slice(1).map((x,i)=>x-whole[i]),perMM=quantile(intervals,.5);
 if(perMM<18*s||perMM>30*s||intervals.some(v=>Math.abs(v/perMM-1)>.15)) fail('sleeve millimetre spacing inconsistent',{whole,perMM});
 if(half.length<2||half.some(x=>Math.abs(mod((x-origin)/perMM,1)-.5)>.15)) fail('half-millimetre ticks not resolved',{whole,half,perMM});
 const coarse=(edge-origin)/perMM;
 // Resolve a half/full-mm carry from the visible zero, ruler spacing and rim;
 // no hidden screw position is used when a graduation lies under the edge.
 const sleeve=.5*Math.round((coarse-division*.01)/.5),raw=sleeve+division*.01;
 if(Math.abs(raw-coarse)>.13||raw<calibration.min_mm-.01||raw>calibration.max_mm+.01)
  fail('sleeve/thimble carry inconsistency',{sleeve,division,coarse,...diagnostics});
 const reading=Math.round(raw/calibration.reading_quantum_mm)*calibration.reading_quantum_mm;
 return {reading_mm:reading,sleeve_mm:sleeve,thimble_divisions:division,division_mm:.01,
  pixels_per_division:spacing,pixels_per_sleeve_mm:perMM,reading_quantum_mm:.01,
  // Conservative: half a printed division, two native pixels, plus projection fitting.
  thickness_error_bound_mm:.005+2*.01/spacing+.0005,
  zero_label_error:zero.error,thimble_label_error:anchor.error,
  visible_whole_ticks:whole.length,visible_half_ticks:half.length,
  datum_pixel:datum,bevel_pixel:edge,source:'native RGBA / sleeve + thimble'};
}
