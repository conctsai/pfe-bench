export function keys(o,allowed,name='configuration'){
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('Invalid '+name);return o;
}
export function number(v,lo,hi,name){if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid '+name);return v;}
export function integer(v,lo,hi,name){number(v,lo,hi,name);if(!Number.isInteger(v))throw Error('Invalid '+name);return v;}
export function common(config,task){
 keys(config,['task','seed','instrument','initial','execution']);if(config.task!==task)throw Error('Unknown task');
 const seed=integer(config.seed??1,1,4294967295,'seed');keys(config.execution??{},['actionBudget'],'execution');
 if(config.execution?.actionBudget!==undefined)integer(config.execution.actionBudget,1,3000,'actionBudget');return seed;
}
