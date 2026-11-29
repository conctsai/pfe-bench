"""Native Codex/Claude trials with optional persistent MCP-call budgets."""
import argparse,json,os,secrets,shutil,signal,socket,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
from contextlib import ExitStack
import platform
from checkpoint_resume import replay, restore_history, seed_codex, seed_claude
from storage_io import link_or_copy
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'harness'))
import tool_budget
SYSTEM='You operate a visual simulation. Complete the user task using only the provided tools.'
CONTEXT_POLICY={'version':'context-128k-95k-v1','contextWindowTokens':128000,'autoCompactTriggerTokens':95000}

def native_codex():
    found=shutil.which('codex')
    if not found:raise SystemExit('Install the Codex CLI first.')
    cli=Path(found).resolve()
    if cli.suffix!='.js':return str(cli)
    arch = 'arm64' if platform.machine().lower() in {'arm64', 'aarch64'} else 'x64'
    cpu = 'aarch64' if arch == 'arm64' else 'x86_64'
    target = 'linux' if sys.platform.startswith('linux') else 'darwin'
    triplet = cpu + ('-unknown-linux-musl' if target == 'linux' else '-apple-darwin')
    vendor = cli.parents[1] / 'node_modules' / '@openai' / f'codex-{target}-{arch}' / 'vendor' / triplet
    for binary in (vendor / 'bin/codex', vendor / 'codex/codex'):
        if binary.is_file():
            return str(binary)
    raise SystemExit('Place the native Codex executable on PATH or in ULAB_RUNTIME_BIN.')

def native_context_environment(harness):
    """Pin the session budget without replacing either client's native summary.

    Claude Code 2.1.236 reserves 33k within its auto-compact window: a 128k
    window triggers at 95k. Passing 95k as that window would compact too early.
    MAX_CONTEXT corrects unknown gateway IDs; AUTO_COMPACT_WINDOW also caps
    recognized model IDs, whose capability metadata may still report more.
    """
    if harness=='claude':
        return {'CLAUDE_CODE_MAX_CONTEXT_TOKENS':'128000','CLAUDE_CODE_AUTO_COMPACT_WINDOW':'128000'}
    return {}

def main():
    with ExitStack() as cleanup:
        run_trial(cleanup)

