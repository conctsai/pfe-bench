#!/usr/bin/env python3
"""Private browser worlds + an image-only Agent API + a separate operator UI."""
from __future__ import annotations
import asyncio, base64, hashlib, json, math, os, secrets, sys, time
import concurrent.futures, resource
from pathlib import Path
from dataclasses import dataclass, field
from aiohttp import web
from jsonschema import Draft202012Validator
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]
from catalog import CATALOG, contract, resolve, world_module

def finite_json(v):
    if isinstance(v,float) and not math.isfinite(v):raise ValueError('Nonfinite number')
    if isinstance(v,dict):
        for x in v.values():finite_json(x)
    elif isinstance(v,list):
        for x in v:finite_json(x)

def clean_state(s):
    return {k:s[k] for k in ['model','vernierDivisions','resolution','pose','opening','R','supportTop','piece','held','camera','power','displayZero','phase','action_index','checkpoints','result'] if k in s}

@dataclass
class Session:
    id:str; token:str; config:dict; context:object; page:object; image:str; directory:Path
    schema:dict; prompt:str
    step:int=0; phase:str='active'; score:float|None=None; budget:int|None=None
    trace:list=field(default_factory=list)
    lock:asyncio.Lock=field(default_factory=asyncio.Lock)
    def public(self):
        out={'step':self.step,'status':'active' if self.phase=='active' else 'ended','image':self.image,'mimeType':'image/png'}
        if self.score is not None:out['score']=self.score
        return out

