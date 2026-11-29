#!/usr/bin/env python3
"""Small stdio MCP bridge. This file has no renderer, answers, seed or filesystem tools."""
import json, os, sys, urllib.request, urllib.error
from pathlib import Path
from tool_budget import claim
from calculator import TOOL as CALCULATOR_TOOL, calculate
URL=os.environ.get('ULAB_AGENT_URL','http://127.0.0.1:18781').rstrip('/')
TOKEN=os.environ.get('ULAB_AGENT_TOKEN','')
def request(path,body=None):
    data=None if body is None else json.dumps(body,allow_nan=False).encode()
    r=urllib.request.Request(URL+path,data=data,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'})
    with urllib.request.urlopen(r,timeout=600 if sys.platform.startswith('linux') else 35) as response:return json.load(response)
def tools():
    schema=request('/v1/schema')['action']
    properties={}
    for branch in schema['oneOf']:
        for key,value in branch.get('properties',{}).items():
            if key=='action':continue
            if key not in properties:properties[key]=value
            elif properties[key]!=value:
                variants=properties[key].get('anyOf',[properties[key]])
                if value not in variants:variants=variants+[value]
                properties[key]={'anyOf':variants}
    properties['action']={'type':'string','enum':[b['properties']['action']['const'] for b in schema['oneOf']]}
    action_schema={'type':'object','properties':properties,'required':['action'],'additionalProperties':False}
    return [
      {'name':'observe','description':'Observe the current image.','inputSchema':{'type':'object','properties':{},'additionalProperties':False},'annotations':{'readOnlyHint':True,'openWorldHint':False}},
      {'name':'act','description':'Execute one action and return the next image. Pass the action name and its parameters directly as fields. The answer action submits the result and ends the session.','inputSchema':action_schema,'annotations':{'readOnlyHint':False,'destructiveHint':False,'openWorldHint':False}},
      CALCULATOR_TOOL,
    ]
def call(name,args):
    with claim(Path(__file__).with_name('tool-budget.json'), name):
        return execute_call(name,args)

def execute_call(name,args):
    if name=='calculate':
        value=calculate(args)
        return {'content':[{'type':'text','text':json.dumps({'result':value},allow_nan=False)}],'isError':False}
    if name=='observe':
        if args:raise ValueError('observe takes no arguments')
        result=request('/v1/observe')
    elif name=='act':result=request('/v1/act',args if isinstance(args.get('action'),dict) else {'action':args})
    else:raise ValueError('Unknown tool')
    text={k:result[k] for k in ['step','status','score'] if k in result}
    return {'content':[{'type':'text','text':json.dumps(text)},{'type':'image','data':result['image'],'mimeType':'image/png'}],'isError':False}
def handle(msg):
    method=msg.get('method');params=msg.get('params',{})
    if method=='initialize':return {'protocolVersion':params.get('protocolVersion','2025-06-18'),'capabilities':{'tools':{}},'serverInfo':{'name':'ulab','version':'2.3.0'}}
    if method=='ping':return {}
    if method=='tools/list':return {'tools':tools()}
    if method=='tools/call':
        try:return call(params.get('name'),params.get('arguments',{}))
        except urllib.error.HTTPError as e:
            detail=e.read().decode('utf-8',errors='replace')[:400]
            return {'content':[{'type':'text','text':f'Tool request failed (HTTP {e.code}): {detail}'}],'isError':True}
        except (urllib.error.URLError,ValueError,KeyError) as e:
            return {'content':[{'type':'text','text':'Tool request failed: '+str(e)[:160]}],'isError':True}
    if method=='prompts/list':return {'prompts':[]}
    if method=='resources/list':return {'resources':[]}
    raise ValueError('Unsupported method')
def bounded_frames(stream):
    # Incoming calls carry text and short numeric columns. PNGs travel only on stdout.
    limit = 128 * 1024
    while True:
        line = stream.readline(limit + 1)
        if not line:
            return
        if len(line) > limit:
            while line and not line.endswith(b'\n'):
                line = stream.readline(limit + 1)
            yield b''
        else:
            yield line


def parse_integer(token):
    if len(token) > 310:
        raise ValueError('Integer literal too long')
    return int(token)


for line in bounded_frames(sys.stdin.buffer):
    try:
        msg=json.loads(line,parse_int=parse_integer)
        if 'id' not in msg:continue
        try:out={'jsonrpc':'2.0','id':msg['id'],'result':handle(msg)}
        except Exception as e:out={'jsonrpc':'2.0','id':msg['id'],'error':{'code':-32602,'message':str(e)[:120]}}
    except Exception:out={'jsonrpc':'2.0','id':None,'error':{'code':-32700,'message':'Invalid JSON'}}
    sys.stdout.write(json.dumps(out,allow_nan=False)+'\n');sys.stdout.flush()
