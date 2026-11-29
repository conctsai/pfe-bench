# Native model trials on Linux

Local reference replays need only the browser service described in the [project README](../../README.md). The native launcher additionally starts the model client in a separate user, PID, and network namespace. It copies a minimal runtime into the trial root and forwards two loopback ports for the agent API and model relay.

Use a Linux host with enabled unprivileged user namespaces, util-linux (`unshare`), glibc, and `/usr/bin/python3`. The operator needs noninteractive `sudo -u` access to a dedicated, existing unprivileged OS user. The default user is `pfe-agent`. Set `ULAB_SANDBOX_USER` to use a different dedicated user. Building for Claude Code also requires a C compiler.

Check that the kernel permits the required namespace mappings for the dedicated user before building the runtime. The following command exits successfully without output on a compatible host.

```bash
sudo -n -u pfe-agent unshare --user --map-root-user --net --pid --fork /usr/bin/true
```

Place the native Linux executable for each client you use in an operator-owned directory outside the checkout. The binaries must be named `codex` or `claude`. Choose an existing parent directory for the new runtime image. For example, for a Codex trial with an executable at `/opt/pfe/bin/codex`, run the following commands from the repository root.

```bash
export ULAB_RUNTIME_BIN=/opt/pfe/bin
export ULAB_SANDBOX_TEMPLATE="$PWD/.pfe-runtime"
/usr/bin/python3 tools/linux/build_runtime.py \
  --runtime-bin "$ULAB_RUNTIME_BIN" --output "$ULAB_SANDBOX_TEMPLATE" codex
```

To include Claude Code, place `claude` in the same binary directory and pass `codex claude` when building a fresh template. The builder includes the host's system Python standard library, the selected native executables, and their shared libraries. For Claude Code it also builds the process-descriptor shim.

Keep both environment variables set when running `server/run_gateway_trial.py`. Install the service dependencies in the operator's virtual environment. The agent's isolated MCP process uses system Python. The operator can set `ULAB_SANDBOX_ROOTS` to a dedicated working directory for trial roots. Its parent directories must allow traversal by the sandbox user.
