import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {telescope,collimator,table,nativeAngle,add,mul,dot,sub,rad,wrap} from './geometry.js';
let initialized;
export const PITCH={'tele:coarse':10,'tele:fine':.2,'tele:pitch':.1,'tele:focus':.5,'coll:pitch':.1,'coll:yaw':.1,'coll:focus':.5,'slit:width':.02,'table:yaw':5,'level:0':.2,'level:1':.2,'level:2':.2,'tele:lock':1};
export async function createSpectrometerWorld(config){
 const spacing=config.task==='grating-spacing';
 const seed=common(config,spacing?'grating-spacing':'spectrometer'),rng=random(seed);
 const instrument=keys(config.instrument??{},spacing?['readout']:['readout','lines'],'instrument');
 const fields=['wavelength','theta','telePitch','teleFocus','collPitch','collYaw','collFocus','slitWidth','slitHeight','tableYaw','levels','circleZero','eccentricity','backlash','lock'];
 const initial=keys(config.initial??{},spacing?[...fields,'d']:fields,'initial');
 const readout=instrument.readout??'mechanical';
 if(!['mechanical','digital'].includes(readout))throw Error('Invalid readout');
 const value=(k,d,lo,hi)=>number(initial[k]??d,lo,hi,k),array=(k,d,lo,hi)=>{const a=initial[k]??d;if(!Array.isArray(a)||a.length!==d.length)throw Error('Invalid '+k);return a.map((v,i)=>number(v,lo,hi,k+'['+i+']'));};
 const lines=spacing?1000/value('d',1.6+rng()*1.7,1.6,3.3):number(instrument.lines??600,200,800,'lines');
 const wavelengths=[488,532,632.8];
 const wavelength=spacing?Number(value('wavelength',wavelengths[Math.floor(rng()*wavelengths.length)],420,700).toFixed(1)):value('wavelength',450+rng()*230,420,700);
 const jitter=(standard,extended)=>(rng()-.5)*(spacing?extended:standard);
 const s={
  task:config.task,seed,instrument:{readout,lines},wavelength,
  theta:value('theta',jitter(2,30),-165,165),
  telePitch:value('telePitch',jitter(.25,.8),-1,1),
  teleFocus:value('teleFocus',jitter(2,3),-2,2),
  collPitch:value('collPitch',jitter(.3,.8),-1,1),
  collYaw:value('collYaw',jitter(.4,1.2),-2,2),
  collFocus:value('collFocus',jitter(2,3),-2,2),
  slitWidth:value('slitWidth',.14+rng()*.12,0,.8),
  slitHeight:value('slitHeight',6,1,6),
  tableYaw:value('tableYaw',jitter(.6,8),-180,180),
  levels:array('levels',Array.from({length:3},()=>17+jitter(.3,.9)),15,19),
  circleZero:value('circleZero',110+rng()*50,0,360),
  eccentricity:array('eccentricity',[(rng()-.5)*.2,(rng()-.5)*.2],-.2,.2),
  backlash:value('backlash',readout==='mechanical'?.04:.01,0,.15),
  lock:value('lock',spacing&&rng()<.35?1:0,0,1),
  digitalZero:0,turns:{},power:true,autolamp:false,held:null,time:0,action_index:0,
  clicks:[],evidence:[],phase:'active',result:null,maxPenetration:0,
 };
 s.drive=s.theta;
 initialized??=RAPIER.init();await initialized;const w=new RAPIER.World({x:0,y:0,z:0});
 function capsule(){const b=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());return {b,c:w.createCollider(RAPIER.ColliderDesc.capsule(100,16),b)};}
 const tBody=capsule(),cBody=capsule();
 const ball=r=>{const b=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());return {b,c:w.createCollider(RAPIER.ColliderDesc.ball(r),b)};},tKnobs=[ball(10),ball(9),ball(8)],cKnobs=[ball(10),ball(9),ball(8.2)];
 function quaternion(from,to){const a=from,b=to,v=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],d=dot(a,b);if(d<-.999999)return {x:1,y:0,z:0,w:0};const scale=1/Math.sqrt(2*(1+d));return {x:v[0]*scale,y:v[1]*scale,z:v[2]*scale,w:(1+d)*scale};}
 function sync(){const t=telescope(s),c=collimator(s);for(const [body,g,offset]of [[tBody,t,20],[cBody,c,-5]]){const p=add(g.pivot,mul(g.axis,offset));body.b.setTranslation({x:p[0],y:p[1],z:p[2]},false);body.b.setRotation(quaternion([0,1,0],g.axis),false);}const set=(b,p)=>b.b.setTranslation({x:p[0],y:p[1],z:p[2]},false);set(tKnobs[0],add(t.pivot,add(mul(t.axis,30),mul(t.side,-23))));set(tKnobs[1],add(t.pivot,[-39*-Math.sin(rad(s.theta)),-39*Math.cos(rad(s.theta)),0]));set(tKnobs[2],add(t.reticle,add(mul(t.side,-18),mul(t.up,-16))));set(cKnobs[0],add(c.pivot,add(mul(c.axis,-30),mul(c.side,-24))));set(cKnobs[1],add(c.pivot,[41*Math.sin(rad(s.collYaw)),-41*Math.cos(rad(s.collYaw)),0]));set(cKnobs[2],add(c.slit,mul(c.side,-27)));w.propagateModifiedBodyPositionsToColliders();}
 function contact(){let d=1e3;for(const a of [tBody,...tKnobs])for(const b of [cBody,...cKnobs])d=Math.min(d,a.c.contactCollider(b.c,0)?.distance??1e3);return d;}
 function audit(){const g=table(s),distances=g.centers.map(p=>dot(sub(g.bottom,p),g.up)-3),penetration=Math.max(0,-contact(),-s.slitWidth,...distances.map(x=>-x));s.maxPenetration=Math.max(s.maxPenetration,penetration);return {max_penetration:penetration,max_recorded_penetration:s.maxPenetration,level_ball_contact_error:Math.max(...distances.map(Math.abs)),slit_clearance:s.slitWidth,trunnion_radial_clearance:.15,focus_radial_clearance:.5,vernier_min_edge_clearance:.4-Math.hypot(...s.eccentricity),arm_vertical_clearance:6,slit_layer_clearance:.1,angular_stop_margin:165-Math.abs(s.theta),housing_collision_penetration:Math.max(0,-contact())};}
 function swivel(delta){if(s.lock>=.8)return;const target=clamp(s.theta+delta,-165,165),start=s.theta,n=Math.max(1,Math.ceil(Math.abs(target-start)/.25));for(let i=1;i<=n;i++){const prior=s.theta;s.theta=start+(target-start)*i/n;sync();if(contact()<0){let lo=prior,hi=s.theta;for(let j=0;j<24;j++){s.theta=(lo+hi)/2;sync();if(contact()<0)hi=s.theta;else lo=s.theta;}s.theta=lo;sync();break;}}audit();}
 function turn(id,turns){if(s.held||!(id in PITCH))return;s.turns[id]=(s.turns[id]??0)+turns;
  if(id==='tele:fine'&&s.lock<.8){s.drive=clamp(s.drive+turns*PITCH[id],-165-s.backlash/2,165+s.backlash/2);const desired=clamp(s.theta,s.drive-s.backlash/2,s.drive+s.backlash/2);swivel(desired-s.theta);}
  else if(id==='tele:coarse'){swivel(turns*PITCH[id]);s.drive=s.theta;}
  else if(id==='tele:lock')s.lock=clamp(s.lock+turns,0,1);
  else if(id==='table:yaw')s.tableYaw=((s.tableYaw+turns*5+180)%360+360)%360-180;
  else if(id.startsWith('level:')){const i=Number(id.at(-1));s.levels[i]=clamp(s.levels[i]+turns*.2,15,19);}
  else {const fields={'tele:pitch':['telePitch',-1,1],'tele:focus':['teleFocus',-2,2],'coll:pitch':['collPitch',-1,1],'coll:yaw':['collYaw',-2,2],'coll:focus':['collFocus',-2,2],'slit:width':['slitWidth',0,.8]},v=fields[id];if(v){const before=s[v[0]];s[v[0]]=clamp(before+turns*PITCH[id],v[1],v[2]);sync();if(contact()<0)s[v[0]]=before;}}
  sync();audit();
 }
 function pick(id){if(['telescope','platform'].includes(id))s.held=id;}
 function rotate(a){if(s.held==='telescope'){swivel(a.roll??0);s.drive=s.theta;}if(s.held==='platform')s.tableYaw=((s.tableYaw+(a.roll??0)+180)%360+360)%360-180;sync();audit();}
 function move(d){if(s.held==='telescope')rotate({roll:(-Math.sin(rad(s.theta))*d[0]+Math.cos(rad(s.theta))*d[1])/210*180/Math.PI});if(s.held==='platform')rotate({roll:(-Math.sin(rad(s.tableYaw))*d[0]+Math.cos(rad(s.tableYaw))*d[1])/38*180/Math.PI});}
 function press(id){if(id==='lamp:power')s.power=!s.power;if(id==='tele:light')s.autolamp=!s.autolamp;if(id==='meter:zero'&&readout==='digital')s.digitalZero=s.theta+s.circleZero;}
 function answer(a){
  const measured=spacing?a.d:a.lambda,expected=spacing?1000/lines:s.wavelength,tolerance=spacing?.003:.005;
  const error=Number.isFinite(measured)?Math.abs(measured-expected)/expected:null;
  const ok=error!==null&&error<=tolerance;
  s.result={score:ok?1:0,submitted:a,relativeError:error};s.phase=ok?'success':'failure';
 }
 sync();if(contact()<0)throw Error('Initial optical tubes overlap');audit();return {state:s,turn,pick,rotate,move,press,swivel,advance(dt){s.time+=dt;},answer,audit,reading:which=>nativeAngle(s,which),release(){s.held=null;},destroy(){w.free();}};
}