class Platform:
    def __init__(self,data,ports,max_sessions=6):
        self.data=data;data.mkdir(parents=True,exist_ok=True);self.ports=ports;self.sessions={};self.tokens={};self.runners=[]
        self.max_sessions=max_sessions;self.creation_lock=asyncio.Lock()
        self.render_lock=asyncio.Semaphore(int(os.environ.get('ULAB_RENDER_CONCURRENCY',str(max_sessions))))
        self.render_timeout=float(os.environ.get('ULAB_RENDER_CALL_TIMEOUT','25'))
        self.init_timeout=float(os.environ.get('ULAB_SCENE_INIT_TIMEOUT','90'))
        self.shared_context=os.environ.get('ULAB_SHARED_RENDER_CONTEXT')=='1'
        self.render_context=None
        self.creating={}
        self.operator_token=secrets.token_urlsafe(32);(data/'operator-token').write_text(self.operator_token);os.chmod(data/'operator-token',0o600)
    async def start(self):
        self.pw=await async_playwright().start()
        executable=os.environ.get('ULAB_CHROME')
        mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        if not executable and Path(mac).exists():executable=mac
        chrome_args=json.loads(os.environ.get('ULAB_CHROME_ARGS','[]'))
        if not isinstance(chrome_args,list) or not all(isinstance(x,str) for x in chrome_args):raise ValueError('ULAB_CHROME_ARGS must be a JSON string array')
        if self.shared_context:chrome_args.append('--process-per-site')
        self.browser=await self.pw.chromium.launch(executable_path=executable,headless=True,args=['--disable-background-timer-throttling',*chrome_args])
        if self.shared_context:
            self.render_context=await self.browser.new_context(viewport={'width':1280,'height':720},device_scale_factor=1)
        private=web.Application();private.router.add_get('/runtime.html',lambda r:web.FileResponse(ROOT/'runtime.html'))
        private.router.add_get('/world/{task}/{path:.*}',world_module)
        public=web.Application(client_max_size=16384);public.router.add_get('/health',lambda r:web.json_response({'ok':True}))
        public.router.add_get('/v1/schema',self.schema);public.router.add_get('/v1/observe',self.observe);public.router.add_post('/v1/act',self.act)
        operator=web.Application(client_max_size=32768);operator.router.add_post('/admin/sessions',self.create)
        operator.router.add_get('/admin/sessions/{id}',self.inspect);operator.router.add_post('/admin/sessions/{id}/next',self.next_reference)
        operator.router.add_get('/admin/status',self.operator_status)
        operator.router.add_post('/admin/sessions/{id}/reopen',self.reopen)
        operator.router.add_patch('/admin/sessions/{id}/limits',self.set_limits)
        operator.router.add_delete('/admin/sessions/{id}',self.close_session)
        operator.router.add_get('/',lambda r:web.json_response({'name':'Physics First Exam','tasks':list(CATALOG)}))
        for app,port in [(operator,self.ports[0]),(public,self.ports[1]),(private,self.ports[2])]:
            runner=web.AppRunner(app,access_log=None);await runner.setup();await web.TCPSite(runner,'127.0.0.1',port).start();self.runners.append(runner)
    def admin(self,r):
        if not secrets.compare_digest(r.headers.get('Authorization',''),'Bearer '+self.operator_token):raise web.HTTPUnauthorized()
    def agent(self,r):
        token=r.headers.get('Authorization','').removeprefix('Bearer ');s=self.tokens.get(token)
        if not s:raise web.HTTPUnauthorized()
        return s
    def get(self,r):
        self.admin(r);s=self.sessions.get(r.match_info['id'])
        if not s:raise web.HTTPNotFound()
        return s
    async def schema(self,r):
        s=self.agent(r);return web.json_response({'action':s.schema,'prompt':s.prompt})
    async def create(self,r):
        self.admin(r)
        async with self.creation_lock:
            if len(self.sessions)+len(self.creating)>=self.max_sessions:raise web.HTTPConflict(text='Session limit reached')
            key=secrets.token_hex(8);progress={'stage':'configuration','startedAt':time.time()};self.creating[key]=progress
        try:return await self._create(r,progress)
        finally:self.creating.pop(key,None)
    async def operator_status(self,r):
        self.admin(r)
        return web.json_response({'pid':os.getpid(),'browserConnected':self.browser.is_connected(),'sessions':len(self.sessions),'sharedRenderContext':self.shared_context,'creating':[dict(p,seconds=time.time()-p['startedAt']) for p in self.creating.values()]})
    async def _create(self,r,progress):
        try:
            config=await r.json();finite_json(config)
            if not isinstance(config,dict):raise ValueError()
            schema,prompt=contract(config)
        except Exception:raise web.HTTPBadRequest(text='Invalid configuration')
        context=None;page=None
        try:
            progress['stage']='new_context'
            context=self.render_context if self.shared_context else await asyncio.wait_for(self.browser.new_context(viewport={'width':1280,'height':720},device_scale_factor=1),self.init_timeout)
            progress['stage']='render_queue'
            async with self.render_lock:
                # An about:blank tab may provision a separate renderer before
                # navigation joins the shared site process. Bound that transient
                # allocation too, rather than opening all blank tabs at once.
                progress['stage']='new_page'
                page=await asyncio.wait_for(context.new_page(),self.init_timeout)
                progress['stage']='runtime_navigation'
                await page.goto(f'http://127.0.0.1:{self.ports[2]}/runtime.html',timeout=self.init_timeout*1000)
                progress['stage']='runtime_import'
                await page.wait_for_function('Boolean(window.runtime)',timeout=self.init_timeout*1000)
                progress['stage']='world_reset'
                task = resolve(config)
                binding = {'task': task, 'spec': CATALOG[task], 'config': config}
                initial=await asyncio.wait_for(page.evaluate('(c)=>window.runtime.reset(c)',binding),self.init_timeout)
        except BaseException as e:
            with (self.data/'creation-errors.jsonl').open('a') as log:log.write(json.dumps({'stage':progress['stage'],'exception':type(e).__name__,'detail':str(e)[:1200],'time':time.time()})+'\n')
            cleanup=page if self.shared_context else context
            if cleanup is not None:
                try:await asyncio.wait_for(cleanup.close(),5)
                except BaseException:pass
            if isinstance(e,asyncio.CancelledError):raise
            raise web.HTTPBadRequest(text='Scene initialization failed at '+progress['stage']+': '+type(e).__name__)
        progress['stage']='commit_session'
        sid=secrets.token_hex(12);token=secrets.token_urlsafe(32);directory=self.data/sid;directory.mkdir(mode=0o700)
        s=Session(sid,token,config,context,page,initial['image'],directory,schema,prompt,budget=int(config.get('execution',{}).get('actionBudget') or 0) or None)
        (directory/'config.json').write_text(json.dumps(config,indent=2));(directory/'initial-private.json').write_text(json.dumps(initial['state'],indent=2))
        (directory/'0000.png').write_bytes(base64.b64decode(s.image));self.sessions[sid]=s;self.tokens[token]=s
        return web.json_response({'session_id':sid,'agent_token':token,'agent_url':f'http://127.0.0.1:{self.ports[1]}','prompt':s.prompt})
    async def observe(self,r):
        s=self.agent(r)
        async with s.lock:return web.json_response(s.public())
    async def act(self,r):
        s=self.agent(r)
        try:
            body=await r.json();finite_json(body)
            if not isinstance(body,dict) or set(body)-{'action','expected_step'}:raise ValueError()
            action=body['action']
            if not isinstance(action,dict):raise ValueError('action must be an object')
            branches=s.schema['oneOf'];branch=next((b for b in branches if b['properties']['action'].get('const')==action.get('action')),None)
            if branch is None:raise ValueError('Unknown action name; use the declared action schema')
            errors=list(Draft202012Validator(branch).iter_errors(action))
            if errors:
                error=errors[0];path='.'.join(str(x) for x in error.path) or 'action'
                raise ValueError(path+': '+error.message)
            if 'expected_step' in body and (isinstance(body['expected_step'],bool) or not isinstance(body['expected_step'],int)):raise ValueError()
        except Exception as error:raise web.HTTPBadRequest(text='Invalid action: '+str(error)[:400])
        async with s.lock:
            if s.phase!='active':raise web.HTTPConflict(text='Session ended')
            if body.get('expected_step',s.step)!=s.step:raise web.HTTPConflict(text='Stale observation; observe again')
            if s.budget is not None and s.step>=s.budget:raise web.HTTPConflict(text='Action budget exhausted')
            try:
                async with self.render_lock:
                    result=await asyncio.wait_for(s.page.evaluate('(a)=>window.runtime.act(a)',action),timeout=self.render_timeout)
                    state=await s.page.evaluate('window.runtime.snapshot()')
            except Exception as error:
                (s.directory/'environment-error.json').write_text(json.dumps({'step':s.step,'action':action,'exception':type(error).__name__,'detail':str(error)[:2000],'lastAcceptedState':'checkpoint-private.json' if s.step else 'initial-private.json','time':time.time()},indent=2))
                s.phase='error';s.score=None;raise web.HTTPInternalServerError(text='Environment execution failed; session ended')
            s.step=result['step'];s.phase=result['phase'];s.image=result['image']
            if s.phase!='active':s.score=1 if s.phase=='success' else 0
            elif s.budget is not None and s.step>=s.budget:s.phase='budget_exhausted';s.score=0
            data=base64.b64decode(s.image);(s.directory/f'{s.step:04d}.png').write_bytes(data)
            item={'step':s.step,'action':action,'state':state if s.config.get('task','caliper')!='caliper' else clean_state(state),'physics':state['physics'],'image_sha256':hashlib.sha256(data).hexdigest()}
            s.trace.append(item)
            with (s.directory/'trace-private.jsonl').open('a') as f:f.write(json.dumps(item)+'\n')
            if s.phase!='active':(s.directory/'final-private.json').write_text(json.dumps(state,indent=2))
            checkpoint=s.directory/'checkpoint-private.json'
            temporary=checkpoint.with_suffix('.tmp');temporary.write_text(json.dumps({'step':s.step,'phase':s.phase,'score':s.score,'state':state}));temporary.replace(checkpoint)
            return web.json_response(s.public())
    async def reopen(self,r):
        s=self.get(r)
        async with s.lock:
            if s.config.get('task','caliper')!='caliper':raise web.HTTPBadRequest(text='Continuation is currently supported for caliper only')
            if s.phase not in ('success','failed'):raise web.HTTPConflict(text='Only a submitted answer can be reopened')
            previous=await s.page.evaluate('window.runtime.reopen()')
            (s.directory/'reopened-attempt.json').write_text(json.dumps({'step':s.step,'previousPhase':s.phase,'previousScore':s.score,**previous},indent=2))
            s.phase='active';s.score=None
        return web.json_response({'reopened':True,'step':s.step})
    async def set_limits(self,r):
        s=self.get(r)
        try:
            body=await r.json();value=body['actionBudget']
            if set(body)!={'actionBudget'} or isinstance(value,bool) or (value is not None and (not isinstance(value,int) or value<0 or value>9007199254740991)):raise ValueError()
        except Exception:raise web.HTTPBadRequest(text='actionBudget must be null, zero, or a positive safe integer')
        budget=value or None
        async with s.lock:
            if budget is not None and budget<=s.step:raise web.HTTPConflict(text='A positive budget must exceed the current step')
            before={'budget':s.budget,'phase':s.phase,'score':s.score}
            s.budget=budget
            if s.phase=='budget_exhausted':s.phase='active';s.score=None
            s.config.setdefault('execution',{})['actionBudget']=budget or 0
            (s.directory/'config.json').write_text(json.dumps(s.config,indent=2))
            with (s.directory/'operator-controls.jsonl').open('a') as f:f.write(json.dumps({'step':s.step,'before':before,'actionBudget':budget,'phase':s.phase})+'\n')
        return web.json_response({'step':s.step,'actionBudget':s.budget,'phase':s.phase})
    async def inspect(self,r):
        s=self.get(r)
        async with s.lock:return web.json_response({'id':s.id,'phase':s.phase,'score':s.score,'step':s.step,'directory':str(s.directory),'actionBudget':s.budget,'state':await s.page.evaluate('window.runtime.snapshot()')})
    async def next_reference(self,r):
        s=self.get(r)
        async with s.lock:
            if s.phase!='active':return web.json_response({'action':None})
            return web.json_response({'action':await s.page.evaluate('window.runtime.nextReference()')})
    async def close_session(self,r):
        s=self.get(r)
        async with s.lock:
            await (s.page.close() if self.shared_context else s.context.close())
            self.tokens.pop(s.token,None);self.sessions.pop(s.id,None)
        return web.json_response({'closed':True})
    async def shutdown(self):
        await self.browser.close();await self.pw.stop()
        for runner in self.runners:await runner.cleanup()

async def main():
    import argparse
    if sys.platform.startswith('linux'):
        soft,hard=resource.getrlimit(resource.RLIMIT_NPROC)
        resource.setrlimit(resource.RLIMIT_NPROC,(max(soft,262144) if hard==resource.RLIM_INFINITY else min(hard,max(soft,262144)),hard))
        asyncio.get_running_loop().set_default_executor(concurrent.futures.ThreadPoolExecutor(max_workers=2))
    ap=argparse.ArgumentParser();ap.add_argument('--data',type=Path,default=ROOT/'private-runs');ap.add_argument('--port',type=int,default=18780);ap.add_argument('--max-sessions',type=int,default=6);args=ap.parse_args()
    if args.max_sessions<1:ap.error('--max-sessions must be positive')
    platform=Platform(args.data.resolve(),[args.port,args.port+1,args.port+2],args.max_sessions);await platform.start()
    print(json.dumps({'human':f'http://127.0.0.1:{args.port}','agent':f'http://127.0.0.1:{args.port+1}','operator_token_file':str(args.data.resolve()/'operator-token')}),flush=True)
    try:await asyncio.Event().wait()
    finally:await platform.shutdown()
if __name__=='__main__':
    try:asyncio.run(main())
    except KeyboardInterrupt:pass
