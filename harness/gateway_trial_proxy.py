"""Two-tool relay for frozen Responses / Anthropic trial specifications."""
import argparse, asyncio, secrets, base64, hashlib, json, os, time
from pathlib import Path
from aiohttp import web, ClientSession, ClientTimeout, ClientError
from recovery import response_items, unexposed, reject_batch, retryable_status, IncompleteStream, normalize_stream, to_object
from responses_audit_proxy import ALLOWED, map_names, codex_stream, audit_response
from cache_history import ImageHistory, PromptCacheRecovery, usage_from_stream, history_fingerprints, mark_previous_boundary
from image_transport import encode_transport_images, WEBP_PROFILE

def redact(v):
    if isinstance(v,dict):
        if v.get('type')=='base64' and 'data' in v:
            return {**v,'data':{'sha256':hashlib.sha256(v['data'].encode()).hexdigest(),'characters':len(v['data'])}}
        return {k:redact(x) for k,x in v.items()}
    if isinstance(v,list):return [redact(x) for x in v]
    if isinstance(v,str) and v.startswith('data:image/'):
        return {'image_data_url_sha256':hashlib.sha256(v.encode()).hexdigest(),'characters':len(v)}
    return v

def images(v):
    if isinstance(v,dict):return int(v.get('type') in ('input_image','image'))+sum(images(x) for x in v.values())
    if isinstance(v,list):return sum(images(x) for x in v)
    return 0

def archive_images(value,directory):
    if isinstance(value,dict):
        source=value.get('source',{})
        if value.get('type')=='image' and source.get('type')=='base64':
            raw=base64.b64decode(source['data']);suffix='.webp' if source.get('media_type')=='image/webp' else '.png'
        elif value.get('type')=='input_image' and isinstance(value.get('image_url'),str) and value['image_url'].startswith('data:image/'):
            url=value['image_url'];raw=base64.b64decode(url.split(',',1)[1]);suffix='.webp' if url.startswith('data:image/webp;') else '.png'
        else:raw=None
        if raw is not None:
            directory.mkdir(exist_ok=True);path=directory/(hashlib.sha256(raw).hexdigest()+suffix)
            if not path.exists():path.write_bytes(raw)
        for child in value.values():archive_images(child,directory)
    elif isinstance(value,list):
        for child in value:archive_images(child,directory)

def limit_images(body,maximum=20,byte_budget=3*1024*1024):
    found=[]
    def collect(v):
        if isinstance(v,dict):
            if v.get('type') in ('input_image','image'):found.append(v)
            else:
                for value in v.values():collect(value)
        elif isinstance(v,list):
            for value in v:collect(value)
    collect(body);keep=set();size=0
    for item in reversed(found):
        cost=len(item.get('image_url',''))+len(item.get('source',{}).get('data',''))
        if len(keep)<maximum and (size+cost<=byte_budget or not keep):keep.add(id(item));size+=cost
        else:break
    for item in found:
        if id(item) not in keep:
            typ='input_text' if item['type']=='input_image' else 'text'
            item.clear();item.update(type=typ,text='[Earlier observation image omitted from the recent-image window.]')
    return {'imagesBeforeWindow':len(found),'imagesAfterWindow':len(keep),'retainedImageBytes':size,'imageWindowMaximum':maximum,'imageByteBudget':byte_budget}

def limit_cache_controls(body,maximum=4):
    # Cache annotations affect reuse only, not model-visible content. Retain the
    # newest breakpoints, including tool/system/message blocks in prefix order.
    found=[]
    def visit(v):
        if isinstance(v,dict):
            if 'cache_control' in v:found.append(v)
            for key,x in v.items():
                if key!='cache_control':visit(x)
        elif isinstance(v,list):
            for x in v:visit(x)
    for key in ['tools','system','messages']:visit(body.get(key,[]))
    if 'cache_control' in body:found.append(body)
    for item in found[:-maximum]:item.pop('cache_control',None)
    return {'cacheControlsBefore':len(found),'cacheControlsAfter':min(maximum,len(found))}

