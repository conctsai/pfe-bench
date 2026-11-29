"""Restore only recorded model-visible history; private state stays with the operator."""
import base64, copy, datetime, hashlib, json, uuid
from pathlib import Path


def equivalent_raster(expected, actual, max_changed_pixels=8):
    """Permit only isolated one-level raster rounding, never changed content."""
    if type(max_changed_pixels) is not int or max_changed_pixels not in (8, 9, 16, 32):
        raise ValueError('Unsupported reviewed raster-rounding bound')
    import io
    from PIL import Image, ImageChops
    a=Image.open(io.BytesIO(expected)).convert('RGBA');b=Image.open(io.BytesIO(actual)).convert('RGBA')
    if a.size!=b.size:return {'equivalent':False,'reason':'image size changed'}
    delta=ImageChops.difference(a,b)
    maximum=max(high for low,high in delta.getextrema())
    channels=delta.split();mask=channels[0]
    for channel in channels[1:]:mask=ImageChops.lighter(mask,channel)
    changed=a.width*a.height-mask.tobytes().count(0)
    return {'equivalent':maximum<=1 and changed<=max_changed_pixels,'changedPixels':changed,
            'maxChannelDifference':maximum,'imageSize':list(a.size),'bounds':mask.getbbox()}

def restore_history(checkpoint, replay_report=None):
    checkpoint=Path(checkpoint)
    source=sorted((checkpoint/'run-record/wire').glob('[0-9][0-9][0-9][0-9]-request.json'))[-1]
    body=json.loads(source.read_text());lookup={};needed=set()
    def required(v):
        if isinstance(v,dict):
            key=v.get('image_data_url_sha256') or (v.get('sha256') if set(v)=={'sha256','characters'} else None)
            if key:needed.add(key)
            for x in v.values():required(x)
        elif isinstance(v,list):
            for x in v:required(x)
    required(body)
    def register(raw,mime='image/png'):
        data=base64.b64encode(raw).decode();url='data:'+mime+';base64,'+data
        data_key=hashlib.sha256(data.encode()).hexdigest();url_key=hashlib.sha256(url.encode()).hexdigest()
        # Retain only referenced frames, rather than all frames of a long run.
        if data_key in needed:lookup[data_key]=data
        if url_key in needed:lookup[url_key]=url
    assets=sorted((checkpoint/'model-visible-images').glob('*'))
    for p in assets:
        if p.suffix in ('.png','.webp'):register(p.read_bytes(),'image/webp' if p.suffix=='.webp' else 'image/png')
    frames=sorted((checkpoint/'environment-record').glob('*.png'),reverse=True)
    for p in frames:register(p.read_bytes())
    if not needed.issubset(lookup):
        from sys import path as sys_path
        sys_path.insert(0,str(Path(__file__).resolve().parents[1]/'harness'))
        from image_transport import lossless_png, lossless_webp
        for p in frames:
            raw=p.read_bytes();register(lossless_png(raw))
            if needed.issubset(lookup):break
            register(lossless_webp(raw),'image/webp')
            if needed.issubset(lookup):break
    if not needed.issubset(lookup):raise ValueError('Checkpoint contains an image hash absent from saved frames and lossless transport codec')
    restored=[]
    def hydrate(v):
        if isinstance(v,dict):
            key=v.get('image_data_url_sha256') or (v.get('sha256') if set(v)=={'sha256','characters'} else None)
            if key:
                value=lookup[key];assert len(value)==v['characters'];restored.append(key);return value
            return {k:hydrate(x) for k,x in v.items()}
        if isinstance(v,list):return [hydrate(x) for x in v]
        return v
    body=hydrate(body)
    boundary=complete_interrupted_action(body,checkpoint,source,replay_report)
    return body,{'sourceRequest':str(source.resolve()),'sourceRequestSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'restoredImages':len(restored),'allImageHashesMatched':True,**boundary}


def complete_interrupted_action(body, checkpoint, source, replay_report):
    """Complete one recorded, executed call whose reply was interrupted by pause.

    Preserve the real model response and use the hash-verified public frame of
    that action. The action is never executed a second time against the restored
    state, and no private state is inserted into model history.
    """
    response=source.with_name(source.name.replace('-request.json','-response.txt'))
    if not response.exists():return {'completedInterruptedAction':False}
    saved=json.loads((checkpoint/'operator-state.json').read_text())
    if not replay_report or not replay_report.get('fullStateMatches') or not (replay_report.get('everyFrameHashMatches') or replay_report.get('everyFrameVisuallyEquivalent')) or replay_report['step']!=saved['step']:
        raise ValueError('Completing an interrupted tool result requires exact scene replay')
    from sys import path as sys_path
    sys_path.insert(0,str(Path(__file__).resolve().parents[1]/'harness'))
    from recovery import response_items
    anthropic='messages' in body
    items=response_items(response.read_bytes(),anthropic)
    calls=[i for i in items if i.get('type') in ('function_call','tool_use')]
    if len(calls)!=1 or calls[0].get('name')!='mcp__ulab__act':
        raise ValueError('Unrecognized interrupted response; manual recovery required')
    call=calls[0];args=call.get('input') if anthropic else json.loads(call['arguments'])
    action=args['action'] if isinstance(args.get('action'),dict) else args
    with (checkpoint/'environment-record/trace-private.jsonl').open() as f:
        for line in f:
            if line.strip():last=json.loads(line)
    if last['step']!=saved['step'] or action!=last['action']:
        raise ValueError('Last model action does not match the recorded executed action')
    # A matching output must not already occur in the request prefix.
    call_id=call['id'] if anthropic else call['call_id']
    if call_id in json.dumps(body.get('messages',body.get('input',[]))):
        raise ValueError('Interrupted call is already represented in the request')
    raw=(checkpoint/'environment-record'/f"{saved['step']:04d}.png").read_bytes()
    if hashlib.sha256(raw).hexdigest()!=last['image_sha256']:
        raise ValueError('Interrupted tool frame differs from recorded image hash')
    text=json.dumps({'step':saved['step'],'status':'active' if saved['phase']=='active' else 'ended',
                     **({'score':saved['score']} if saved.get('score') is not None else {})})
    data=base64.b64encode(raw).decode()
    if anthropic:
        content=[{'type':'text','text':text},{'type':'image','source':{'type':'base64','media_type':'image/png','data':data}}]
        body['messages'].extend([{'role':'assistant','content':items},
                                 {'role':'user','content':[{'type':'tool_result','tool_use_id':call_id,'content':content}]}])
    else:
        body['input'].extend(items)
        body['input'].append({'type':'function_call_output','call_id':call_id,'output':[
            {'type':'input_text','text':text},{'type':'input_image','image_url':'data:image/png;base64,'+data,'detail':'high'}]})
    return {'completedInterruptedAction':True,'completedToolStep':saved['step'],'completedToolCallId':call_id,
            'recordedResponseSource':str(response),'recordedResponseSha256':hashlib.sha256(response.read_bytes()).hexdigest(),
            'completedToolImageSha256':last['image_sha256'],'privateStateExposed':False}

def seed_codex(home, workspace, body, template, model):
    # Native rollout format captured from this installed Codex version.
    meta=ctx=None
    with Path(template).open() as source:
        for line in source:
            record=json.loads(line)
            if record['type']=='session_meta' and meta is None:meta=record
            if record['type']=='turn_context' and ctx is None:ctx=record
            if meta is not None and ctx is not None:break
    if meta is None or ctx is None:raise ValueError('Native template lacks session metadata or turn context')
    sid=str(uuid.uuid4());now=datetime.datetime.now(datetime.timezone.utc);stamp=now.isoformat().replace('+00:00','Z')
    meta['payload'].update(id=sid,session_id=sid,cwd=str(workspace),timestamp=stamp)
    meta['payload']['context_window']={'window_id':str(uuid.uuid4())}
    ctx['payload'].update(cwd=str(workspace),workspace_roots=[str(workspace)],model=model,turn_id=str(uuid.uuid4()))
    ctx['payload']['collaboration_mode']['settings']['model']=model
    path=home/'sessions'/now.strftime('%Y/%m/%d')/('rollout-'+now.strftime('%Y-%m-%dT%H-%M-%S')+'-'+sid+'.jsonl')
    path.parent.mkdir(parents=True,exist_ok=True)
    from sys import path as sys_path
    sys_path.insert(0,str(Path(__file__).resolve().parents[1]/'harness'))
    from responses_audit_proxy import map_names
    out=[meta,ctx]
    for item in body['input']:
        out.append({'type':'response_item','payload':map_names(item,True)})
    for i,item in enumerate(out):item.update(timestamp=stamp,ordinal=i)
    path.write_text(''.join(json.dumps(x)+'\n' for x in out));path.chmod(0o600)
    return sid,path

def seed_claude(home, workspace, body, model):
    sid=str(uuid.uuid4());now=datetime.datetime.now(datetime.timezone.utc).isoformat().replace('+00:00','Z')
    import re
    key=re.sub(r'[^a-zA-Z0-9]','-',str(workspace))
    path=home/'projects'/key/(sid+'.jsonl');path.parent.mkdir(parents=True,exist_ok=True)
    out=[];parent=None
    for message in body['messages']:
        role=message['role'];uid=str(uuid.uuid4());message=copy.deepcopy(message)
        def clear_old_cache(v):
            if isinstance(v,dict):
                v.pop('cache_control',None)
                for x in v.values():clear_old_cache(x)
            elif isinstance(v,list):
                for x in v:clear_old_cache(x)
        clear_old_cache(message)
        if role=='assistant':
            message.update(id='resume_'+uid,type='message',model=model,stop_reason='tool_use' if any(x.get('type')=='tool_use' for x in message['content']) else 'end_turn',stop_sequence=None,usage={'input_tokens':0,'output_tokens':0})
        out.append({'parentUuid':parent,'isSidechain':False,'type':role,'uuid':uid,'timestamp':now,'userType':'external','entrypoint':'sdk-cli','cwd':str(workspace),'sessionId':sid,'version':'2.1.236','gitBranch':'HEAD','message':message})
        parent=uid
    path.write_text(''.join(json.dumps(x)+'\n' for x in out));path.chmod(0o600)
    return sid,path

def replay(checkpoint, operator, connection, out, reopen=False):
    import urllib.request
    p=Path(checkpoint);saved=json.loads((p/'operator-state.json').read_text())
    trace_file=p/'environment-record/trace-private.jsonl'
    if not trace_file.exists() and saved['step']!=0:raise ValueError('Nonzero checkpoint is missing its action trace')
    trace=[json.loads(x) for x in trace_file.read_text().splitlines()] if trace_file.exists() else []
    assert len(trace)==saved['step']
    def public(path,body=None):
        req=urllib.request.Request(connection['agent_url']+path,data=None if body is None else json.dumps(body).encode(),headers={'Authorization':'Bearer '+connection['agent_token'],'Content-Type':'application/json'})
        with urllib.request.urlopen(req,timeout=600) as r:return json.load(r)
    migration=json.loads((p/'migration.json').read_text()) if (p/'migration.json').exists() else {}
    raster_limit=migration.get('reviewedRasterRoundingMaxPixels',8)
    if type(raster_limit) is not int or raster_limit not in (8,9,16,32):
        raise ValueError('Unsupported reviewed raster-rounding bound')
    import sys
    portable=migration.get('sourcePlatform')=='darwin' and sys.platform.startswith('linux') and migration.get('allowRendererChange') is True
    mismatches=[];hashes=[];rounding=[]
    initial=public('/v1/observe');initial_matches=base64.b64decode(initial['image'])==(p/'environment-record/0000.png').read_bytes()
    if not initial_matches:
        if not portable:
            pixel_check=equivalent_raster((p/'environment-record/0000.png').read_bytes(),base64.b64decode(initial['image']),raster_limit)
            current=operator('GET','/admin/sessions/'+connection['session_id'])
            initial_state=json.loads((p/'environment-record/initial-private.json').read_text())
            if not pixel_check['equivalent'] or current['state']!=initial_state:
                raise AssertionError(f'Initial replay frame/state mismatch: {pixel_check}')
            rounding.append({'step':0,'fullStepStateMatches':True,**pixel_check})
        mismatches.append(0)
    for item in trace:
        result=public('/v1/act',{'action':item['action'],'expected_step':item['step']-1})
        digest=hashlib.sha256(base64.b64decode(result['image'])).hexdigest()
        assert result['step']==item['step'],f"Replay step mismatch at {item['step']}"
        if digest!=item['image_sha256']:
            if not portable:
                pixel_check=equivalent_raster((p/'environment-record'/f"{item['step']:04d}.png").read_bytes(),base64.b64decode(result['image']),raster_limit)
                current=operator('GET','/admin/sessions/'+connection['session_id'])
                if not pixel_check['equivalent'] or current['state']!=item['state']:
                    raise AssertionError(f"Replay frame/state mismatch at {item['step']}: {pixel_check}")
                rounding.append({'step':item['step'],'fullStepStateMatches':True,**pixel_check})
            mismatches.append(item['step'])
        hashes.append(digest)
    url='/admin/sessions/'+connection['session_id'];restored=operator('GET',url)
    assert restored['state']==saved['state'],'Full checkpoint state differs after replay'
    assert restored['step']==saved['step'] and restored['phase']==saved['phase'] and restored['score']==saved.get('score'),'Checkpoint outcome differs after replay'
    report={'step':restored['step'],'everyFrameHashMatches':not mismatches,'everyFrameVisuallyEquivalent':not mismatches or len(rounding)==len(mismatches),'rasterRoundingDifferences':rounding,'fullStateMatches':True,'replayedActions':len(trace),'originalPhase':saved['phase'],'originalScore':saved.get('score'),'reopenedTerminalAttempt':False,'rendererMigration':portable,'rendererDifferentSteps':mismatches}
    if restored['phase']!='active':
        if not reopen:raise ValueError('Terminal checkpoint needs explicit reopen flag')
        operator('POST',url+'/reopen');after=operator('GET',url)
        expected=copy.deepcopy(saved['state']);expected.update(answer=None,result=None,phase='active')
        assert after['state']==expected,'Reopen changed physical or measurement state'
        report['reopenedTerminalAttempt']=True
    report['reviewedRasterRoundingMaxPixels']=raster_limit
    (out/'restore-validation.json').write_text(json.dumps(report,indent=2))
    return report
