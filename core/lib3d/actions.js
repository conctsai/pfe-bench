import {validAction} from './schema.js';
// Task calls render after settling each action; never before dispatching a click.
export function createActions({stage,camera,handling,controls,clock}) {
  let step=0;
  function advance(seconds) {
    // Advance momentary button state together with the task's clock callbacks.
    const dt=1/(clock?.snapshot().hz??240);let remaining=seconds;
    while(remaining>1e-10){const d=Math.min(dt,remaining);clock?.advance?.(d);controls?.advance?.(d);remaining-=d;}
  }
  return {
    apply(a) {
      step++;
      if(!validAction(a))return; // No diagnostic or hidden value crosses this boundary.
      const target=['pick','turn','press'].includes(a.action)?stage.interaction.click(a,step):null;
      if(a.action==='look'||a.action==='front') {
        const focus=(a.focus_x!==undefined||a.focus_y!==undefined)?stage.interaction.focusPoint(a.focus_x??.5,a.focus_y??.5):null;
        camera.apply(a,focus);
      } else if(['pick','move','rotate','release'].includes(a.action))handling?.apply(a,target);
      else if(a.action==='turn'||a.action==='press') {const duration=controls?.apply(a,target);if(duration!==undefined)advance(duration);}
      else if(a.action==='wait')advance(a.seconds);
    },
    snapshot:()=>({step,click_log:stage.interaction.snapshot()}),
    restore(s){step=s.step;stage.interaction.restore(s.click_log);},
  };
}