def run_trial(cleanup):
    if sys.platform.startswith('linux'):
        import resource
        soft,hard=resource.getrlimit(resource.RLIMIT_NPROC);resource.setrlimit(resource.RLIMIT_NPROC,(max(soft,262144) if hard==resource.RLIM_INFINITY else min(hard,max(soft,262144)),hard))
    runtime_bin=os.environ.get('ULAB_RUNTIME_BIN', '/usr/local/bin' if sys.platform.startswith('linux') else '/opt/homebrew/bin')
    trusted_path=runtime_bin+':/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'
    os.environ['PATH']=trusted_path
    p=argparse.ArgumentParser();p.add_argument('--spec',type=Path,required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--config',type=Path,required=True);p.add_argument('--operator-url',default='http://127.0.0.1:18780');p.add_argument('--token-file',type=Path,default=ROOT/'private-runs/operator-token');p.add_argument('--capture-only',action='store_true');p.add_argument('--workspace-root',type=Path);p.add_argument('--no-action-budget',action='store_true');p.add_argument('--checkpoint',type=Path);p.add_argument('--reopen',action='store_true');p.add_argument('--codex-template',type=Path);p.add_argument('--tool-budget',type=int,default=500);p.add_argument('--initial-tool-count',type=int);a=p.parse_args()
    if not a.capture_only and not os.environ.get('ULAB_GATEWAY_TOKEN'):
        p.error('Set ULAB_GATEWAY_TOKEN to the credential for the endpoint in --spec')
    spec=json.loads(a.spec.read_text());model=spec['body']['model'];anthropic=spec['url'].endswith('/messages');harness='claude' if anthropic else 'codex'
    out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
    (out/'context-policy.json').write_text(json.dumps({**CONTEXT_POLICY,'harness':harness,'nativeEnvironment':native_context_environment(harness)},indent=2)+'\n')
    if a.workspace_root:a.workspace_root.mkdir(parents=True,exist_ok=True)
    w=Path(tempfile.mkdtemp(prefix='ulab-five-'+harness+'-',dir=a.workspace_root)).resolve();home=w/(harness+'-home');home.mkdir()
    (out/'starting.json').write_text(json.dumps({'model':model,'driverPid':os.getpid(),'workspace':str(w),'phase':'restoring','wallTimeLimitSeconds':None},indent=2))
    headers={'Authorization':'Bearer '+a.token_file.read_text().strip()}
    def operator(method,url):
        with urllib.request.urlopen(urllib.request.Request(a.operator_url+url,method=method,headers=headers),timeout=600 if sys.platform.startswith('linux') else 30) as response:return json.load(response)
    # Scene actions remain unrestricted. A separate MCP ledger limits all
    # declared tools, so replay does not consume the model's remaining budget.
    unlimited_config=json.loads(a.config.read_text())
    removed_action_budget=unlimited_config.setdefault('execution',{}).pop('actionBudget',None)
    a.config=out/'effective-config.json';a.config.write_text(json.dumps(unlimited_config,indent=2))
    while True:
        creation=subprocess.run([sys.executable,str(ROOT/'server/create_session.py'),'--out',str(w),'--config',str(a.config.resolve()),'--url',a.operator_url,'--token-file',str(a.token_file.resolve())],capture_output=True,text=True)
        if creation.returncode==0:break
        detail=creation.stderr[-1800:]
        (out/'startup-error.json').write_text(json.dumps({'error':detail,'time':time.time(),'retryingCapacity':'HTTP Error 409' in detail},indent=2))
        if 'HTTP Error 409' in detail:
            time.sleep(5);continue
        raise RuntimeError('Session creation failed: '+detail)
    c=json.loads((w/'connection.json').read_text())
    url='/admin/sessions/'+c['session_id']
    cleanup.callback(operator, 'DELETE', url)
    state=operator('GET',url)
    (out/'connection-metadata.json').write_text(json.dumps({'sessionId':c['session_id'],'workspace':str(w),'harness':harness,'operatorUrl':a.operator_url},indent=2))
    restore_report=replay(a.checkpoint,operator,c,out,a.reopen) if a.checkpoint else None
    budget_notice=''
    if a.tool_budget is not None:
        previous_calls=tool_budget.count_native_calls(a.checkpoint/'run-record/events.jsonl') if a.checkpoint else {'total':0,'byTool':{}}
        initial=a.initial_tool_count if a.initial_tool_count is not None else previous_calls['total']
        if initial < previous_calls['total']:raise ValueError('A resume cannot reduce the recorded tool count')
        policy=tool_budget.initialize(w/'tool-budget.json',a.tool_budget,initial)
        policy['priorCallsEvidence']=previous_calls
        (out/'tool-budget-policy.json').write_text(json.dumps(policy,indent=2))
        budget_notice=f'You have a total budget of {a.tool_budget} tool calls across observe, act, and calculate, including invalid arguments and prior calls. {initial} calls have already been used. Submit your answer within this budget.'
        with (w/'prompt.txt').open('a') as f:f.write('\n'+budget_notice+'\n')
    (out/'request-spec.json').write_text(json.dumps(spec,indent=2));shutil.copy2(w/'prompt.txt',out/'prompt.txt')
    # Snapshot exactly the public MCP tools exposed by this session. tools/list
    # neither performs an action nor consumes the model's tool-call budget.
    listing=subprocess.run([sys.executable,str(w/'launch_bridge.py')],input=json.dumps({'jsonrpc':'2.0','id':1,'method':'tools/list'})+'\n',capture_output=True,text=True,check=True,timeout=120)
    public_tools=json.loads(listing.stdout)['result']
    schema_path=out/'public-tool-schemas.json';schema_path.write_text(json.dumps(public_tools,indent=2)+'\n')
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    env={k:os.environ[k] for k in ['HOME','USER','LOGNAME','TMPDIR','LANG'] if k in os.environ}
    env.update(PATH=trusted_path,NO_PROXY='127.0.0.1,localhost,::1',no_proxy='127.0.0.1,localhost,::1')
    relay_token = secrets.token_urlsafe(32)
    env.update(native_context_environment(harness))
    if a.capture_only:env['RUST_LOG']='warn,codex_api=debug,codex_core::client=debug,reqwest=debug'
    if not anthropic:
        binary=native_codex();catalog=json.loads(subprocess.check_output([binary,'debug','models','--bundled'],text=True));base=next((m for m in catalog['models'] if m.get('tool_mode') is None),catalog['models'][0]).copy()
        base.update(slug=model,display_name=model,description='Gateway evaluation model',tool_mode=None,apply_patch_tool_type=None,experimental_supported_tools=[],supports_search_tool=False,base_instructions=SYSTEM,model_messages=None,support_verbosity=False,supports_experimental_context=False,use_responses_lite=False,node_repl_disabled=True,input_modalities=['text','image'],context_window=128000,max_context_window=128000,default_reasoning_level='high',default_reasoning_summary='none')
        (home/'models.json').write_text(json.dumps({'models':[base]},indent=2));(w/'system.txt').write_text(SYSTEM+'\n')
        config={'model':model,'model_reasoning_effort':'high','model_provider':'whole_local','model_catalog_json':str(home/'models.json'),'model_instructions_file':str(w/'system.txt'),'approval_policy':'never','sandbox_mode':'read-only','web_search':'disabled','model_context_window':128000,'model_auto_compact_token_limit':95000,'project_doc_max_bytes':0,'suppress_unstable_features_warning':True,'skills.bundled.enabled':False,'skills.include_instructions':False}
        lines=[k+' = '+json.dumps(v) for k,v in config.items()]
        lines+=['[model_providers.whole_local]','name = "Whole Local"','base_url = '+json.dumps(f'http://127.0.0.1:{port}/v1'),'wire_api = "responses"','env_key = "ULAB_GATEWAY_TOKEN"','requires_openai_auth = false','request_max_retries = 0','stream_max_retries = 0','stream_idle_timeout_ms = 86400000','[mcp_servers.ulab]','command = "python3"','args = ['+json.dumps(str(w/'launch_bridge.py'))+']','enabled_tools = ["observe", "act", "calculate"]','[features]']
        for feature in ['shell_tool','view_image','apps','plugins','browser_use','browser_use_external','computer_use','image_generation','workspace_dependencies','multi_agent','multi_agent_v2','memories','chronicle','goals','sleep_tool','code_mode','code_mode_host','code_mode_only','tool_suggest','skill_search','skill_mcp_dependency_install','shell_snapshot','hooks','default_mode_request_user_input']:lines.append(feature+' = false')
        position=lines.index('enabled_tools = ["observe", "act", "calculate"]')+1
        lines[position:position]=['required = true','startup_timeout_sec = 120','tool_timeout_sec = 660']
        lines+=['skip_host_skill_discovery = true'];(home/'config.toml').write_text('\n'.join(lines)+'\n');shutil.copy2(home/'config.toml',out/'codex-config.toml');shutil.copy2(home/'models.json',out/'models.json')
        env.update(CODEX_HOME=str(home),ULAB_GATEWAY_TOKEN=relay_token)
        command=[binary,'exec','--strict-config','--skip-git-repo-check','--ignore-rules','--json','--model',model,'-']
    else:
        binary=shutil.which('claude');assert binary
        env.update(CLAUDE_CONFIG_DIR=str(home),ANTHROPIC_BASE_URL=f'http://127.0.0.1:{port}',ANTHROPIC_API_KEY=relay_token,CLAUDE_CODE_MAX_OUTPUT_TOKENS='32000',API_TIMEOUT_MS='86400000',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1',DISABLE_AUTOUPDATER='1',ENABLE_TOOL_SEARCH='false')
        command=[binary,'--print','--bare','--no-chrome','--strict-mcp-config','--mcp-config',str(w/'.mcp.json'),'--tools','','--allowedTools','mcp__ulab__observe,mcp__ulab__act,mcp__ulab__calculate','--disable-slash-commands','--setting-sources','','--permission-mode','dontAsk','--system-prompt',SYSTEM,'--model',model,'--effort','high','--output-format','stream-json','--verbose']
    if a.checkpoint:
        body,history_report=restore_history(a.checkpoint,restore_report)
        if (a.checkpoint/'model-visible-images').exists():shutil.copytree(a.checkpoint/'model-visible-images',out/'model-visible-images',copy_function=link_or_copy)
        else:
            (out/'model-visible-images').mkdir()
            for frame in (a.checkpoint/'environment-record').glob('*.png'):link_or_copy(frame,out/'model-visible-images'/frame.name)
        old_policy=a.checkpoint/'run-record/wire/image-policy-state.json'
        if old_policy.exists():
            (out/'wire').mkdir(exist_ok=True);shutil.copy2(old_policy,out/'wire/image-policy-state.json')
        old_cache=a.checkpoint/'run-record/wire/prompt-cache-recovery.json'
        if old_cache.exists():
            (out/'wire').mkdir(exist_ok=True);shutil.copy2(old_cache,out/'wire/prompt-cache-recovery.json')
        if anthropic:sid,history_file=seed_claude(home,w,body,model)
        else:sid,history_file=seed_codex(home,w,body,a.codex_template,model)
        history_report.update(nativeSessionId=sid,nativeHistoryFile=str(history_file),historyItems=len(body.get('input',body.get('messages',[]))))
        (out/'history-restore.json').write_text(json.dumps(history_report,indent=2))
        continuation='Continue the task from the current scene. The environment and your previous conversation have been restored.'
        repair_notice=a.checkpoint/'repair-notice.txt'
        if repair_notice.exists():continuation+=' '+repair_notice.read_text().strip()
        if budget_notice:continuation+=' '+budget_notice
        elif a.no_action_budget or removed_action_budget:continuation+=' The previous action-count limit has been removed; continue until you submit your answer.'
        if a.reopen:continuation+=' You may continue working and submit another answer.'
        (w/'prompt.txt').write_text(continuation+'\n');(out/'continuation-prompt.txt').write_text(continuation+'\n')
        if anthropic:command+=['--resume',sid]
        else:command=[x for x in command if x!='-']+['resume',sid,'-']
    agent_port=__import__('urllib.parse',fromlist=['urlparse']).urlparse(c['agent_url']).port
    sandbox_forwarders=[]
    if sys.platform=='darwin':
        profile=['(version 1)','(allow default)','(deny network-outbound)','(deny appleevent-send)',f'(allow network-outbound (remote tcp "localhost:{agent_port}"))',f'(allow network-outbound (remote tcp "localhost:{port}"))']
        for path in [Path.home()/'Documents',Path.home()/'Downloads',Path('/Volumes'),Path.home()/'.codex',Path.home()/'.claude',ROOT,out]:profile.append('(deny file-read* file-write* (subpath '+json.dumps(str(path.resolve()))+'))')
        (w/'trial.sb').write_text('\n'.join(profile)+'\n');shutil.copy2(w/'trial.sb',out/'sandbox.sb');command=['/usr/bin/sandbox-exec','-f',str(w/'trial.sb'),*command]
    elif sys.platform.startswith('linux'):
        from linux_sandbox import prepare
        command,sandbox_forwarders,sandbox_report=prepare(w,env,command,[agent_port,port])
        (out/'sandbox.json').write_text(json.dumps(sandbox_report,indent=2))
    else:raise RuntimeError('No verified whole-client sandbox for this platform')
    (out/'command.json').write_text(json.dumps(command,indent=2))
    relay=[sys.executable,str(ROOT/'harness/gateway_trial_proxy.py'),'--port',str(port),'--spec',str(a.spec.resolve()),'--log-dir',str(out/'wire'),'--tool-schemas',str(schema_path)]+(['--capture-only'] if a.capture_only else [])
    started=time.time();stop_reason=None;code=None;proc=None
    def signal_native(signum):
        if sys.platform.startswith('linux'):
            import linux_sandbox
            linux_sandbox.signal_native_process(proc.pid,w,signum)
        else:os.killpg(proc.pid,signum)
    with (out/'proxy.log').open('wb') as log:
        proxy=subprocess.Popen(relay,stdout=log,stderr=log,start_new_session=True,env={**os.environ,'PFE_RELAY_TOKEN':relay_token})
        try:
            for _ in range(100):
                try:
                    with socket.create_connection(('127.0.0.1',port),timeout=.1):break
                except OSError:time.sleep(.05)
            else:raise RuntimeError('Relay did not start')
            with (w/'prompt.txt').open('rb') as prompt,(out/'events.jsonl').open('wb') as events,(out/'stderr.txt').open('wb') as errors:
                proc=subprocess.Popen(command,stdin=prompt,stdout=events,stderr=errors,env=env,cwd=w,start_new_session=True)
                while proc.poll() is None:
                    state=operator('GET',url)
                    live={'model':model,'harness':harness,'pid':proc.pid,'driverPid':os.getpid(),'sessionId':c['session_id'],'step':state['step'],'phase':state['phase'],'score':state['score'],'seconds':round(time.time()-started,2),'wallTimeLimitSeconds':None,'actionBudget':state.get('actionBudget'),'updatedAt':time.time(),'resumedFromStep':restore_report['step'] if restore_report else 0}
                    budget_state=tool_budget.read(w/'tool-budget.json') if a.tool_budget is not None else {}
                    if budget_state:
                        live.update(toolCalls=budget_state['used'],toolCallBudget=budget_state['limit'])
                        (out/'tool-budget-state.json').write_text(json.dumps(budget_state,indent=2))
                    (out/'live.json').write_text(json.dumps(live,indent=2))
                    if state['phase']!='active':stop_reason='environment_'+state['phase'];break
                    if tool_budget.should_stop(budget_state,state['phase']):stop_reason='tool_budget_exhausted';break
                    if not list((out/'wire').glob('????-request.json*')):
                        diagnostics=(out/'stderr.txt').read_text(errors='replace')
                        if 'failed to spawn thread' in diagnostics or 'Could not create otel exporter' in diagnostics:
                            stop_reason='native_startup_runtime_panic';break
                    time.sleep(5)
                if proc.poll() is None:
                    signal_native(signal.SIGTERM)
                    try:proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:signal_native(signal.SIGKILL);proc.wait()
                code=proc.returncode
        finally:
            if proc is not None and proc.poll() is None:signal_native(signal.SIGTERM);proc.wait(timeout=15)
            proxy.terminate();proxy.wait(timeout=5)
            for forwarder in sandbox_forwarders:forwarder.shutdown();forwarder.server_close()
    state=operator('GET',url);(out/'operator-state.json').write_text(json.dumps(state,indent=2));os.chmod(out/'operator-state.json',0o600)
    summary={'model':model,'harness':harness,'reasoningEffort':'high','maxOutputTokens':32000,'harnessVersion':subprocess.check_output([binary,'--version'],text=True).strip(),'exitCode':code,'timedOut':False,'wallTimeLimitSeconds':None,'actionBudget':state.get('actionBudget'),'terminationReason':stop_reason or 'client_exit','seconds':round(time.time()-started,2),'sessionId':c['session_id'],'step':state['step'],'phase':state['phase'],'score':state['score'],'answer':state['state'].get('answer'),'result':state['state'].get('result'),'captureOnly':a.capture_only,'workspace':str(w),'resumedFromStep':restore_report['step'] if restore_report else 0,'reopenedTerminalAttempt':a.reopen}
    summary['contextPolicy']=CONTEXT_POLICY
    if a.tool_budget is not None:
        budget_state=tool_budget.read(w/'tool-budget.json')
        (out/'tool-budget-state.json').write_text(json.dumps(budget_state,indent=2))
        summary.update(toolCalls=budget_state['used'],toolCallBudget=budget_state['limit'],initialToolCalls=budget_state['initialUsed'])
        if tool_budget.should_stop(budget_state,state['phase']):
            summary.update(terminationReason='tool_budget_exhausted',phase='budget_exhausted',score=0)
    (out/'summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))

if __name__=='__main__':main()
