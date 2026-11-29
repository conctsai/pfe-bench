// Pure image metrology for the VERTICAL native mechanical micrometer.
// Input: actual RGBA pixels and static font templates ONLY. No scene, camera,
// object transform, screw travel, specimen geometry, state, or scalar fallback.
// Rotate real pixels clockwise; sleeve is then left of the thimble as usual.
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const quantile=(a,q)=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor((b.length-1)*q)];};
function grey(image,rotate=false){
 const {width,height,data}=image;
 if(!Number.isInteger(width)||!Number.isInteger(height)||!data||data.length!==width*height*4)throw Error('Expected RGBA ImageData');
 const w=rotate?height:width,h=rotate?width:height,g=new Float32Array(w*h);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const k=(y*width+x)*4,j=rotate?x*w+height-1-y:y*w+x;g[j]=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];}
 return {w,h,g};
}
const pixel=(im,x,y)=>im.g[Math.max(0,Math.min(im.h-1,Math.round(y)))*im.w+Math.max(0,Math.min(im.w-1,Math.round(x)))];
function runs(values,active){const out=[];let r=[];for(let i=0;i<values.length;i++){if(active(values[i],i))r.push(i);else if(r.length){out.push(r);r=[];}}if(r.length)out.push(r);return out;}
function components(im,rect,debug=null){
 const [x0,y0,x1,y1]=rect.map(Math.round),w=x1-x0+1,h=y1-y0+1,mask=new Uint8Array(w*h);
 for(let y=0;y<h;y++){const bg=quantile(Array.from({length:w},(_,x)=>pixel(im,x+x0,y+y0)),.8),threshold=Math.min(125,bg*.65);for(let x=0;x<w;x++)mask[y*w+x]=pixel(im,x+x0,y+y0)<threshold?1:0;}
 const boxes=[];
 for(let k=0;k<mask.length;k++){
  if(mask[k]!==1)continue;mask[k]=2;const stack=[k],points=[];let loX=w,loY=h,hiX=0,hiY=0;
  while(stack.length){const p=stack.pop(),x=p%w,y=Math.floor(p/w);points.push([x+x0,y+y0]);loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,ix=yy*w+xx;if(xx>=0&&xx<w&&yy>=0&&yy<h&&mask[ix]===1){mask[ix]=2;stack.push(ix);}}
  }
  if(debug&&points.length>=3)debug.push({x:loX+x0,y:loY+y0,w:hiX-loX+1,h:hiY-loY+1,n:points.length});
  if(points.length>=3&&hiY-loY<58&&hiX-loX<75)boxes.push({x:loX+x0,y:loY+y0,w:hiX-loX+1,h:hiY-loY+1,points});
 }
 // At oblique cylindrical projections a thin engraved stroke may occupy
 // disconnected dark pixels. Group nearby ink fragments BEFORE height rejection;
 // do not substitute a numeral or relax the downstream sequence-confidence test.
 for(let changed=true;changed;){changed=false;
  outer:for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
   const a=boxes[i],b=boxes[j],dx=Math.max(a.x,b.x)-Math.min(a.x+a.w,b.x+b.w),dy=Math.max(a.y,b.y)-Math.min(a.y+a.h,b.y+b.h);
   if(dx>2||dy>2)continue;
   const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),right=Math.max(a.x+a.w,b.x+b.w),bottom=Math.max(a.y+a.h,b.y+b.h);
   boxes[i]={x,y,w:right-x,h:bottom-y,points:[...a.points,...b.points]};boxes.splice(j,1);changed=true;break outer;
  }
 }
 boxes.sort((a,b)=>a.x-b.x);const groups=[];
 for(const b of boxes){const a=groups.find(a=>b.x-(a.x+a.w)<12&&b.x>=a.x&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.5*Math.min(a.h,b.h));if(!a){groups.push({...b});continue;}const right=Math.max(a.x+a.w,b.x+b.w),bottom=Math.max(a.y+a.h,b.y+b.h);a.y=Math.min(a.y,b.y);a.w=right-a.x;a.h=bottom-a.y;a.points.push(...b.points);}
 return groups.filter(b=>b.h>=10&&b.w>=3&&b.w<75);
}
function normalized(box,shear=0){
 const a=new Float32Array(32*32),pts=new Set(box.points.map(([x,y])=>x+','+y));
 for(const [x,y]of box.points){const u=(x-box.x+.5)/box.w,v=(y-box.y+.5)/box.h+shear*(u-.5),ix=Math.max(0,Math.min(31,Math.floor(u*32))),iy=Math.floor(v*32);if(iy>=0&&iy<32)a[iy*32+ix]=1;}
 for(let j=0;j<32;j++)for(let i=0;i<32;i++){const u=(i+.5)/32,v=(j+.5)/32-shear*(u-.5),x=box.x+Math.min(box.w-1,Math.floor(u*box.w)),y=box.y+Math.floor(v*box.h);if(pts.has(x+','+y))a[j*32+i]=1;}
 return a;
}
export function makeNativeNumberTemplates(makeCanvas){
 return [0,5,10,15,20,25,30,35,40,45].map(number=>{
  const c=makeCanvas();c.width=100;c.height=80;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,100,80);ctx.font='46px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#000';ctx.fillText(String(number),8,40);
  const im=grey(ctx.getImageData(0,0,100,80)),parts=components(im,[0,0,99,79]),points=parts.flatMap(p=>p.points),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
  if(!points.length)throw Error('Static font template unavailable');return {number,pixels:normalized({x,y,w:Math.max(...xs)-x+1,h:Math.max(...ys)-y+1,points})};
 });
}
function identify(box,templates){
 const scores=templates.map(t=>{let error=Infinity;for(const shear of [-.15,-.075,0,.075,.15]){const p=normalized(box,shear);let e=0;for(let i=0;i<p.length;i++)e+=Math.abs(p[i]-t.pixels[i]);error=Math.min(error,e/p.length);}return {number:t.number,error};}).sort((a,b)=>a.error-b.error);
 return {...box,number:scores[0].number,error:scores[0].error,margin:scores[1].error-scores[0].error,scores};
}
// Jointly read the cyclic sequence of engraved major numerals. A narrow glyph
// may have an ambiguous top OCR choice, but all labels must still describe ONE
// five-division sequence. Nothing here knows a specimen or an expected reading.
export function resolveNativeTickSequence(anchors,nearest,majorIndices){
 const refuse=why=>{throw Error('Native thimble sequence: '+why);};
 if(!anchors.length||new Set(anchors.map(a=>a.index)).size!==anchors.length)refuse('missing or duplicate numbered ticks');
 if(majorIndices.length<2||majorIndices.slice(1).some((m,i)=>m-majorIndices[i]!==5))refuse('major marks must be five ticks apart');
 for(const a of anchors){
  if(!majorIndices.includes(a.index)||a.scores.length!==10||a.scores.some(s=>s.number%5!==0||s.number<0||s.number>45||!Number.isFinite(s.error)||s.error<0)||new Set(a.scores.map(s=>s.number)).size!==10)refuse('invalid glyph evidence');
 }
 const choices=[];
 for(let division=0;division<50;division++){
  const errors=anchors.map(a=>a.scores.find(s=>s.number===((division+nearest-a.index)%50+50)%50)?.error);
  if(errors.some(e=>e===undefined))continue;
  choices.push({division,error:mean(errors),excess:Math.max(...errors.map((e,i)=>e-Math.min(...anchors[i].scores.map(s=>s.error))))});
 }
 choices.sort((a,b)=>a.error-b.error);
 if(choices.length<2)refuse('unbracketed numeral alternatives');
 const best=choices[0],margin=choices[1].error-best.error;
 // At 32x32 normalized glyph resolution require a clear, joint ink match, and
// never force a confident contradictory label into the proposed sequence.
 if(best.error>.34||best.excess>.075||margin<.025)refuse('ambiguous or contradictory glyphs '+JSON.stringify(choices));
 if(anchors.length===1&&(best.error>.29||margin<.065||majorIndices.length<3))refuse('single numeral lacks sufficient independent context');
 return Object.freeze({division:best.division,error:best.error,margin,alternatives:choices});
}
function tickColumn(im,x,y0,y1){
 const contrast=[];for(let y=y0;y<=y1;y++){const bg=quantile(Array.from({length:13},(_,i)=>pixel(im,x,y+i-6)),.8);contrast.push(Math.max(0,bg-pixel(im,x,y)));}
 return runs(contrast,v=>v>32).filter(r=>r.length<9).map(r=>({y:y0+r.reduce((s,i)=>s+i*contrast[i],0)/r.reduce((s,i)=>s+contrast[i],0),strength:Math.max(...r.map(i=>contrast[i]))}));
}
export function readNativeMicrometerPixels(image,templates){
 if(image?.width!==1280||image?.height!==720)throw Error('Pixel reader requires a real 1280 × 720 frontal measuring frame');
 const im=grey(image,true),diagnostics={};
 const fail=reason=>{throw Error('Native micrometer pixels: '+reason+' '+JSON.stringify(diagnostics));};
 // Fixed-image framing windows locate INK, not a world coordinate or opening.
 const rows=[];
 for(let y=512;y<=716;y++){let score=0;for(let x=144;x<=184;x++)score+=Math.max(0,(pixel(im,x,y-5)+pixel(im,x,y+5))/2-pixel(im,x,y));rows.push({y,score});}
 const peak=rows.reduce((a,b)=>a.score>b.score?a:b);diagnostics.datumScore=Math.round(peak.score);
 if(peak.score<600)fail('sleeve datum absent or occluded');
 const band=rows.filter(r=>Math.abs(r.y-peak.y)<=2),datum=band.reduce((s,r)=>s+r.y*r.score,0)/band.reduce((s,r)=>s+r.score,0);diagnostics.datum=Math.round(datum*10)/10;
 let edge=0,edgeScore=-Infinity;
 for(let x=180;x<=380;x++){let score=0;for(let y=Math.round(datum-50);y<=Math.round(datum+50);y++)score+=Math.max(0,(pixel(im,x-3,y)+pixel(im,x+3,y))/2-pixel(im,x,y));if(score>edgeScore){edgeScore=score;edge=x;}}
 diagnostics.edge=edge;diagnostics.edgeScore=Math.round(edgeScore);if(edgeScore<800)fail('bevel lip absent');
 const y0=Math.round(datum-155),y1=Math.round(datum+155),columns=[6,16,26].map(dx=>({dx,marks:tickColumn(im,edge+dx,y0,y1)}));
 if(columns.some(c=>c.marks.length<7))fail('thimble ticks absent');
 const ticks=columns[0].marks.map(mark=>{
  const points=columns.map(col=>({x:col.dx,y:col.marks.reduce((a,b)=>Math.abs(a.y-mark.y)<Math.abs(b.y-mark.y)?a:b).y})).filter(p=>Math.abs(p.y-mark.y)<12);if(points.length!==3)return null;
  const mx=mean(points.map(p=>p.x)),my=mean(points.map(p=>p.y)),slope=points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/points.reduce((s,p)=>s+(p.x-mx)**2,0),y=my-slope*mx;
  const dx=80,predicted=y+slope*dx,ink=Math.min(...[-2,-1,0,1,2].map(d=>pixel(im,edge+dx,predicted+d))),bg=(pixel(im,edge+dx,predicted-7)+pixel(im,edge+dx,predicted+7))/2;
  return {y,slope,major:bg-ink>32};
 }).filter(Boolean).sort((a,b)=>a.y-b.y);
 const compact=b=>({number:b.number,error:Math.round(b.error*1000)/1000,margin:Math.round(b.margin*1000)/1000,x:b.x,y:b.y,w:b.w,h:b.h,scores:b.scores.map(s=>({number:s.number,error:Math.round(s.error*1000)/1000}))});
 diagnostics.components=[];
 const allLabels=components(im,[edge+120,datum-155,edge+195,datum+155],diagnostics.components).map(b=>identify(b,templates));
 const labels=allLabels.filter(b=>b.error<.34).sort((a,b)=>Math.abs(a.y+a.h/2-datum)-Math.abs(b.y+b.h/2-datum));
 diagnostics.ticks=ticks.map(t=>({y:Math.round(t.y*10)/10,major:t.major}));diagnostics.labels=allLabels.map(compact);
 if(!labels.length||ticks.length<9)fail('native thimble labels not recognized');
 const majors=ticks.map((t,index)=>({...t,index})).filter(t=>t.major),anchors=[];
 for(const label of labels){const anchor=majors.reduce((a,b)=>!a||Math.abs(b.y+b.slope*150-(label.y+label.h/2))<Math.abs(a.y+a.slope*150-(label.y+label.h/2))?b:a,null);if(anchor&&Math.abs(anchor.y+anchor.slope*150-(label.y+label.h/2))<14)anchors.push({label,anchor});}
 if(!anchors.length)fail('numbered major ticks do not match');
 const nearest=ticks.reduce((best,t,i)=>Math.abs(t.y-datum)<Math.abs(ticks[best].y-datum)?i:best,0);
 if(nearest===0||nearest===ticks.length-1)fail('datum is not bracketed');
 const spacing=(ticks[nearest+1].y-ticks[nearest-1].y)/2;
 if(spacing<15||spacing>32)fail('insufficient native tick resolution');
 diagnostics.anchors=anchors.map(({label,anchor})=>({index:anchor.index,label:compact(label)}));diagnostics.nearest=nearest;
 let consensus;try{consensus=resolveNativeTickSequence(anchors.map(({label,anchor})=>({index:anchor.index,scores:label.scores})),nearest,majors.map(m=>m.index));}catch(error){fail(error.message);}
 diagnostics.sequence={division:consensus.division,error:Math.round(consensus.error*1000)/1000,margin:Math.round(consensus.margin*1000)/1000};
 const division=consensus.division;
 function sleeveMarks(side){
  const start=Math.max(20,edge-230),scores=[];
  for(let x=start;x<=edge-3;x++){let ink=0;for(let k=10;k<=43;k++){const y=datum+side*k,bg=(pixel(im,x-4,y)+pixel(im,x+4,y))/2;if(pixel(im,x,y)<Math.min(125,bg*.65))ink++;}scores.push(ink);}
  return runs(scores,n=>n>=20).filter(r=>r.length<=5).map(r=>start+mean(r));
 }
 const whole=sleeveMarks(-1),half=sleeveMarks(1),sleeveLabels=components(im,[Math.max(10,edge-235),datum-135,edge-5,datum-60]).map(b=>identify(b,templates));
 diagnostics.whole=whole;diagnostics.half=half;diagnostics.sleeveLabels=sleeveLabels.map(compact);
 const zeroLabel=sleeveLabels.find(b=>b.number===0&&b.error<.31);
 if(whole.length+half.length>1&&!zeroLabel)fail('sleeve zero numeral absent');
 if(whole.length+half.length>1){const ordered=[...whole,...half].sort((a,b)=>a-b),spacings=ordered.slice(1).map((x,i)=>x-ordered[i]);if(spacings.some(x=>x<9||x>18))fail('half-mm sleeve marks inconsistent');}
 const lastWhole=whole.at(-1)??-Infinity,lastHalf=half.at(-1)??-Infinity;
 let sleeve=Math.max(0,whole.length-1)+(lastHalf>lastWhole?.5:0);
 if(!whole.length&&!half.length&&division>25)sleeve=-.5;
 // A rounded zero division can cover the next half-mm engraving at the lip.
 const ordered=[...whole,...half].sort((a,b)=>a-b);
 if(ordered.length>=2&&division<=5){const halfStep=mean(ordered.slice(1).map((x,i)=>x-ordered[i]));if(edge-ordered.at(-1)>halfStep*.65)sleeve+=.5;}
 const reading=Math.round((sleeve+division*.01)*100)/100;
 return Object.freeze({sleeve,division,reading,resolution_mm:.01,diagnostics});
}