# Codex CLI 0.154 sends this final message for local context compaction.
COMPACT_PROMPT = """You are performing a CONTEXT CHECKPOINT COMPACTION. Create a handoff summary for another LLM that will resume the task.

Include:
- Current progress and key decisions made
- Important context, constraints, or user preferences
- What remains to be done (clear next steps)
- Any critical data, examples, or references needed to continue

Be concise, structured, and focused on helping the next LLM seamlessly continue the work.
"""

def native_compaction(body, registered):
    history = body.get('input')
    if not registered or body.get('tools') != [] or not isinstance(history, list) or not history:
        return False
    return history[-1] == {'type':'message','role':'user','content':[{'type':'input_text','text':COMPACT_PROMPT}]}

PARAMETER_BOUNDS = frozenset(('minimum','maximum','exclusiveMinimum','exclusiveMaximum',
                              'minLength','maxLength','minItems','maxItems'))

def restore_parameter_bounds(target, public):
    """Restore only public bounds removed by a native client's schema conversion."""
    if not isinstance(target,dict) or not isinstance(public,dict):
        if target != public:raise ValueError('Public tool schema structure differs from native schema')
        return
    for key in PARAMETER_BOUNDS:
        if key in public:target[key]=public[key]
        else:target.pop(key,None)
    # Property names are data, not schema keywords (a property may be named
    # "minimum"). Only descend through actual JSON Schema child locations.
    for key in ('properties','patternProperties','$defs','definitions','dependentSchemas'):
        for name,child in public.get(key,{}).items():
            if name not in target.get(key,{}):raise ValueError('Missing public schema property: '+name)
            restore_parameter_bounds(target[key][name],child)
    for key in ('items','additionalItems','contains','additionalProperties','not',
                'if','then','else','propertyNames','unevaluatedProperties'):
        if key in public and isinstance(public[key],dict):
            if key not in target:raise ValueError('Missing public schema child: '+key)
            restore_parameter_bounds(target[key],public[key])
    for key in ('allOf','anyOf','oneOf','prefixItems','items'):
        if isinstance(public.get(key),list):
            if not isinstance(target.get(key),list) or len(target[key])!=len(public[key]):
                raise ValueError('Public schema alternatives differ: '+key)
            for actual,expected in zip(target[key],public[key]):restore_parameter_bounds(actual,expected)

def public_tool_schemas(document):
    schemas={'mcp__ulab__'+tool['name']:tool['inputSchema'] for tool in document['tools']}
    if set(schemas)!=ALLOWED:raise ValueError('Public schema snapshot must contain only the declared tools')
    return schemas

def prepare(body,spec,public_schemas=None):
    original=body.get('tools',[]);normalized=[]
    anthropic=spec['url'].endswith('/messages')
    for t in original:
        if t.get('type')=='namespace':
            normalized += [{**child,'name':t['name']+'__'+child['name']} for child in t.get('tools',[])]
        else:normalized.append(t)
    body['tools']=[t for t in normalized if t.get('name') in ALLOWED and (anthropic or t.get('type')=='function')]
    if public_schemas is not None:
        for tool in body['tools']:
            restore_parameter_bounds(tool['input_schema' if anthropic else 'parameters'],public_schemas[tool['name']])
    if not anthropic:body['input']=map_names(body.get('input',[]))
    # Only configuration fields, never the template's placeholder task text.
    keys=['model','thinking','output_config','max_tokens'] if anthropic else ['model','reasoning','max_output_tokens','prompt_cache_key']
    for key in keys:
        if key in spec['body']:body[key]=spec['body'][key]
    return body,[t.get('name',t.get('type')) for t in original]

def audit_anthropic(raw):
    found=set()
    for line in raw.decode(errors='replace').splitlines():
        if not line.startswith('data:'):continue
        try:e=json.loads(line[5:])
        except ValueError:continue
        blocks=[e.get('content_block',{})]+e.get('message',{}).get('content',[])
        for block in blocks:
            if block.get('type') in ('tool_use','server_tool_use'):
                name=block.get('name')
                if block['type']!='tool_use' or name not in ALLOWED:raise ValueError('Unexposed tool: '+str(name))
                found.add(name)
    return sorted(found)

