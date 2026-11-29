#!/usr/bin/env python3
"""Operator-side Responses relay: expose only the declared ULAB tools and audit images.

Never install this relay or its logs in the Agent workspace. No new model tool is
created here. Unknown tool calls are rejected before their stream reaches Codex.
"""
import argparse, asyncio, base64, hashlib, json, time
from pathlib import Path
from aiohttp import web, ClientSession, ClientTimeout

ALLOWED = {'mcp__ulab__observe', 'mcp__ulab__act', 'mcp__ulab__calculate'}

def map_names(value, to_codex=False):
    if isinstance(value,list):return [map_names(v,to_codex) for v in value]
    if not isinstance(value,dict):return value
    out={k:map_names(v,to_codex) for k,v in value.items()}
    if to_codex and out.get('name') in ALLOWED:
        out['namespace']='mcp__ulab';out['name']=out['name'].removeprefix('mcp__ulab__')
    elif not to_codex and out.get('namespace')=='mcp__ulab' and ('mcp__ulab__' + str(out.get('name'))) in ALLOWED:
        out['name']='mcp__ulab__'+out['name'];out.pop('namespace')
    return out

def codex_stream(raw):
    lines=[]
    for line in raw.decode().splitlines():
        if line.startswith('data:'):
            try:line='data: '+json.dumps(map_names(json.loads(line[5:].strip()),True))
            except ValueError:pass
        lines.append(line)
    return ('\n'.join(lines)+'\n\n').encode()

def redact(value):
    if isinstance(value,dict):return {k:redact(v) for k,v in value.items()}
    if isinstance(value,list):return [redact(v) for v in value]
    if isinstance(value,str) and value.startswith('data:image/'):
        return {'image_data_url_sha256':hashlib.sha256(value.encode()).hexdigest(),'characters':len(value)}
    return value

def image_count(value):
    if isinstance(value,dict):return int(value.get('type')=='input_image')+sum(image_count(v) for v in value.values())
    if isinstance(value,list):return sum(image_count(v) for v in value)
    return 0

def audit_response(raw):
    calls=[]
    for line in raw.decode('utf-8',errors='replace').splitlines():
        if not line.startswith('data:'):continue
        try:event=json.loads(line[5:].strip())
        except ValueError:continue
        candidates=[event.get('item',{})]+event.get('response',{}).get('output',[])
        for item in candidates:
            typ=item.get('type','')
            if typ.endswith('_call') and typ not in ('function_call','custom_tool_call'):
                raise ValueError('Model attempted an unexposed tool type: '+typ)
            if item.get('type') in ('function_call','custom_tool_call'):
                name=item.get('name');calls.append(name)
                if name not in ALLOWED:raise ValueError('Model attempted an unexposed tool: '+str(name))
    return sorted(set(calls))

async def main():
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=18880);p.add_argument('--upstream',default='http://127.0.0.1:18080');p.add_argument('--log-dir',type=Path,required=True);p.add_argument('--capture-only',action='store_true');p.add_argument('--max-requests',type=int,default=500);p.add_argument('--max-output-tokens',type=int,default=8192);a=p.parse_args()
    a.log_dir.mkdir(parents=True,exist_ok=True);counter=0
    async with ClientSession(timeout=ClientTimeout(total=180)) as http:
        async def responses(request):
            nonlocal counter
            counter+=1;n=counter;started=time.time()
            if n>a.max_requests:raise web.HTTPTooManyRequests(text='Trial request limit reached')
            body=await request.json();original=body.get('tools',[])
            names=[t.get('name',t.get('type')) for t in original]
            normalized=[]
            for t in original:
                if t.get('type')=='namespace':
                    for child in t.get('tools',[]):
                        normalized.append({**child,'name':t['name']+'__'+child['name']})
                else:normalized.append(t)
            body['tools']=[t for t in normalized if t.get('type')=='function' and t.get('name') in ALLOWED]
            body['input']=map_names(body.get('input',[]))
            body.setdefault('max_output_tokens',a.max_output_tokens)
            exposed=[t['name'] for t in body['tools']]
            record={'request':n,'model':body.get('model'),'receivedTools':names,'exposedTools':exposed,'inputImages':image_count(body),'started':started}
            if a.capture_only:(a.log_dir/f'{n:04d}-original-tools.json').write_text(json.dumps(original,indent=2))
            (a.log_dir/f'{n:04d}-request.json').write_text(json.dumps(redact(body),indent=2))
            if set(exposed)!=ALLOWED:
                record['error']='Expected all declared ULAB tools';(a.log_dir/f'{n:04d}-audit.json').write_text(json.dumps(record,indent=2));raise web.HTTPBadRequest(text=record['error'])
            if a.capture_only:
                record['captureOnly']=True;(a.log_dir/f'{n:04d}-audit.json').write_text(json.dumps(record,indent=2));raise web.HTTPBadRequest(text='Local tool audit capture completed; no model request sent')
            try:
                async with http.post(a.upstream.rstrip('/')+'/v1/responses',json=body,headers={'Authorization':request.headers.get('Authorization',''),'Content-Type':'application/json'}) as upstream:
                    raw=await upstream.read();record['upstreamStatus']=upstream.status
                    record['outputTools']=audit_response(raw)
                    record['seconds']=round(time.time()-started,3)
                    (a.log_dir/f'{n:04d}-response.txt').write_bytes(raw)
                    (a.log_dir/f'{n:04d}-audit.json').write_text(json.dumps(record,indent=2))
                    print(json.dumps(record),flush=True)
                    content_type=upstream.headers.get('Content-Type','text/event-stream')
                    mapped=codex_stream(raw) if 'text/event-stream' in content_type else raw
                    return web.Response(body=mapped,status=upstream.status,headers={'Content-Type':content_type})
            except (ValueError,asyncio.TimeoutError) as e:
                record['error']=str(e);(a.log_dir/f'{n:04d}-audit.json').write_text(json.dumps(record,indent=2));raise web.HTTPBadGateway(text=record['error'])
        app=web.Application(client_max_size=80*1024*1024);app.router.add_post('/v1/responses',responses)
        runner=web.AppRunner(app,access_log=None);await runner.setup();await web.TCPSite(runner,'127.0.0.1',a.port).start()
        print(json.dumps({'ready':True,'port':a.port,'captureOnly':a.capture_only}),flush=True)
        try:await asyncio.Event().wait()
        finally:await runner.cleanup()

if __name__=='__main__':asyncio.run(main())
