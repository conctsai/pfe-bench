import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, quantize, randomSource, stokesEinstein, brownianStep, expose, imageCentroid, displacementMoments, linkCentroids, pointSpreadSigma, sharpness, lineDensity} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'brownian-diffusion');
 const instrument = config.instrument === undefined ? {} : config.instrument;
 keys(instrument, ['variant'], 'instrument');
 const variant = instrument.variant === undefined ? (seed % 2 ? 'bench' : 'module') : instrument.variant;
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid variant');
 const initial = config.initial === undefined ? {} : config.initial;
 keys(initial, ['power','slide','focusUm','cursorA','cursorB','intervalS','lag'], 'initial');
 const setting = (key, fallback, range) => {
  const v = initial[key] === undefined ? fallback : number(initial[key], range.min, range.max, 'initial.'+key);
  if (Math.abs(v - quantize(v, range.step)) > 1e-7) throw Error('Unrepresentable initial.'+key);
  return v;
 };
 const power = initial.power === undefined ? false : initial.power;
 const slide = initial.slide === undefined ? 'calibration' : initial.slide;
 if (typeof power !== 'boolean') throw Error('Invalid initial.power');
 if (!['calibration','sample'].includes(slide)) throw Error('Invalid initial.slide');
 const state = {
  phase:'active', action_index:0, clicks:[], result:null, variant, power, slide,
  t:0, focusUm:setting('focusUm', 1.2, G.focus),
  cursorA:setting('cursorA', 96, G.cursor), cursorB:setting('cursorB', 420, G.cursor),
  intervalS:setting('intervalS', .25, G.interval), lag:setting('lag', 1, G.lag),
  frame:0, frameCount:0, recording:false, message:'READY', winding:{}
 };
 const controls = {focus:['focusUm',G.focus],cursorA:['cursorA',G.cursor],cursorB:['cursorB',G.cursor],interval:['intervalS',G.interval],frame:['frame',G.frame],lag:['lag',G.lag]};
 for (const [id,[key,r]] of Object.entries(controls)) state.winding[id] = state[key]/r.pitch;

 // Specimen and optical parameters stay closure-private. There is no D meter.
 const rng = randomSource(seed);
 const diffusion = stokesEinstein(G.temperatureK, .00085+.00008*rng.uniform(), .37+.24*rng.uniform());
 const scale = .18+.045*rng.uniform();
 const velocity = [.60+.12*rng.uniform(), -.24-.08*rng.uniform()];
 const focalPlane = -.7+1.4*rng.uniform(), originPx = 116+12*rng.uniform();
 const ticks = Array.from({length:5}, (_,i) => quantize(originPx+i*G.micrometerDivisionUm/scale, .05));
 let positions = Array.from({length:G.particles}, (_,i) => [
  ((i%3)-1)*11+(rng.uniform()-.5)*2,
  (Math.floor(i/3)-1.5)*9+(rng.uniform()-.5)*2
 ]);
 let frames = [], spotFrames = [], lastTracks = [], pending = 0, destroyed = false;
 let momentKey = '', cachedMoments;
 const psf = () => quantize(pointSpreadSigma(state.focusUm-focalPlane), .05);
 const sigmaLocalization = () => .48+.12*(psf()-1.25);
 function alive() { if (destroyed) throw Error('World destroyed'); }
 function active() { alive(); if (state.phase !== 'active') throw Error('Session ended'); }
 function driftFor(dt) {
  // Do not consume new random samples for sub-nanosecond round-off residue.
  if (dt > 1e-9) positions = positions.map(p => brownianStep(p,dt,diffusion,velocity,rng.normal,G.chamberHalfWidthUm));
 }
 function stop() { state.recording=false; driftFor(pending); pending=0; }
 function clear() {
  stop(); frames=[]; spotFrames=[]; lastTracks=[]; momentKey='';
  state.frame=0; state.frameCount=0; state.winding.frame=0;
 }
 function turn(id, turns) {
  active(); number(turns,-20,20,'turns');
  if (!controls[id]) return false;
  if (id==='frame' && state.recording) return false;
  const [key,r] = controls[id];
  const max = id==='frame' ? Math.max(0,state.frameCount-1) : r.max;
  const next = clamp(quantize(state[key]+turns*r.pitch,r.step),r.min,max);
  if (next !== state[key] && ['focus','interval'].includes(id)) clear();
  state[key]=next; state.winding[id]=next/r.pitch;
  state.message='READY';
  return true;
 }
 function press(id) {
  active();
  if (id==='power') { stop(); state.power=!state.power; }
  else if (id==='slide') { clear(); state.slide=state.slide==='calibration'?'sample':'calibration'; }
  else if (id==='clear') { clear(); state.message='BUFFER EMPTY'; }
  else if (id==='record') {
   if (state.recording) { stop(); state.message='HELD'; }
   else if (!state.power || state.slide!=='sample') state.message='SELECT SAMPLE / POWER ON';
   else if (psf()>G.trackingMaxSigmaPx) state.message='FOCUS REQUIRED';
   else { clear(); state.recording=true; state.message='RECORDING'; }
  } else return false;
  return true;
 }
 function capture() {
  const spots = positions.map((p,i) => {
   const f=expose(p,state.intervalS,G.exposureS,diffusion,velocity,rng.normal,G.chamberHalfWidthUm);
   positions[i]=f.end;
   return imageCentroid(f.image,scale,sigmaLocalization(),rng.normal,G.pixels);
  });
  const linked=linkCentroids(lastTracks,spots,36*Math.sqrt(state.intervalS),psf());
  if (!lastTracks.length) lastTracks=linked.map(p=>p?[...p]:null);
  else linked.forEach((p,i)=>{if(p)lastTracks[i]=[...p];});
  frames.push(linked); spotFrames.push(spots);
  state.frameCount=frames.length; state.frame=frames.length-1; state.winding.frame=state.frame/G.frame.pitch;
  if (frames.length===G.bufferFrames) { state.recording=false; state.message='BUFFER FULL / HELD'; }
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  state.t += seconds;
  if (state.recording) {
   pending += seconds;
   while (state.recording && pending+1e-9>=state.intervalS) {
    pending=Math.max(0,pending-state.intervalS); capture();
   }
   if (!state.recording) { driftFor(pending); pending=0; }
  } else driftFor(seconds);
 }
 function read() {
  alive();
  const sigma=psf(), on=state.power, cal=state.slide==='calibration';
  const key=state.frameCount+':'+state.lag;
  if (key!==momentKey || !cachedMoments) { cachedMoments=displacementMoments(frames,state.lag); momentKey=key; }
  let image={kind:'dark'};
  if (on && cal) image={kind:'calibration',sigmaPx:sigma,ticks:[...ticks]};
  if (on && !cal) image={
   kind:'sample', sigmaPx:sigma,
   spots:state.frameCount ? spotFrames[state.frame] : positions.map(p=>imageCentroid(p,scale,0,()=>0,G.pixels)),
   tracks:state.frameCount ? frames[state.frame] : [],
   trails:frames.slice(Math.max(0,state.frame-15),state.frame+1)
  };
  return structuredClone({
   power:on, slide:state.slide, focusUm:state.focusUm, sharp:on?sharpness(sigma):null,
   cursorA:state.cursorA, cursorB:state.cursorB,
   densityA:on&&cal?lineDensity(state.cursorA,[ticks[0],ticks[4]],sigma):null,
   densityB:on&&cal?lineDensity(state.cursorB,[ticks[0],ticks[4]],sigma):null,
   intervalS:state.intervalS, exposureS:G.exposureS, lag:state.lag, tauS:quantize(state.lag*state.intervalS,.001),
   recording:state.recording, frameCount:state.frameCount, frame:state.frame,
   timeS:quantize(state.frame*state.intervalS,.001), status:state.message,
   moments:on&&!cal?cachedMoments:{pairs:0,mx:null,my:null,r2:null}, image
  });
 }
 function answer(action) {
  active(); keys(action,['action','diffusion'],'answer');
  if (action.action!=='answer') throw Error('Invalid answer action');
  const submitted=number(action.diffusion,-Number.MAX_VALUE,Number.MAX_VALUE,'diffusion');
  const ok=Math.abs(submitted-diffusion)<=Math.max(G.tolerance.absolute,G.tolerance.relative*diffusion);
  state.result={correct:ok,submitted:{diffusion:submitted},checks:{diffusion:ok}};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