async def main():
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,required=True);p.add_argument('--spec',type=Path,required=True);p.add_argument('--log-dir',type=Path,required=True);p.add_argument('--capture-only',action='store_true');p.add_argument('--tool-schemas',type=Path);a=p.parse_args()
    spec=json.loads(a.spec.read_text());anthropic=spec['url'].endswith('/messages');a.log_dir.mkdir(parents=True,exist_ok=True);counter=0
    public_schemas=public_tool_schemas(json.loads(a.tool_schemas.read_text())) if a.tool_schemas else None
    bounds_policy={'version':'public-schema-bounds-v1','sha256':hashlib.sha256(a.tool_schemas.read_bytes()).hexdigest()} if a.tool_schemas else None
    history=ImageHistory(a.log_dir/'image-policy-state.json');previous_fingerprints=[];registered=False
    cache_recovery=PromptCacheRecovery(a.log_dir/'prompt-cache-recovery.json',spec.get('body',{}).get('prompt_cache_key'))
    # No total request timer. Detect only an actually idle network connection.
    async with ClientSession(timeout=ClientTimeout(total=None,sock_connect=30,sock_read=600)) as http:
        async def handle(request):
            nonlocal counter, previous_fingerprints, registered
            relay_token = os.environ.get('PFE_RELAY_TOKEN')
            if relay_token:
                supplied = request.headers.get('x-api-key') if anthropic else None
                supplied = supplied or request.headers.get('Authorization', '').removeprefix('Bearer ')
                if not secrets.compare_digest(supplied, relay_token):
                    raise web.HTTPUnauthorized()
            counter+=1;n=counter;started=time.time();stream=None
            incoming=await request.json();wants_stream=incoming.get('stream',False)
            compact=not anthropic and native_compaction(incoming, registered)
            body,names=prepare(incoming,spec,public_schemas)
            cache_recovery.apply(body)
            if compact:body['tool_choice']='none'
            window=history.apply(body)
            # Some PNG scenes exceed the upstream limit even after optimization.
            # Use one fixed lossless codec throughout a relay, preserving pixels
            # and prefix bytes between the user's 20/30 image batches.
            if not anthropic:
                window.update(encode_transport_images(body, profile=WEBP_PROFILE))
            byte_eviction=history.trim_bytes(body)
            if byte_eviction:
                window.update(imageByteEvictions=[byte_eviction],imagesAfterWindow=byte_eviction['remainingImages'],imageCompactionEpoch=history.epoch)
                window['imagesRemovedThisRequest']+=byte_eviction['removedImages']
            if anthropic:window.update(limit_cache_controls(body))
            fingerprints=history_fingerprints(body);common=0
            for old,new in zip(previous_fingerprints,fingerprints):
                if old!=new:break
                common+=1
            window.update(previousHistoryItems=len(previous_fingerprints),matchingHistoryPrefixItems=common,historyItems=len(fingerprints))
            window['previousBoundaryMarked']=False
            if previous_fingerprints and common==len(previous_fingerprints):
                if anthropic or body['model']=='gpt-6-astra':
                    window['previousBoundaryMarked']=mark_previous_boundary(body,len(previous_fingerprints),anthropic)
            if anthropic:window.update(limit_cache_controls(body))
            previous_fingerprints=fingerprints
            headers={'Authorization':'Bearer '+os.environ['ULAB_GATEWAY_TOKEN'],'Content-Type':'application/json',**spec.get('headers',{})}
            if anthropic:
                headers['x-api-key']=os.environ['ULAB_GATEWAY_TOKEN'];headers['anthropic-version']=request.headers.get('anthropic-version','2023-06-01')
                if request.headers.get('anthropic-beta'):headers['anthropic-beta']=request.headers['anthropic-beta']
            record={'request':n,'model':body['model'],'protocol':'anthropic' if anthropic else 'responses','receivedTools':names,'exposedTools':[t['name'] for t in body['tools']],'inputImages':images(body),'started':started,'routingHeaders':spec.get('headers',{}),'reasoning':body.get('reasoning') or body.get('output_config'),'maxOutputTokens':body.get('max_output_tokens',body.get('max_tokens'))}
            record['contextCompaction']=compact
            if cache_recovery.epoch:record['promptCacheRecoveryEpoch']=cache_recovery.epoch
            if bounds_policy:record['parameterBoundsPolicy']=bounds_policy
            record.update(window)
            record['requestBodyBytes']=len(json.dumps(body).encode())
            archive_images(body,a.log_dir/'image-assets')
            (a.log_dir/f'{n:04d}-request.json').write_text(json.dumps(redact(body),indent=2))
            try:
                if not compact and set(record['exposedTools'])!=ALLOWED:
                    raise ValueError('All declared ULAB tools must be registered before a trial request is forwarded')
                if not compact:registered=True
                if a.capture_only:
                    record['captureOnly']=True
                    if not anthropic and os.environ.get('ULAB_PREFLIGHT_OBSERVE')=='1':
                        record['syntheticToolSmoke']=True
                        item={'type':'function_call','id':'preflight-item-'+str(n),'call_id':'preflight-call-'+str(n),'name':'mcp__ulab__observe' if n==1 else 'mcp__ulab__act','arguments':json.dumps({} if n==1 else {'action':'front'})} if n<=2 else {'type':'message','id':'preflight-message','status':'completed','role':'assistant','content':[{'type':'output_text','text':'Preflight complete.','annotations':[]}]}
                        obj={'id':'preflight-response-'+str(n),'object':'response','created_at':int(time.time()),'status':'completed','model':body['model'],'output':[item],'usage':{'input_tokens':0,'output_tokens':0,'total_tokens':0}}
                        return web.Response(body=codex_stream(normalize_stream(json.dumps(obj).encode(),False)),content_type='text/event-stream')
                    if anthropic and os.environ.get('ULAB_PREFLIGHT_OBSERVE')=='1':
                        record['syntheticToolSmoke']=True
                        block={'type':'tool_use','id':'preflight-observe','name':'mcp__ulab__observe','input':{}} if n==1 else {'type':'tool_use','id':'preflight-act','name':'mcp__ulab__act','input':{'action':'front'}} if n==2 else {'type':'text','text':'Preflight complete.'}
                        events=[('message_start',{'type':'message_start','message':{'id':'preflight-'+str(n),'type':'message','role':'assistant','model':body['model'],'content':[],'stop_reason':None,'stop_sequence':None,'usage':{'input_tokens':0,'output_tokens':0}}}),('content_block_start',{'type':'content_block_start','index':0,'content_block':block}),('content_block_stop',{'type':'content_block_stop','index':0}),('message_delta',{'type':'message_delta','delta':{'stop_reason':'tool_use' if n==1 else 'end_turn','stop_sequence':None},'usage':{'output_tokens':0}}),('message_stop',{'type':'message_stop'})]
                        if n<=2:
                            tool_input=block['input'];block['input']={}
                            events.insert(2,('content_block_delta',{'type':'content_block_delta','index':0,'delta':{'type':'input_json_delta','partial_json':json.dumps(tool_input)}}))
                        if n==2:events[-2][1]['delta']['stop_reason']='tool_use'
                        if n>2:
                            events[1][1]['content_block']['text']=''
                            events.insert(2,('content_block_delta',{'type':'content_block_delta','index':0,'delta':{'type':'text_delta','text':'Preflight complete.'}}))
                        return web.Response(text=''.join('event: '+name+'\ndata: '+json.dumps(value)+'\n\n' for name,value in events),content_type='text/event-stream')
                    return web.json_response({'error':{'type':'capture_complete','message':'Local request captured; no model call sent'}},status=400)
                if wants_stream:
                    stream=web.StreamResponse(status=200,headers={'Content-Type':'text/event-stream','Cache-Control':'no-cache'})
                    await stream.prepare(request)
                record['attempts']=[]
                for attempt in range(1,5):
                    raw=None
                    attempt_record={'attempt':attempt};record['attempts'].append(attempt_record)
                    (a.log_dir/f'{n:04d}-attempt-{attempt}-request.json').write_text(json.dumps(redact(body),indent=2))
                    try:
                        async def exchange():
                            async with http.post(spec['url'],json=body,headers=headers) as upstream:
                                return upstream.status,upstream.headers.get('Content-Type',''),await upstream.read()
                        read=asyncio.create_task(exchange())
                        try:
                            while not read.done():
                                done,_=await asyncio.wait([read],timeout=15)
                                if not done and stream is not None:await stream.write(b': ulab connection keepalive\n\n')
                            status,content_type,raw=read.result()
                        finally:
                            if not read.done():read.cancel()
                        record['upstreamStatus']=status;attempt_record['status']=status
                        (a.log_dir/f'{n:04d}-attempt-{attempt}-response.txt').write_bytes(raw)
                        if status!=200:
                            if status==413 and attempt<4:
                                eviction=history.trim_bytes(body,rejected=True)
                                if eviction:
                                    attempt_record['imageByteEviction']=eviction
                                    record.setdefault('imageByteEvictions',[]).append(eviction)
                                    record.update(inputImages=images(body),imagesAfterWindow=images(body),
                                                  requestBodyBytes=len(json.dumps(body).encode()),imageCompactionEpoch=history.epoch)
                                    record['imagesRemovedThisRequest']+=eviction['removedImages']
                                    previous_fingerprints=history_fingerprints(body)
                                    (a.log_dir/f'{n:04d}-request.json').write_text(json.dumps(redact(body),indent=2))
                                    continue
                            if retryable_status(status,raw):raise IncompleteStream('Transient upstream HTTP '+str(status)+': '+raw.decode(errors='replace')[:400])
                            raise ValueError('Upstream HTTP '+str(status)+': '+raw.decode(errors='replace')[:800])
                        raw=normalize_stream(raw,anthropic)
                        record.update(usage_from_stream(raw,anthropic))
                        items=response_items(raw,anthropic)
                        if compact and any(i.get('type') not in ('reasoning','message') for i in items):
                            raise ValueError('Unexpected output item in text-only context compaction')
                        bad=unexposed(items,anthropic)
                        if bad:
                            attempt_record['rejectedTools']=bad
                            if attempt==4:raise ValueError('Undeclared tool calls after three corrective results: '+str(bad))
                            attempt_record['toolErrorResult']=reject_batch(body,items,anthropic)
                            continue
                        record['outputTools']=audit_anthropic(raw) if anthropic else audit_response(raw)
                        (a.log_dir/f'{n:04d}-response.txt').write_bytes(raw)
                        if not wants_stream:return web.json_response(to_object(raw,anthropic))
                        await stream.write(raw if anthropic else codex_stream(raw));await stream.write_eof();return stream
                    except (ClientError,asyncio.TimeoutError,IncompleteStream) as exc:
                        attempt_record['transportError']=type(exc).__name__+': '+str(exc)
                        if attempt==4:raise
                        if not anthropic and isinstance(exc,IncompleteStream):
                            recovery=cache_recovery.recover(body,raw)
                            if recovery:
                                attempt_record['promptCacheRecovery']=recovery
                                record['promptCacheRecoveryEpoch']=cache_recovery.epoch
                                (a.log_dir/f'{n:04d}-request.json').write_text(json.dumps(redact(body),indent=2))
                        await asyncio.sleep(min(2**attempt,8))
                raise RuntimeError('Relay retry loop exhausted')
            except Exception as exc:
                record['error']=type(exc).__name__+': '+str(exc)
                if stream is not None:
                    event={'type':'error','error':{'type':'relay_error','message':record['error']}} if anthropic else {'type':'response.failed','response':{'status':'failed','error':{'code':'relay_error','message':record['error']}}}
                    try:await stream.write(('data: '+json.dumps(event)+'\n\n').encode());await stream.write_eof()
                    except ConnectionError:pass
                    return stream
                return web.json_response({'error':{'message':record['error']}},status=502)
            finally:
                record['seconds']=round(time.time()-started,3);(a.log_dir/f'{n:04d}-audit.json').write_text(json.dumps(record,indent=2));print(json.dumps(record),flush=True)
        app=web.Application(client_max_size=160*1024*1024);app.router.add_post('/v1/messages' if anthropic else '/v1/responses',handle)
        runner=web.AppRunner(app,access_log=None);await runner.setup();await web.TCPSite(runner,'127.0.0.1',a.port).start();print(json.dumps({'ready':True,'port':a.port}),flush=True)
        try:await asyncio.Event().wait()
        finally:await runner.cleanup()

if __name__=='__main__':asyncio.run(main())
