"""Operator-side 20/30 image policy. Never trims model text or tool history."""
import hashlib, json
from collections import Counter
from pathlib import Path

PLACEHOLDER='[Earlier observation image omitted from history.]'

class PromptCacheRecovery:
    """Rotate cache metadata only for the reviewed GLM invalid_prompt/1210 fault."""
    def __init__(self,path,base_key):
        self.path=Path(path);self.base_key=base_key;self.key=base_key;self.epoch=0
        saved=json.loads(self.path.read_text()) if self.path.exists() else {}
        if saved.get('baseKey')==base_key and isinstance(saved.get('activeKey'),str):
            self.key=saved['activeKey'];self.epoch=saved.get('epoch',0)

    def apply(self,body):
        if (body.get('model')=='glm-5.3-flash' and isinstance(self.key,str)
                and body.get('prompt_cache_key')==self.base_key):
            body['prompt_cache_key']=self.key

    def recover(self,body,raw):
        if body.get('model')!='glm-5.3-flash' or not isinstance(raw,bytes):return None
        if not isinstance(self.base_key,str) or body.get('prompt_cache_key')!=self.key:return None
        failure=None
        for line in raw.decode(errors='replace').splitlines():
            if not line.startswith('data:'):continue
            try:event=json.loads(line[5:])
            except ValueError:continue
            if event.get('type')=='response.completed':return None
            if event.get('type')=='response.failed':failure=event.get('response',{})
        if not failure or failure.get('status')!='failed':return None
        error=failure.get('error') or {}
        if error.get('code')!='invalid_prompt' or '"code":"1210"' not in str(error.get('message','')).replace(' ',''):return None
        # Never replace a usable response or discard a returned executable call.
        if any(item.get('type')=='function_call' for item in failure.get('output',[])):return None
        content={k:v for k,v in body.items() if k!='prompt_cache_key'}
        fingerprint=hashlib.sha256(json.dumps(content,sort_keys=True).encode()).hexdigest()
        previous=self.key;self.epoch+=1
        self.key='pfe-cache-recovery-'+hashlib.sha256((self.base_key+':'+str(self.epoch)).encode()).hexdigest()[:40]
        body['prompt_cache_key']=self.key
        assert fingerprint==hashlib.sha256(json.dumps({k:v for k,v in body.items() if k!='prompt_cache_key'},sort_keys=True).encode()).hexdigest()
        saved={'version':1,'baseKey':self.base_key,'activeKey':self.key,'epoch':self.epoch}
        self.path.parent.mkdir(parents=True,exist_ok=True);temp=self.path.with_suffix('.tmp')
        temp.write_text(json.dumps(saved));temp.replace(self.path)
        return {'reason':'reviewed_glm_invalid_prompt_1210','epoch':self.epoch,
                'previousKeySha256':hashlib.sha256(previous.encode()).hexdigest(),
                'activeKeySha256':hashlib.sha256(self.key.encode()).hexdigest(),
                'requestContentSha256':fingerprint,'requestContentUnchanged':True}

