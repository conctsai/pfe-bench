import {common,keys} from '../shared/validate.js';
import {createCoupledWorld} from './coupled-world.js';

export function createWorld(config) {
 const seed=common(config,'induction-flux');
 const instrument=keys(config.instrument??{},['variant','hardening','minimal'],'instrument');
 for(const key of ['hardening','minimal'])
  if(instrument[key]!==undefined&&typeof instrument[key]!=='boolean')
   throw Error('Invalid instrument.'+key);
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=keys(config.initial??{},['positionMM','targetMM','speedMMS','gateS','power'],'initial');
 const power=initial.power??false;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 return createCoupledWorld(config,seed,variant,initial,power);
}
