"""Mount-free Linux isolation for native ULAB clients on restricted containers.

The operator owns an immutable runtime image. A different, existing OS account
runs in its own user/PID/network namespaces and a materialized chroot. Only two
loopback ports bridge through per-workspace Unix sockets. No experiment code,
reference solution, author state, or gateway secrets enters the chroot.
"""
import ctypes
import errno
import fcntl
import hashlib
import json
import os
import re
from pathlib import Path
import select
import shutil
import signal
import socket
import socketserver
import struct
import subprocess
import sys
import threading
import time


def pump(left, right):
    try:
        sockets = [left, right]
        while sockets:
            readable, _, _ = select.select(sockets, [], [], 60)
            for source in readable:
                data = source.recv(65536)
                target = right if source is left else left
                if not data:
                    return
                target.sendall(data)
    finally:
        left.close()
        right.close()


class UnixForwarder(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True
    allow_reuse_address = True

def signal_native_process(supervisor_pid,workspace,signum):
    """Signal only the namespace init/native descendants of this exact trial."""
    snapshot=subprocess.check_output(['ps','-ww','-eo','pid=,ppid=,args='],text=True);processes={};children={}
    for line in snapshot.splitlines():
        fields=line.strip().split(None,2)
        if len(fields)!=3:continue
        pid,parent=int(fields[0]),int(fields[1]);processes[pid]=fields[2];children.setdefault(parent,[]).append(pid)
    matches=[pid for pid,command in processes.items() if command.split() and Path(command.split()[0]).name in ('python3','python3.12') and '--enter' in command.split() and str(Path(workspace)/'namespace.json') in command.split()]
    queue=list(matches);native=[];seen=set()
    while queue:
        pid=queue.pop()
        if pid in seen:continue
        seen.add(pid)
        command=processes.get(pid,'');queue.extend(children.get(pid,[]));args=command.split()
        if args and Path(args[0]).name in ('codex','claude'):native.append(pid)
    targets=native if signum in (signal.SIGKILL,signal.SIGSTOP,signal.SIGCONT) else matches
    if not targets:raise RuntimeError('Cannot identify exact native namespace to signal')
    for pid in targets:
        subprocess.run(['sudo','-n','-u',os.environ.get('ULAB_SANDBOX_USER','pfe-agent'),'/bin/kill','-'+str(signum),str(pid)],check=True,capture_output=True)


def prepare(workspace, env, command, ports):
    workspace = Path(workspace).absolute()
    template = Path(os.environ['ULAB_SANDBOX_TEMPLATE']).resolve()
    runtime = Path(os.environ['ULAB_RUNTIME_BIN']).resolve().parent
    account = os.environ.get('ULAB_SANDBOX_USER', 'pfe-agent')
    roots = Path(os.environ.get('ULAB_SANDBOX_ROOTS', '/tmp/ulab-sandbox-roots'))
    roots.mkdir(exist_ok=True); roots.chmod(0o711)
    rootfs = roots / workspace.name / 'root'
    # Some filesystems permit same-directory links but reject cross-directory
    # links. A byte-preserving copy retains the same namespace isolation.
    def materialize_runtime(source, destination):
        try:
            return os.link(source, destination)
        except OSError as error:
            if error.errno not in (errno.EXDEV, errno.EPERM, errno.EACCES, errno.EOPNOTSUPP):
                raise
            return shutil.copy2(source, destination)
    shutil.copytree(template, rootfs, copy_function=materialize_runtime, symlinks=True)
    inner = rootfs / str(workspace).lstrip('/')
    inner.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(workspace), str(inner))
    workspace.symlink_to(inner, target_is_directory=True)
    # Only the public per-session workspace is writable by the sandbox account.
    for parent, dirs, files in os.walk(inner):
        os.chmod(parent, 0o777)
        for name in files:
            path = Path(parent) / name
            if not path.is_symlink(): path.chmod(0o777 if path.stat().st_mode & 0o111 else 0o666)
    (rootfs / 'tmp').chmod(0o1777)
    for name in ['null', 'zero', 'urandom', 'random']:
        path = rootfs / 'dev' / name
        path.write_bytes(os.urandom(1048576) if name in ('urandom', 'random') else b'')
        path.chmod(0o666)
    # No host proc mount is exposed. Bun also needs its own process maps for
    # libc's main-thread stack discovery; a trusted init supplies only that file.
    (rootfs / 'proc/self/exe').symlink_to(command[0])
    if Path(command[0]).name=='claude':
        os.mkfifo(rootfs/'proc/self/maps',0o666)
        (rootfs/'proc/self/maps').chmod(0o666)
        # Each open receives a complete regular-file snapshot. Sharing a FIFO
        # between concurrent Bun memory probes permits empty/concatenated reads.
        diagnostics = workspace / '.native-proc'
        diagnostics.mkdir(mode=0o777); diagnostics.chmod(0o777)
        for name in ['statm','stat']:
            (rootfs/'proc/self'/name).symlink_to(str(diagnostics/name))
        os.mkfifo(diagnostics/'exec-gate',0o666)
        (diagnostics/'exec-gate').chmod(0o666)
    forwards = []
    for index, port in enumerate(ports):
        sockpath = workspace / ('channel-' + str(index) + '.sock')
        class Handler(socketserver.BaseRequestHandler):
            def handle(self, destination=port):
                remote = socket.create_connection(('127.0.0.1', destination), timeout=30)
                remote.settimeout(None)
                pump(self.request, remote)
        server = UnixForwarder(str(sockpath), Handler)
        sockpath.chmod(0o666)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        forwards.append(server)
    helper = Path('/tmp') / ('ulab-linux-entry-' + hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:16] + '.py')
    if not helper.exists(): shutil.copy2(__file__, helper); helper.chmod(0o644)
    allowed = sorted(os.sched_getaffinity(0))
    offset = int(hashlib.sha256(workspace.name.encode()).hexdigest()[:8], 16) % len(allowed)
    payload = workspace / 'namespace.json'
    payload.write_text(json.dumps({'rootfs': str(rootfs), 'workspace': str(workspace), 'ports': ports,
        'command': command, 'nativePreload':str(runtime/'proc_readlink.so') if Path(command[0]).name=='claude' else None,
        'affinity': [allowed[offset], allowed[(offset+1) % len(allowed)]]}))
    payload.chmod(0o644)
    child_env = {**env, 'HOME': str(workspace / ('codex-home' if 'CODEX_HOME' in env else 'claude-home')),
        'USER': account, 'LOGNAME': account, 'TOKIO_WORKER_THREADS': '2'}
    if Path(command[0]).name=='claude':
        child_env.update(ULAB_PROC_BRIDGE_SOCKET=str(workspace/'proc-bridge.sock'))
    launch = ['sudo', '-n', '-u', account, '/usr/bin/env'] + [k+'='+v for k,v in child_env.items()]
    launch += ['/usr/bin/unshare', '--user', '--map-root-user', '--net', '--pid', '--fork',
               '/usr/bin/python3', '-S', str(helper), '--enter', str(payload)]
    if os.environ.get('ULAB_SANDBOX_TRACE')=='1':
        index=launch.index('/usr/bin/unshare');launch[index:index]=['/usr/bin/strace','-f','-o',str(workspace/'native.strace')]
    return launch, forwards, {'kind': 'linux-user-pid-net-chroot', 'rootfs': str(rootfs),
        'workspace': str(workspace), 'account': account, 'forwardedPorts': ports,
        'experimentSourcesMounted': False, 'capabilitiesDropped': True}


