// The pilot policy sees native indications and RGBA-derived landmarks only.
// It has no world/camera pose, private marker position, specimen dimension or
// velocity API. Control points are used ONLY as public click targets.
import {faxen} from './physics.js';
const scaleValue=m=>(m.sleeve===null?-.5:m.sleeve)+m.division*.01;
const seconds=text=>Number(text.split(':')[0])*60+Number(text.split(':')[1]);
// Coarse inspection points transcribed from the public initial overview. They
// are not dimensions or target data. All front/look operations are reproducible.
const FOCUS={certificate:[.35859375,.6861111111111111],plate:[.6234375,.7222222222222222],temperature:[.53671875,.2125],timer:[.62890625,.42083333333333334],nameplate:[.26953125,.9041666666666667],scale:[.2625,.7486111111111111],station:[.26484375,.8125],sphere:[.3796875,.8486111111111111],upper:[.41953125,.32916666666666666],lower:[.421875,.6083333333333333],fall:[.48828125,.4236111111111111]};
export function createContactPolicy(io){
 if(!io)throw Error('Pilot requires actual native observations');io.requirePixels();
 const summary={chapters:[],readings:[],actions:[]};let step=0;
 const note=(name,caption)=>summary.chapters.push({name,caption,step,duration:3.4});
 const click=(action,id,turns)=>({action,...io.control(id),...(action==='turn'?{turns}:{})});
 function* inspect(id,zoom=4,horizontal=0,vertical=0){
  yield {action:'front'};const [focus_x,focus_y]=FOCUS[id];
  yield {action:'look',focus_x,focus_y,horizontal:horizontal-9,vertical:vertical-12,zoom:Math.min(10,zoom/1.05)};
  if(zoom>10.5)yield {action:'look',zoom:zoom/10.5};
 }
 function* move(right=0,down=0,lift=0){
  const n=Math.ceil(Math.max(Math.abs(right),Math.abs(down),Math.abs(lift))/240)||1;
  for(let i=0;i<n;i++)yield {action:'move',right:right/n,down:down/n,lift:lift/n,frame:'world'};
 }
 function* align(axis,horizontal){
  yield* inspect('station',10,horizontal);io.read('alignment-origin');
  yield* move(axis==='x'?6:0,axis==='y'?6:0);const pair=io.read('alignment-nudge');let after=pair.after;
  const pixelsPerMm=(after.sphere.x-pair.before.x)/6;
  if(Math.abs(pixelsPerMm)<4||Math.abs(pixelsPerMm)>25)throw Error('Public move did not provide a usable image calibration');
  for(let n=0;n<5;n++){
   const error=after.axis-after.sphere.x;if(Math.abs(error)<=1)break;
   const mm=Math.round(error/pixelsPerMm*20)/20;if(Math.abs(mm)>50)throw Error('Sphere is outside the visible jaw alignment region '+JSON.stringify({axis,pixelsPerMm,after,mm}));
   yield* move(axis==='x'?mm:0,axis==='y'?mm:0);after=io.read('alignment');
   if(n===4&&Math.abs(after.axis-after.sphere.x)>1)throw Error('Image-guided alignment did not converge');
  }
  summary.readings.push({source:'public nudge/image alignment',axis,pixelsPerMm,...after,pixel_checks:pair.pixel_checks});
 }
 function* run(){
  const id='ball:3';note('initial','Original viscometer and upright collision-limited micrometer.');
  yield* inspect('certificate');const certificate=io.read('certificate');summary.readings.push({source:'fully visible sphere certificate',...certificate});note('sphere-certificate','Visible certificate: sphere IDs and densities, without diameters.');
  yield* inspect('plate');const plate=io.read('plate');summary.readings.push({source:'fully visible apparatus plate',...plate});note('apparatus-plate','Tube bore, liquid density and g on the native apparatus plate.');
  yield* inspect('temperature',7);const temperature=io.read('temperature');summary.readings.push({source:'thermometer',temperature});note('temperature','Thermometer: '+temperature.value+' °C.');
  yield* inspect('upper',10);const upper=io.read('ruler:upper');note('upper-ruler','Upper native ruler index: approximately '+upper.value.toFixed(1)+' mm.');
  yield* inspect('lower',10);const lower=io.read('ruler:lower');note('lower-ruler','Lower native ruler index: approximately '+lower.value.toFixed(1)+' mm.');summary.readings.push({source:'index pixels and verified native ruler labels',upper,lower});
  yield* inspect('timer',3.5);yield click('press','timer:reset');yield {action:'wait',seconds:.02};const before=io.read('timer').text;yield {action:'wait',seconds:.02};
  if(io.read('timer').text!==before){yield click('press','timer:start');yield click('press','timer:reset');}note('timer-reset','Independent stopwatch reset.');
  yield* inspect('nameplate',12);const head=io.read('head');summary.readings.push({source:'visible raw-head calibration plate',...head});note('micrometer-nameplate','Raw axial micrometer: V '+head.angle+'°, flat pin Ø'+head.tipDiameter+' mm; 0.5 mm/rev, 0.01 mm graduations.');
  yield* inspect('scale',7);yield click('turn','micrometer:lock',-1);for(let i=0;i<3;i++)yield click('turn','micrometer:thimble',20);
  yield* inspect('scale',30);const unloaded=io.read('micrometer'),zero=scaleValue(unloaded);summary.readings.push({source:'unloaded native pixels',...unloaded});note('unloaded-zero','Unloaded sleeve '+unloaded.sleeve+' mm; thimble division '+unloaded.division+'.');
  yield* inspect('station',24);note('unloaded-faces','Empty flat pin contacts the two V slopes above their apex.');
  yield* inspect('scale',7);for(const t of [-20,-20,-10])yield click('turn','micrometer:thimble',t);
  yield* inspect('sphere',35,-55,15);yield click('pick',id);
  // Coarse clearance travel, followed by measured image alignment. These are
  // deliberately rounded transport moves, not a reconstructed specimen pose.
  yield* move(0,0,50);yield* move(0,-88,0);yield* move(-140,0,0);
  yield* align('x',0);yield* align('y',-55);yield* align('x',0);
  yield {action:'release'};yield {action:'wait',seconds:.2};
  yield* inspect('station',24);note('sphere-seated','Original sphere 3 released onto the symmetric V by gravity.');
  yield* inspect('scale',7);for(let i=0;i<3;i++)yield click('turn','micrometer:ratchet',20);
  yield* inspect('station',24);note('loaded-contact-front','Sphere 3 contacts the V slopes and upper flat pin.');
  yield* inspect('station',24,-55,18);note('loaded-contact-oblique','Oblique view of the same sphere between the V and reduced spindle tip.');
  yield* inspect('scale',30);const loaded=io.read('micrometer'),alpha=Number(head.angle)*Math.PI/360,a=Number(head.tipDiameter)/2,diameter=2*(scaleValue(loaded)-zero+a/Math.tan(alpha))/(1+1/Math.sin(alpha));summary.readings.push({source:'loaded native pixels',...loaded});note('loaded-scale','Raw axial sleeve '+loaded.sleeve+' mm; thimble division '+loaded.division+'.');
  if(!(diameter>0))throw Error('No positive contact reading');
  yield* inspect('scale',7);yield click('turn','micrometer:thimble',-14);
  yield* inspect('station',24,-55,15);yield click('pick',id);yield* move(0,0,4);yield* move(0,-35,0);
  yield* inspect('station',12,-55,15);note('sphere-withdrawn','The same sphere, held clear in front of the opened station.');
  // Static apparatus clearance route. Exact landing/size/eta are not inferred
  // from these movements: actual central motion and crossings are imaged below.
  yield* move(0,0,500);yield* move(285,0,0);yield* move(0,163,0);yield* move(0,0,-45);yield {action:'release'};
  yield {action:'wait',seconds:.2};yield* inspect('fall',2);note('sphere-falling','Same sphere falling centrally above the upper timing ring.');
  for(const marker of ['upper','lower']){
   yield* inspect('fall',2);const wide=io.read('fall');
   // Focus on the ACTUALLY DETECTED native index; no raycast camera pose is
   // exposed. Equal zoom and the same silhouette feature give equal offsets
   // from the two marks. The common offset cancels from the travelled distance.
   yield {action:'look',focus_x:490.5/1280,focus_y:(wide[marker]+.5)/720,zoom:3};let seen=false;
   for(let n=0;;n++){
    if(n>500)throw Error('No image-resolved timing event');const observed=io.read('timing');
    if(!observed.ball){yield {action:'wait',seconds:seen?.02:.5};continue;}seen=true;
    const gap=observed.index-(observed.ball.y+(observed.ball.height-1)/2);
    // Time the same fully visible lower silhouette just above each ring,
    // before the metal ring can obscure it. This is a legal common-offset
    // two-marker measurement, not an inferred centre behind an occluder.
    if(gap<=7){summary.readings.push({source:'RGBA matched silhouette event',marker,gap,...observed});note(marker+'-crossing','Fully visible lower sphere silhouette at the matched offset above the '+marker+' index.');break;}
    yield {action:'wait',seconds:gap>80?.5:gap>30?.2:gap>12?.05:.02};
   }
   yield* inspect('timer',3.5);yield click('press','timer:start');note(marker+'-timer',marker==='upper'?'Independent stopwatch started; simulation time was held during the view change.':'Independent stopwatch stopped; simulation time was held during the view change.');
  }
  yield* inspect('timer',4);const timerReading=io.read('timer'),display=timerReading.text,time=seconds(display);summary.readings.push({source:'visible stopped stopwatch',...timerReading});note('timed-display','Stopped stopwatch: '+display+'.');
  const rhoS=Number(certificate.rows.find(b=>b.id===id).density),L=upper.value-lower.value,D=Number(plate.tubeDiameter),rho=Number(plate.fluidDensity),g=Number(plate.gravity);
  const eta=(diameter/1000)**2*(rhoS-rho)*g*time*faxen(diameter,D)/(18*L/1000);summary.readings.push({source:'inversion of native readings',diameter,distance:L,time,eta});
  yield {action:'answer',eta:Number(eta.toFixed(4))};
 }
 const iterator=run();return {summary,next(){let result;try{result=iterator.next();}catch(error){console.error('Native reference stopped at public step '+step+': '+error.message);throw error;}if(result.done)return null;step++;summary.actions.push(structuredClone(result.value));return result.value;}};
}
