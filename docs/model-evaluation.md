# Run a model on Physics First Exam

Start the local [benchmark service](../README.md#quick-start) and activate its Python environment. Run the commands below from the repository root.

The native trial launcher supports Codex with a Responses API endpoint and Claude Code with a Messages API endpoint. Install the native client for the protocol you use. On macOS the launcher uses Seatbelt. Linux requires a separate sandbox user and a runtime template. [Linux setup](../tools/linux/README.md)

Save a request specification as `runs/spec.json`. For example, this configures the Codex launcher for a vision-capable model on the Responses API.

```bash
mkdir -p runs
cat > runs/spec.json <<'JSON'
{
  "url": "https://api.openai.com/v1/responses",
  "body": {
    "model": "YOUR_MODEL_ID",
    "reasoning": {"effort": "high"},
    "max_output_tokens": 32000
  }
}
JSON
```

For Claude Code, use a Messages endpoint ending in `/v1/messages`. Set `body.model` to the provider's model ID and `body.max_tokens` to the output limit. The launcher selects the native client from the endpoint.

Set `ULAB_GATEWAY_TOKEN` in the operator's environment to a credential for that endpoint. With the service running, select a fresh output directory for the trial.

```bash
python server/run_gateway_trial.py \
  --spec runs/spec.json \
  --config tasks/capillary-tension/config.json \
  --out runs/capillary-trial
```

The launcher exports the prompt and MCP bridge to a fresh agent workspace. The operator retains the simulator, reference policy, verifier, and provider credential. Read the outcome and tool count in `runs/capillary-trial/summary.json`.
