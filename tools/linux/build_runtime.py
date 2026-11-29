"""Create a minimal native-client runtime for the PFE Linux namespace launcher."""
import argparse
import os
import re
import shutil
import subprocess
import sys
import sysconfig
import tempfile
from pathlib import Path


def is_elf(path):
    with path.open("rb") as stream:
        return stream.read(4) == b"\x7fELF"


def build(root, runtime_bin, clients):
    libraries = set()

    def install(source, target=None):
        source = Path(source)
        out = root / (target or source).relative_to("/")
        if out.exists():
            return
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, out)
        out.chmod(0o555 if os.access(source, os.X_OK) else 0o444)
        if is_elf(out):
            libraries.add(source)

    interpreter = Path("/usr/bin/python3")
    install(interpreter)
    install(interpreter, interpreter.resolve())
    install(interpreter, runtime_bin / "python3")
    install(Path("/bin/sh"))
    for client in clients:
        path = runtime_bin / client
        if path.is_symlink() or not path.is_file() or not is_elf(path):
            raise ValueError(f"Place a regular native Linux executable at {path}")
        install(path)
    if "claude" in clients:
        shim = runtime_bin.parent / "proc_readlink.so"
        with tempfile.TemporaryDirectory() as tmp:
            compiled = Path(tmp) / shim.name
            source = Path(__file__).with_name("proc_readlink.c")
            subprocess.run(["cc", "-shared", "-fPIC", "-O2", str(source), "-o", str(compiled), "-ldl"], check=True)
            install(compiled, shim)
            # The shim depends only on libc/libdl, also linked by the interpreter.
            libraries.discard(compiled)

    excluded = {"__pycache__", "site-packages", "dist-packages", "test", "tests",
                "ensurepip", "idlelib", "tkinter"}
    for base in {sysconfig.get_path("stdlib"), sysconfig.get_config_var("DESTSHARED")}:
        if not base:
            continue
        for directory, folders, files in os.walk(base):
            folders[:] = [name for name in folders if name not in excluded]
            for name in files:
                path = Path(directory) / name
                if path.is_file():
                    install(path)
    # ldd resolves the transitive loader dependencies of each trusted ELF input.
    for path in sorted(libraries):
        result = subprocess.run(["ldd", str(path)], capture_output=True, text=True,
                                env={**os.environ, "LC_ALL": "C"})
        output = result.stdout + result.stderr
        if "not found" in output or (result.returncode and not any(
            message in output for message in ("not a dynamic executable", "statically linked")
        )):
            raise RuntimeError(f"Could not resolve dependencies for {path}: {output.strip()}")
        for name in re.findall(r"(/[^\s()]+)", result.stdout):
            if Path(name).is_file():
                install(Path(name))
    for directory in ("tmp", "dev", "proc/self", "etc", "workspace"):
        (root / directory).mkdir(parents=True, exist_ok=True)
    files = {"passwd": "pfe-agent:x:0:0:PFE sandbox:/workspace:/bin/sh\n",
             "hosts": "127.0.0.1 localhost\n", "nsswitch.conf": "hosts: files\n"}
    for name, data in files.items():
        path = root / "etc" / name
        path.write_text(data)
        path.chmod(0o444)
    # The other OS user must be able to traverse the materialized template.
    for directory, _, _ in os.walk(root):
        Path(directory).chmod(0o755)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-bin", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("clients", choices=("codex", "claude"), nargs="+")
    args = parser.parse_args()
    if sys.platform != "linux" or Path(sys.executable).resolve() != Path("/usr/bin/python3").resolve():
        parser.error("Run with /usr/bin/python3 on the Linux machine that will run the trials")
    target = args.output.absolute()
    if target.exists() or target.is_symlink():
        parser.error("--output must be a new directory")
    with tempfile.TemporaryDirectory(dir=target.parent) as temporary:
        root = Path(temporary) / "image"
        root.mkdir()
        build(root, args.runtime_bin.resolve(), args.clients)
        root.rename(target)
    print(target)


if __name__ == "__main__":
    main()