class ImageHistory:
    def __init__(self, path=None):
        self.path=Path(path) if path else None
        saved=json.loads(self.path.read_text()) if self.path and self.path.exists() else {}
        self.omitted=set(saved.get('omitted',[]));self.epoch=saved.get('epoch',0)
        self.byte_limit=saved.get('bodyByteLimit');self.active=[]
        self.reviewed_image_limit=saved.get('reviewedImageCountLimit')
        if self.reviewed_image_limit is not None and (type(self.reviewed_image_limit) is not int or not 1<=self.reviewed_image_limit<30):
            raise ValueError('Invalid reviewed image-count limit')

    def persist(self):
        if self.path:
            temp=self.path.with_suffix('.tmp')
            temp.write_text(json.dumps({'policy':'20/30','omitted':sorted(self.omitted),'epoch':self.epoch,'bodyByteLimit':self.byte_limit,'reviewedImageCountLimit':self.reviewed_image_limit}))
            temp.replace(self.path)

    def trim_bytes(self, body, rejected=False):
        """Only a demonstrated HTTP 413 enables a learned byte ceiling.

        Keep the newest frame and every original text/tool block. References
        captured before transport encoding retain stable original-image keys.
        """
        before=len(json.dumps(body).encode())
        if rejected:
            self.byte_limit=min(self.byte_limit or before, int(before*.85))
        if not self.byte_limit or before<=self.byte_limit:
            return None
        target=int(self.byte_limit*.8);size=before;removed=[]
        while len(self.active)>1 and size>target:
            key,item=self.active.pop(0)
            self.omitted.add(key);removed.append(key)
            typ='input_text' if item['type']=='input_image' else 'text'
            item.clear();item.update(type=typ,text=PLACEHOLDER)
            size=len(json.dumps(body).encode())
        if not removed:
            return None
        if 'messages' in body:
            def prune(value):
                if isinstance(value,dict):
                    if value.get('type')=='tool_result' and isinstance(value.get('content'),list):
                        value['content']=[x for x in value['content'] if not (isinstance(x,dict) and x.get('type')=='text' and x.get('text')==PLACEHOLDER)]
                    for child in value.values():prune(child)
                elif isinstance(value,list):
                    for child in value:prune(child)
            prune(body['messages'])
        self.epoch+=1;self.persist()
        return {'reason':'upstream_413' if rejected else 'previously_observed_body_limit',
                'beforeBytes':before,'afterBytes':len(json.dumps(body).encode()),
                'limitBytes':self.byte_limit,'targetBytes':target,
                'removedImages':len(removed),'remainingImages':len(self.active),
                'imageCompactionEpoch':self.epoch,'pixelsChanged':False,'textRemoved':False}

    def apply(self, body):
        found=[];occurrences=Counter()
        def visit(v,anchor='root'):
            if isinstance(v,dict):
                anchor=str(v.get('tool_use_id') or v.get('call_id') or v.get('id') or anchor)
                if v.get('type') in ('input_image','image'):
                    encoded=v.get('image_url') or v.get('source',{}).get('data','')
                    digest=hashlib.sha256(json.dumps(encoded,sort_keys=True).encode()).hexdigest()
                    base=anchor+':'+digest;occurrences[base]+=1
                    found.append((base+':'+str(occurrences[base]),v));return
                for child in v.values():visit(child,anchor)
            elif isinstance(v,list):
                for child in v:visit(child,anchor)
        visit(body.get('input',body.get('messages',[])))
        available=[pair for pair in found if pair[0] not in self.omitted]
        before=len(available);removed=[]
        while len(available)>=30:
            batch=available[:10];available=available[10:]
            self.omitted.update(key for key,_ in batch);removed.extend(key for key,_ in batch)
        capacity_removed=[]
        if self.reviewed_image_limit is not None and len(available)>self.reviewed_image_limit:
            batch=available[:-self.reviewed_image_limit];available=available[-self.reviewed_image_limit:]
            capacity_removed=[key for key,_ in batch]
            self.omitted.update(capacity_removed);removed.extend(capacity_removed)
        for key,item in found:
            if key in self.omitted:
                typ='input_text' if item['type']=='input_image' else 'text'
                item.clear();item.update(type=typ,text=PLACEHOLDER)
        # Claude Code later removes old image blocks from its own journal. An
        # operator placeholder must not disappear one turn at a time with that
        # native cleanup: omit the block outright, keeping all original text.
        removed_placeholders=0
        def prune_tool_results(v):
            nonlocal removed_placeholders
            if isinstance(v,dict):
                if v.get('type')=='tool_result' and isinstance(v.get('content'),list):
                    old=v['content']
                    v['content']=[x for x in old if not (isinstance(x,dict) and x.get('type')=='text' and x.get('text')==PLACEHOLDER)]
                    removed_placeholders+=len(old)-len(v['content'])
                for child in v.values():prune_tool_results(child)
            elif isinstance(v,list):
                for child in v:prune_tool_results(child)
        if 'messages' in body:prune_tool_results(body['messages'])
        if removed:self.epoch+=1
        self.active=available
        self.persist()
        return {'imagePolicy':'20/30','imageOmissionEncoding':'absent-tool-image-block' if 'messages' in body else 'placeholder','removedOperatorPlaceholders':removed_placeholders,'imagesBeforeWindow':len(found),'imagesBeforeBatch':before,'imagesAfterWindow':len(available),'imagesRemovedThisRequest':len(removed),'imageCompactionEpoch':self.epoch,'reviewedImageCountLimit':self.reviewed_image_limit,'reviewedCapacityRemovedImages':len(capacity_removed),'retainedImageBytes':sum(len(v.get('image_url',''))+len(v.get('source',{}).get('data','')) for _,v in available)}

def usage_from_stream(raw, anthropic=False):
    usage={}
    for line in raw.decode(errors='replace').splitlines():
        if not line.startswith('data:'):continue
        try:event=json.loads(line[5:])
        except ValueError:continue
        if anthropic:
            if event.get('type')=='message_start':usage.update(event.get('message',{}).get('usage',{}))
            elif event.get('type')=='message_delta':usage.update(event.get('usage',{}))
        elif event.get('type')=='response.completed':usage=event.get('response',{}).get('usage',{})
    if anthropic:
        cached=usage.get('cache_read_input_tokens');writes=usage.get('cache_creation_input_tokens')
        total=usage.get('input_tokens',0)+(cached or 0)+(writes or 0)
    else:
        cached=usage.get('input_tokens_details',{}).get('cached_tokens')
        writes=usage.get('input_tokens_details',{}).get('cache_write_tokens')
        total=usage.get('input_tokens',usage.get('prompt_tokens',0))
    return {'rawUsage':usage,'inputTokens':total,'cachedInputTokens':cached,'cacheWriteInputTokens':writes,'cacheReadRate':cached/total if cached is not None and total else None}

def history_fingerprints(body):
    def clean(v):
        if isinstance(v,dict):return {k:clean(x) for k,x in v.items() if k not in ('cache_control','prompt_cache_breakpoint')}
        if isinstance(v,list):return [clean(x) for x in v]
        return v
    return [hashlib.sha256(json.dumps(clean(item),sort_keys=True,separators=(',',':')).encode()).hexdigest() for item in body.get('input',body.get('messages',[]))]

def mark_previous_boundary(body, previous_items, anthropic=False):
    """Explicitly expose the last write boundary to providers with limited lookback."""
    items=body.get('messages' if anthropic else 'input',[])[:previous_items]
    for item in reversed(items):
        content=item.get('content',item.get('output',[]))
        if not isinstance(content,list):continue
        for block in reversed(content):
            if not isinstance(block,dict):continue
            allowed=('text','image','tool_result') if anthropic else ('input_text','input_image')
            if block.get('type') not in allowed:continue
            if anthropic:block['cache_control']={'type':'ephemeral'}
            else:block['prompt_cache_breakpoint']={'mode':'explicit'}
            return True
    return False
