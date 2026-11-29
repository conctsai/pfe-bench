"""Operator-side stream validation; never executes or invents an agent action."""
import copy, json
from responses_audit_proxy import ALLOWED

class IncompleteStream(RuntimeError):
    pass

def events(raw):
    result=[]
    for line in raw.decode(errors='replace').splitlines():
        if line.startswith('data:'):
            try: result.append(json.loads(line[5:]))
            except ValueError: pass
    return result

def response_items(raw, anthropic=False):
    es=events(raw)
    errors=[e for e in es if e.get('type') in ('error','response.failed')]
    if errors: raise IncompleteStream(json.dumps(errors[-1])[:800])
    if not anthropic:
        terminal=next((e for e in reversed(es) if e.get('type') in ('response.completed','response.incomplete')),None)
        if not terminal: raise IncompleteStream('Responses stream ended without a terminal event')
        if terminal['type']=='response.incomplete': raise IncompleteStream('Responses generation incomplete')
        return terminal.get('response',{}).get('output',[]) or [e['item'] for e in es if e.get('type')=='response.output_item.done']
    if not any(e.get('type')=='message_stop' for e in es): raise IncompleteStream('Anthropic stream ended without message_stop')
    blocks={}
    for e in es:
        t=e.get('type');i=e.get('index',0)
        if t=='content_block_start': blocks[i]=copy.deepcopy(e['content_block'])
        elif t=='content_block_delta':
            b=blocks[i];d=e['delta'];dt=d['type']
            if dt=='input_json_delta': b['_json']=b.get('_json','')+d['partial_json']
            elif dt=='text_delta': b['text']=b.get('text','')+d['text']
            elif dt=='thinking_delta': b['thinking']=b.get('thinking','')+d['thinking']
            elif dt=='signature_delta': b['signature']=b.get('signature','')+d['signature']
    for b in blocks.values():
        if '_json' in b:
            partial=b.pop('_json')
            # Empty input-json deltas are valid for a parameterless tool call.
            if partial.strip():b['input']=json.loads(partial)
    return [blocks[k] for k in sorted(blocks)]

def unexposed(items, anthropic=False):
    bad=[]
    for i in items:
        t=i.get('type','')
        if t in ('function_call','custom_tool_call','tool_use','server_tool_use'):
            if t not in ('function_call','tool_use') or i.get('name') not in ALLOWED: bad.append(i.get('name',t))
        elif t.endswith('_call'): bad.append(t)
    return bad

def reject_batch(body, items, anthropic=False):
    """Return a real tool-protocol error to the model; no tool in the batch ran."""
    bad=unexposed(items,anthropic)
    message='Tool batch rejected: undeclared tool '+', '.join(bad)+'. No tools were executed. Available tools: mcp__ulab__observe, mcp__ulab__act, mcp__ulab__calculate. Use the declared tool schemas.'
    if anthropic:
        calls=[i for i in items if i.get('type')=='tool_use']
        if len(calls)!=sum(i.get('type') in ('tool_use','server_tool_use') for i in items): raise ValueError('Cannot recover a server-side tool')
        body['messages'].extend([{'role':'assistant','content':items},{'role':'user','content':[{'type':'tool_result','tool_use_id':i['id'],'is_error':True,'content':message} for i in calls]}])
    else:
        if any(i.get('type','').endswith('_call') and i.get('type')!='function_call' for i in items): raise ValueError('Cannot recover a non-function tool')
        body['input'].extend(items)
        body['input'].extend({'type':'function_call_output','call_id':i['call_id'],'output':json.dumps({'error':message})} for i in items if i.get('type')=='function_call')
    return message

def retryable_status(status, raw):
    if status in (408,429,500,502,503,504): return True
    return status==400 and any(s in raw.decode(errors='replace').lower() for s in ('settings preface','connection reset','upstream connect','temporarily unavailable'))

def to_object(raw, anthropic=False):
    items=response_items(raw,anthropic)
    es=events(raw)
    if not anthropic:
        return next(e['response'] for e in reversed(es) if e.get('type')=='response.completed')
    obj=copy.deepcopy(next(e['message'] for e in es if e.get('type')=='message_start'));obj['content']=items
    for e in es:
        if e.get('type')=='message_delta':obj.update(e.get('delta',{}));obj.setdefault('usage',{}).update(e.get('usage',{}))
    return obj

def normalize_stream(raw, anthropic=False):
    """Normalize an actual JSON reply; content, tool inputs and IDs are unchanged."""
    if not raw.lstrip().startswith(b'{'):return raw
    obj=json.loads(raw)
    if obj.get('error'):raise IncompleteStream(json.dumps(obj['error'])[:800])
    if not anthropic:
        if obj.get('status')!='completed':raise IncompleteStream('Non-completed JSON response')
        es=[{'type':'response.created','response':{**obj,'output':[],'status':'in_progress'}}]
        for i,item in enumerate(obj.get('output',[])):
            es.extend([{'type':'response.output_item.added','output_index':i,'item':item},{'type':'response.output_item.done','output_index':i,'item':item}])
        es.append({'type':'response.completed','response':obj})
    else:
        if obj.get('type')!='message' or obj.get('stop_reason') is None:raise IncompleteStream('Incomplete Anthropic JSON message')
        es=[{'type':'message_start','message':{**obj,'content':[],'stop_reason':None,'stop_sequence':None}}]
        for i,block in enumerate(obj['content']):
            t=block['type'];start=copy.deepcopy(block);deltas=[]
            if t=='tool_use':start['input']={};deltas=[{'type':'input_json_delta','partial_json':json.dumps(block.get('input',{}))}]
            elif t=='text':start['text']='';deltas=[{'type':'text_delta','text':block['text']}]
            elif t=='thinking':
                start['thinking']='';start['signature']=''
                deltas=[{'type':'thinking_delta','thinking':block.get('thinking','')},{'type':'signature_delta','signature':block.get('signature','')}]
            es.append({'type':'content_block_start','index':i,'content_block':start})
            es.extend({'type':'content_block_delta','index':i,'delta':d} for d in deltas)
            es.append({'type':'content_block_stop','index':i})
        es.extend([{'type':'message_delta','delta':{k:obj[k] for k in ['stop_reason','stop_sequence','stop_details'] if k in obj},'usage':obj.get('usage',{})},{'type':'message_stop'}])
    return ''.join('event: '+e['type']+'\ndata: '+json.dumps(e)+'\n\n' for e in es).encode()