def drop_capabilities():
    libc = ctypes.CDLL(None, use_errno=True)
    # Root in this namespace never becomes privileged again after exec.
    if libc.prctl(28, 1 | 2 | 4 | 8, 0, 0, 0):
        raise OSError(ctypes.get_errno(), 'Cannot lock namespace securebits')
    for capability in range(64): libc.prctl(24, capability, 0, 0, 0)
    class Header(ctypes.Structure):
        _fields_ = [('version',ctypes.c_uint32),('pid',ctypes.c_int)]
    class Data(ctypes.Structure):
        _fields_ = [('effective',ctypes.c_uint32),('permitted',ctypes.c_uint32),('inheritable',ctypes.c_uint32)]
    header = Header(0x20080522, 0); data = (Data*2)()
    if libc.capset(ctypes.byref(header), ctypes.byref(data)):
        raise OSError(ctypes.get_errno(), 'Cannot clear namespace capabilities')
    if libc.prctl(38, 1, 0, 0, 0): raise OSError(ctypes.get_errno(), 'Cannot set no_new_privs')
    libc.prctl(4, 0, 0, 0, 0)  # The trusted forwarding init is not ptraceable.


def enter(payload):
    config = json.loads(Path(payload).read_text())
    # These handles stay exclusively in the nondumpable trusted init. Native
    # children receive no inherited descriptors to the outer filesystem.
    proc_fd=os.open('/proc',os.O_RDONLY|os.O_DIRECTORY)
    host_pid=int(re.search(r'^NSpid:\s*(\d+)',Path('/proc/self/status').read_text(),re.M)[1])
    os.sched_setaffinity(0, config['affinity'])
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as control:
        value = fcntl.ioctl(control, 0x8913, struct.pack('16sh', b'lo', 0))
        flags = struct.unpack('16sh', value[:18])[1]
        fcntl.ioctl(control, 0x8914, struct.pack('16sh', b'lo', flags | 1))
    os.chroot(config['rootfs']); os.chdir(config['workspace'])
    drop_capabilities()
    servers = []
    for index, port in enumerate(config['ports']):
        path = str(Path(config['workspace']) / ('channel-' + str(index) + '.sock'))
        class Handler(socketserver.BaseRequestHandler):
            def handle(self, socket_path=path):
                remote = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                remote.connect(socket_path); pump(self.request, remote)
        class Server(socketserver.ThreadingTCPServer):
            daemon_threads = True
            allow_reuse_address = True
        server = Server(('127.0.0.1', port), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start(); servers.append(server)
    command = config['command']
    if config.get('nativePreload'):
        # Gate exec until the actual child's first snapshots and broker exist.
        # No host descriptor is inherited, including by the temporary launcher.
        gate = str(Path(config['workspace'])/'.native-proc/exec-gate')
        launcher = ('import os,sys,json; '
                    'f=open(sys.argv[1],"rb"); ready=f.read(1); f.close(); '
                    'assert ready==b"1"; '
                    'os.environ["LD_PRELOAD"]=sys.argv[2]; '
                    'cmd=json.loads(sys.argv[3]); os.execvpe(cmd[0],cmd,os.environ)')
        command = [sys.executable,'-S','-c',launcher,gate,config['nativePreload'],json.dumps(command)]
    process = subprocess.Popen(command, close_fds=True)
    if Path(config['command'][0]).name=='claude':
        child_fd=os.open(f'{host_pid}/task/{host_pid}/children',os.O_RDONLY,dir_fd=proc_fd)
        child_ids=os.read(child_fd,4096).decode().split();os.close(child_fd)
        if len(child_ids)!=1:raise RuntimeError('Cannot identify isolated native child')
        native_host_pid=int(child_ids[0])
        class OwnFdHandler(socketserver.BaseRequestHandler):
            def handle(self):
                try:
                    peer,uid,gid=struct.unpack('3i',self.request.getsockopt(socket.SOL_SOCKET,socket.SO_PEERCRED,12))
                    if peer!=process.pid:raise OSError(errno.EACCES,'Only the native process may resolve its own descriptors')
                    packet=self.request.recv(4,socket.MSG_WAITALL)
                    if len(packet)!=4:return
                    number=struct.unpack('!I',packet)[0]
                    if number>1000000:raise OSError(errno.EBADF,'Invalid descriptor')
                    target=os.readlink(f'{native_host_pid}/fd/{number}',dir_fd=proc_fd)
                    if target.startswith(config['rootfs']+'/'):target=target[len(config['rootfs']):]
                    raw=os.fsencode(target);self.request.sendall(struct.pack('!II',0,len(raw))+raw)
                except OSError as error:self.request.sendall(struct.pack('!II',error.errno or errno.EIO,0))
        bridge=UnixForwarder(os.environ['ULAB_PROC_BRIDGE_SOCKET'],OwnFdHandler)
        os.chmod(os.environ['ULAB_PROC_BRIDGE_SOCKET'],0o666)
        threading.Thread(target=bridge.serve_forever,daemon=True).start();servers.append(bridge)
        def own_process_file(name):
            try:
                while process.poll() is None:
                    descriptor=os.open('/proc/self/'+name,os.O_WRONLY)
                    try:
                        maps_fd=os.open(f'{native_host_pid}/'+name,os.O_RDONLY,dir_fd=proc_fd)
                        with os.fdopen(maps_fd,'rb') as source:data=source.read()
                        with os.fdopen(descriptor,'wb',closefd=False) as target:target.write(data)
                    except (BrokenPipeError,ProcessLookupError,FileNotFoundError):pass
                    finally:os.close(descriptor)
            except Exception as error:
                print('Trusted native-map bridge failed: '+repr(error),file=sys.stderr,flush=True)
                if process.poll() is None:process.terminate()
        threading.Thread(target=own_process_file,args=('maps',),daemon=True).start()
        diagnostics=Path(config['workspace'])/'.native-proc'
        def publish_memory_snapshots():
            for name in ['statm','stat']:
                descriptor=os.open(f'{native_host_pid}/'+name,os.O_RDONLY,dir_fd=proc_fd)
                with os.fdopen(descriptor,'rb') as source:data=source.read()
                if not data:raise RuntimeError('Empty native process diagnostics')
                target=diagnostics/name;temporary=diagnostics/(name+'.next')
                # Exclusive create prevents a native-created symlink from
                # redirecting even this public, write-only diagnostic path.
                descriptor=os.open(temporary,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o444)
                try:
                    with os.fdopen(descriptor,'wb') as output:output.write(data)
                    os.replace(temporary,target)
                finally:
                    if temporary.exists():temporary.unlink()
        publish_memory_snapshots()
        def own_memory_snapshots():
            try:
                while process.poll() is None:
                    publish_memory_snapshots();time.sleep(0.05)
            except (ProcessLookupError,FileNotFoundError):pass
            except Exception as error:
                print('Trusted memory snapshot bridge failed: '+repr(error),file=sys.stderr,flush=True)
                if process.poll() is None:process.terminate()
        threading.Thread(target=own_memory_snapshots,daemon=True).start()
        with open(gate,'wb',buffering=0) as ready:ready.write(b'1')
    def stop(signum, frame):
        if process.poll() is None: process.send_signal(signum)
    signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
    code = process.wait()
    os.close(proc_fd)
    # Expose only the completed public native journal to the operator for exact
    # continuation. Experiment data lives outside this filesystem entirely.
    for parent, dirs, files in os.walk(config['workspace']):
        path = Path(parent)
        if path.stat().st_uid == os.getuid(): path.chmod(0o755)
        for name in files:
            path = Path(parent)/name
            if not path.is_symlink() and path.stat().st_uid == os.getuid(): path.chmod(0o644)
    return code if code >= 0 else 128-code


if __name__ == '__main__':
    if sys.argv[1] != '--enter': raise SystemExit('Operator namespace entry only')
    raise SystemExit(enter(sys.argv[2]))
