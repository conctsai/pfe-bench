// Reference-only image metrology. This module receives RGBA pixels, never the
// world, micrometer state, object transforms, screw travel or a target diameter.
// The only numerical calibration is the engraved 0.01 mm/division specification.
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const quantile=(a,q)=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor((b.length-1)*q)];};
function greyImage({width,height,data}){const g=new Float32Array(width*height);for(let i=0;i<g.length;i++)g[i]=.2126*data[i*4]+.7152*data[i*4+1]+.0722*data[i*4+2];return {w:width,h:height,g};}
const pixel=(im,x,y)=>im.g[Math.max(0,Math.min(im.h-1,Math.round(y)))*im.w+Math.max(0,Math.min(im.w-1,Math.round(x)))];
function runs(values,active){const out=[];let run=[];for(let i=0;i<values.length;i++){if(active(values[i],i))run.push(i);else if(run.length){out.push(run);run=[];}}if(run.length)out.push(run);return out;}
function components(im,rect){
 const [x0,y0,x1,y1]=rect.map(Math.round),w=x1-x0+1,h=y1-y0+1,mask=new Uint8Array(w*h);
 for(let y=0;y<h;y++){const bg=quantile(Array.from({length:w},(_,x)=>pixel(im,x+x0,y+y0)),.8),threshold=Math.min(125,bg*.65);for(let x=0;x<w;x++)mask[y*w+x]=pixel(im,x+x0,y+y0)<threshold?1:0;}
 const boxes=[];for(let k=0;k<mask.length;k++){if(mask[k]!==1)continue;mask[k]=2;const stack=[k],points=[];let loX=w,loY=h,hiX=0,hiY=0;
  while(stack.length){const p=stack.pop(),x=p%w,y=Math.floor(p/w);points.push([x+x0,y+y0]);loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,ix=yy*w+xx;if(xx>=0&&xx<w&&yy>=0&&yy<h&&mask[ix]===1){mask[ix]=2;stack.push(ix);}}}
  if(points.length>=5&&hiY-loY>=7&&hiY-loY<58&&hiX-loX<75)boxes.push({x:loX+x0,y:loY+y0,w:hiX-loX+1,h:hiY-loY+1,points});
 }
 // Adjacent digits of one printed number have substantially overlapping rows.
 boxes.sort((a,b)=>a.x-b.x);const groups=[];for(const b of boxes){const a=groups.find(a=>b.x-(a.x+a.w)<12&&b.x>=a.x&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.5*Math.min(a.h,b.h));if(!a){groups.push({...b});continue;}const right=Math.max(a.x+a.w,b.x+b.w),bottom=Math.max(a.y+a.h,b.y+b.h);a.y=Math.min(a.y,b.y);a.w=right-a.x;a.h=bottom-a.y;a.points.push(...b.points);}
 return groups.filter(b=>b.h>=10&&b.w>=3&&b.w<75);
}
function normalized(box,shear=0){const a=new Float32Array(32*32);for(const [x,y]of box.points){const u=(x-box.x+.5)/box.w,v=(y-box.y+.5)/box.h+shear*(u-.5),ix=Math.max(0,Math.min(31,Math.floor(u*32))),iy=Math.floor(v*32);if(iy>=0&&iy<32)a[iy*32+ix]=1;}
 // Fill resampling gaps when a narrow native glyph is enlarged for comparison.
 const pts=new Set(box.points.map(([x,y])=>x+','+y));for(let j=0;j<32;j++)for(let i=0;i<32;i++){const u=(i+.5)/32,v=(j+.5)/32-shear*(u-.5),x=box.x+Math.min(box.w-1,Math.floor(u*box.w)),y=box.y+Math.floor(v*box.h);if(pts.has(x+','+y))a[j*32+i]=1;}return a;
}
export function makeNativeNumberTemplates(makeCanvas){
 return [0,5,10,15,20,25,30,35,40,45].map(number=>{const c=makeCanvas();c.width=100;c.height=80;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,100,80);ctx.font='46px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#000';ctx.fillText(String(number),8,40);const im=greyImage(ctx.getImageData(0,0,100,80)),parts=components(im,[0,0,99,79]);const points=parts.flatMap(p=>p.points),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),box={x,y,w:Math.max(...xs)-x+1,h:Math.max(...ys)-y+1,points};return {number,pixels:normalized(box)};});
}
function identify(box,templates){const scores=templates.map(t=>{let error=Infinity;for(const shear of [-.10,0,.10]){const p=normalized(box,shear);let e=0;for(let i=0;i<p.length;i++)e+=Math.abs(p[i]-t.pixels[i]);error=Math.min(error,e/p.length);}return {number:t.number,error};}).sort((a,b)=>a.error-b.error);return {...box,number:scores[0].number,error:scores[0].error,margin:scores[1].error-scores[0].error,scores:scores.slice(0,3)};}
function tickColumn(im,x,y0,y1){
 const contrast=[];for(let y=y0;y<=y1;y++){const bg=quantile(Array.from({length:13},(_,i)=>pixel(im,x,y+i-6)),.8);contrast.push(Math.max(0,bg-pixel(im,x,y)));}
 return runs(contrast,v=>v>38).filter(r=>r.length<9).map(r=>({y:y0+r.reduce((s,i)=>s+i*contrast[i],0)/r.reduce((s,i)=>s+contrast[i],0),strength:Math.max(...r.map(i=>contrast[i]))}));
}
export function readNativeMicrometerPixels(image,templates){
 const im=greyImage(image),{w,h}=im;if(w!==1280||h!==720)throw Error('Native micrometer reader requires the 1280 x 720 measuring frame');
 // Camera placement centers the bevel. Locate its actual vertical edge, then
 // locate the fixed horizontal sleeve datum independently in the image.
 let edge=0,edgeScore=-Infinity;for(let x=Math.round(w/2)-16;x<=Math.round(w/2)+16;x++){let score=0;for(let y=Math.round(h*.3);y<Math.round(h*.65);y++)score+=Math.max(0,(pixel(im,x-2,y)+pixel(im,x+2,y))/2-pixel(im,x,y));if(score>edgeScore){edgeScore=score;edge=x;}}
 const rows=[];for(let y=Math.round(h*.44);y<=Math.round(h*.56);y++){let score=0;for(let x=edge-140;x<edge-5;x++){const bg=(pixel(im,x,y-5)+pixel(im,x,y+5))/2;score+=Math.max(0,bg-pixel(im,x,y));}rows.push({y,score});}
 const peak=rows.reduce((a,b)=>a.score>b.score?a:b),band=rows.filter(r=>Math.abs(r.y-peak.y)<=2),datum=band.reduce((s,r)=>s+r.y*r.score,0)/band.reduce((s,r)=>s+r.score,0);
 const y0=Math.round(datum-155),y1=Math.round(datum+155),columns=[6,16,26].map(dx=>({dx,marks:tickColumn(im,edge+dx,y0,y1)}));
 const ticks=columns[0].marks.map(mark=>{const points=columns.map(col=>({x:col.dx,y:col.marks.reduce((a,b)=>Math.abs(a.y-mark.y)<Math.abs(b.y-mark.y)?a:b).y})).filter(p=>Math.abs(p.y-mark.y)<12);if(points.length!==3)return null;const mx=mean(points.map(p=>p.x)),my=mean(points.map(p=>p.y)),slope=points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/points.reduce((s,p)=>s+(p.x-mx)**2,0),y=my-slope*mx,predicted=y+slope*100;const ink=Math.min(...[-2,-1,0,1,2].map(d=>pixel(im,edge+100,predicted+d))),bg=(pixel(im,edge+100,predicted-7)+pixel(im,edge+100,predicted+7))/2;return {y,slope,major:bg-ink>45,points};}).filter(Boolean).sort((a,b)=>a.y-b.y);
 const labels=components(im,[edge+135,datum-150,edge+230,datum+150]).map(b=>identify(b,templates)).filter(b=>b.error<.32).sort((a,b)=>Math.abs(a.y+a.h/2-datum)-Math.abs(b.y+b.h/2-datum));
 const sleeveLabels=components(im,[edge-180,datum-160,edge-6,datum-70]).map(b=>identify(b,templates));
 const zeroLabel=sleeveLabels.find(b=>b.number===0&&b.error<.28);
 const majors=ticks.map((t,i)=>({...t,index:i})).filter(t=>t.major);
 const label=labels[0],anchor=label&&majors.reduce((a,b)=>!a||Math.abs(b.y+b.slope*100-(label.y+label.h/2))<Math.abs(a.y+a.slope*100-(label.y+label.h/2))?b:a,null);
 const diagnostics={edge,datum,ticks:ticks.map(t=>({y:t.y,major:t.major})),labels:labels.map(b=>({number:b.number,error:b.error,margin:b.margin,x:b.x,y:b.y,w:b.w,h:b.h})),sleeveLabels:sleeveLabels.map(b=>({number:b.number,error:b.error,x:b.x,y:b.y}))};
 if(!zeroLabel||!label||!anchor||Math.abs(anchor.y+anchor.slope*100-(label.y+label.h/2))>45)throw Error('Native scale label localization failed '+JSON.stringify(diagnostics));
 const lower=ticks.findIndex(t=>t.y>datum),upper=lower-1;if(upper<0||lower<0)throw Error('Native scale datum is not bracketed '+JSON.stringify(diagnostics));
 const spacing=ticks[lower].y-ticks[upper].y;if(spacing<15||spacing>40)throw Error('Native scale has insufficient pixel resolution '+JSON.stringify(diagnostics));
 const fraction=(datum-ticks[upper].y)/spacing,division=((label.number+anchor.index-upper-fraction)%50+50)%50;
 function sleeveMarks(side){const scores=[];for(let x=edge-160;x<=edge-2;x++){let ink=0;for(let k=10;k<=43;k++){const y=datum+side*k,bg=(pixel(im,x-4,y)+pixel(im,x+4,y))/2;if(pixel(im,x,y)<Math.min(125,bg*.65))ink++;}scores.push(ink);}return runs(scores,n=>n>=20).filter(r=>r.length<=5).map(r=>edge-160+mean(r));}
 // Reject housing silhouettes before the printed zero; only engraved
 // nonnegative marks to its right belong to this exposed sleeve segment.
 const onScale=x=>x>zeroLabel.x+zeroLabel.w;
 const whole=sleeveMarks(-1).filter(onScale),half=sleeveMarks(1).filter(onScale),lastWhole=whole.at(-1)??-Infinity,lastHalf=half.at(-1)??-Infinity;
 let sleeve=Math.max(0,whole.length-1)+(lastHalf>lastWhole?.5:0);if(!whole.length&&!half.length&&division>25)sleeve=-.5;
 const reading=Math.round((sleeve+division*.01)*1000)/1000;
 return {reading,sleeve_mm:sleeve,thimble_divisions:division,resolution_mm:.001,pixels_per_division:spacing,interpolation_pixels_per_micrometre:spacing/10,datum_y:datum,bevel_x:edge,anchor:{number:label.number,ocr_error:label.error,tick_y:anchor.y},bracketing_tick_y:[ticks[upper].y,ticks[lower].y],whole_tick_x:whole,half_tick_x:half};
}
let templates;
export function readNativeMicrometerCanvas(canvas){
 if(!canvas||canvas.dataset?.ulabBuildOnly==='1')throw Error('Pilot reference requires the actual rendered native-scale image (no numerical fallback)');
 const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;const c=copy.getContext('2d',{willReadFrequently:true});c.drawImage(canvas,0,0);templates??=makeNativeNumberTemplates(()=>document.createElement('canvas'));
 return readNativeMicrometerPixels(c.getImageData(0,0,copy.width,copy.height),templates);
}
