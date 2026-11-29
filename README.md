# Physics First Exam

**Can frontier agents complete foundational physics experiments?** Physics First Exam (PFE) puts an agent in 110 interactive 3D undergraduate physics labs. Each task gives the agent a measurement goal, an unconfigured experimental setup, and a camera. The agent must decide what to measure, operate the apparatus, read its scales, and submit a numerical result.

For example, closing a vernier caliper reveals its zero offset. An agent that measures the specimen without first checking the closed jaws carries that offset into every reading. Other experiments introduce random variation, such as Brownian motion in the Millikan oil-drop experiment. Selected tasks also change a physical parameter, so a familiar textbook constant must be measured in the simulated lab.

![Distribution of 110 experiments across five disciplines and the instruments used in PFE](docs/assets/task-distribution.png)

The benchmark spans **mechanics (28)**, **optics (26)**, **electromagnetism (26)**, **thermodynamics (15)**, and **modern physics (15)**. It includes 38 instrument classes, 78 specialized apparatus classes, and 1,056 interactive scene objects. Browse the [task catalog](tasks/catalog.json).

## Run an experiment

The local service uses Python, Playwright, and Chromium. The following commands assume Python 3.12 on macOS or Linux. Replaying a reference requires no model account or API key.

```bash
git clone https://github.com/conctsai/pfe-bench.git
cd pfe-bench
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m playwright install chromium
python server/service.py
```

On a fresh Linux system, use `python -m playwright install --with-deps chromium` to install the browser's system dependencies. The service listens on loopback. The default operator, agent, and renderer ports are 18780, 18781, and 18782 respectively. On headless hosts without working hardware WebGL, set `ULAB_CHROME_ARGS='["--use-angle=swiftshader","--enable-unsafe-swiftshader"]'` in the service environment.

In a second terminal at the repository root, replay the capillary surface-tension experiment twice. The second command performs the same measurements and changes only the submitted answer.

```bash
source .venv/bin/activate
python tools/replay.py capillary-tension
python tools/replay.py capillary-tension --wrong-answer
```

Both commands send 25 actions through the agent API and check the returned 1280 × 720 PNG at each step. The expected scores are `1` for the reference and `0` for the wrong answer. Replace `capillary-tension` with another ID from the catalog to run that experiment.

## Agent interface and scoring

The agent receives the task instruction, a 1280 × 720 RGB view, and the current step and episode status. It locates controls in normalized image coordinates. The simulation clock stays paused between turns, so model latency does not change a measurement.

| MCP tool | What the agent can do |
| --- | --- |
| `observe` | Inspect the current frame and step. |
| `act` | Move the camera with `look` or `front`. Manipulate apparatus with `pick`, `move`, `rotate`, `release`, `turn`, or `press`. Advance simulated time with `wait` or submit estimates with `answer`. |
| `calculate` | Evaluate arithmetic and scientific functions, or reduce columns of readings the agent supplies. |

Each task defines the quantities and units required by its final `answer`. The external verifier assigns a binary score. Passing requires every requested quantity to fall within its task-specific tolerance. The paper reports pass rate across tasks and within each discipline.

The paper uses one attempt per task, high reasoning effort, a 95,000-token automatic context-compaction threshold, and **500 cumulative tool calls**. Calls to `observe`, `act`, and `calculate` all consume budget. Reference-action files contain only the actions sent to the simulator.

## Run a model

The native trial launcher supports Codex with a Responses API endpoint and Claude Code with a Messages API endpoint. Install the native client for the protocol you use. On macOS the launcher uses Seatbelt. Linux requires a separate sandbox user and a runtime template. [Linux setup](tools/linux/README.md)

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

## Repository layout

| Path | Contents |
| --- | --- |
| [tasks/](tasks/) | One directory per released experiment. Each includes its configuration, prompt, action schema, simulation and scoring source, reference actions, and a wrong-answer control. |
| [core/](core/) and [experiments/](experiments/) | Shared Three.js and physics components and simulator dependencies. Task-specific source lives in `tasks/<id>/src/`. |
| [server/](server/) | Browser worlds, operator and agent endpoints, session creation, and the native trial launcher. |
| [harness/](harness/) | MCP bridge, calculator, tool-call accounting, and model API adapters. |
| [tools/replay.py](tools/replay.py) | Command-line replay of a released task through the agent API. |

## Paper

*Physics First Exam: Can Frontier Agents Complete Foundational Physics Experiments?*

Zhengzhou Cai, Yuxin Chen, Jiazhou Xu, Shugui Liu, Rui Wang, Xierui Song, Xiangnan He, Xiang Wang, An Zhang, and Tat-Seng Chua.

The paper compares nine model–harness pairs. GPT-6-Astra with Codex achieves the highest reported pass rate at **50.0%**. All evaluated open-weight pairs score below 12%. The failure analysis finds that weaker agents often struggle to read or control the apparatus, while stronger agents more often leave measurement errors uncorrected.
