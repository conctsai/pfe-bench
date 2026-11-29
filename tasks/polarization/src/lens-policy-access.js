// Author policies get mechanical control state, not the unknown specimen or
// grading state. Rendered metrology channels are supplied separately.
export function lensPolicyState(state){
 const visible=new Set(['task','instrument','devices','held','power','action_index','referenceSummary']);
 return new Proxy(state,{
  get(s,key){if(!visible.has(key))throw Error('Lens policy cannot read private '+String(key));return s[key];},
  set(s,key,value){if(key!=='referenceSummary')throw Error('Policy may only write its author summary');s[key]=value;return true;},
 });
}
