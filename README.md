# Physics First Exam: Can Frontier Agents Complete Foundational Physics Experiments?

<p align="center">
  <a href="tasks/catalog.json"><img src="https://img.shields.io/badge/Dataset-110_labs-176B67?style=for-the-badge" alt="Browse the 110 experiments"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Quick_start-Evaluate_a_model-23578A?style=for-the-badge" alt="Evaluate a model"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-2EA44F?style=for-the-badge" alt="Apache License 2.0"></a>
</p>

**Physics First Exam (PFE)** is a physically grounded benchmark that recreates 110 foundational undergraduate-level physics experiments from five disciplines as interactive 3D laboratories driven by code. We reconstruct real laboratory apparatus that must be configured, calibrated, and read repeatedly, and allow agents to operate it only through a unified visual interface without privileged access.

Given an experimental goal, the agent observes the rendered RGB frame and acts directly in image coordinates, whether turning an instrument knob or aligning optical elements to bring interference fringes into focus. This requires sound experimental design, fine-grained visual reading and physical manipulation of apparatus, systematic error mitigation, and rigorous data analysis. An external verifier accepts the final answer only if every requested physical quantity falls within its task-specific error tolerance.

[![Figure 1 from the Physics First Exam manuscript. The upper panel shows the model comparison. The lower panel shows 15 laboratory scenes across five disciplines.](docs/assets/pfe-overview.png)](docs/assets/pfe-overview.png)

## Quick start

Use Python 3.12 and a vision-capable model that supports tool calls. The commands below use the Codex CLI and the OpenAI Responses API. On macOS, install the CLI with `brew install --cask codex`. On Linux, prepare the [sandbox runtime](tools/linux/README.md) for the CLI. Claude Code and other compatible endpoints are covered in the [model evaluation guide](docs/model-evaluation.md).

**1. Start the benchmark service.** Run these commands in the first terminal and leave the service running.

```bash
git clone https://github.com/conctsai/pfe-bench.git
cd pfe-bench
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m playwright install chromium
python server/service.py
```

**2. Configure your model.** In a second terminal, open the same `pfe-bench` directory. Set `OPENAI_API_KEY` in your environment, then run

```bash
source .venv/bin/activate
export ULAB_GATEWAY_TOKEN="$OPENAI_API_KEY"
mkdir -p runs
cp examples/responses.json runs/model.json
```

Edit `runs/model.json` and replace `YOUR_MODEL_ID` with the model you want to evaluate.

**3. Evaluate one experiment.** This launches the model on the capillary surface-tension task with the paper’s 500-tool-call budget.

```bash
python server/run_gateway_trial.py --spec runs/model.json \
  --config tasks/capillary-tension/config.json --out runs/capillary-tension
```

Read `score`, `toolCalls`, and `terminationReason` in `runs/capillary-tension/summary.json`. A score of `1` is a pass and `0` is a failure. A `null` score means the trial ended without a grade. Each trial needs a fresh output directory.

**4. Evaluate all 110 experiments.** The following runs one independent trial per task with the same model settings.

```bash
suite=$(mktemp -d "$PWD/runs/suite-XXXXXX")
for config in tasks/*/config.json; do
  task=$(basename "$(dirname "$config")")
  python server/run_gateway_trial.py --spec runs/model.json \
    --config "$config" --out "$suite/$task" || break
done
```

Each task writes its own `summary.json` under `$suite`. [Calculate the overall and per-discipline pass rates](docs/model-evaluation.md#score-a-full-benchmark-run).

## How an experiment runs

The agent receives a task instruction and a 1280 × 720 RGB image. It locates apparatus in image coordinates, adjusts its setup, and reads the resulting frames. An instrument can have a systematic zero offset or show random fluctuations. Some labs also change a physical constant, so the agent must infer its value from measurements.

| MCP tool | Operation |
| --- | --- |
| `observe` | Inspect the current frame and episode status. |
| `act` | Aim the camera with `look` and `front`. Handle the apparatus with `pick`, `move`, `rotate`, `release`, `turn`, and `press`. Advance simulated time with `wait` or submit measurements with `answer`. |
| `calculate` | Perform arithmetic, evaluate scientific functions, or reduce columns of readings. |

The 11 operations in Figure 1 comprise the ten action names and the calculator. The MCP bridge groups the ten actions under `act` and provides `observe` for requesting a frame.

The paper reports the fraction of experiments passed, overall and by discipline.

The paper uses **one attempt and 500 cumulative tool calls per experiment**, with high reasoning effort and automatic context compaction at 95,000 tokens. Observations and calculations count toward the budget alongside actions. The launcher supports Codex and Claude Code. [Run a model](docs/model-evaluation.md)

## The benchmark

| Discipline | Labs | Examples |
| --- | ---: | --- |
| Mechanics | 28 | [Cart collisions](tasks/cart-collision-video-tracking/), [string stiffness](tasks/string-stiffness/), [vernier calipers](tasks/vernier-150-v10/) |
| Optics | 26 | [Grating spectrometry](tasks/grating-spacing/), [Michelson interferometry](tasks/michelson-doublet/), [Newton’s rings](tasks/newtonrings/) |
| Electromagnetism | 26 | [Oscilloscope frequency measurements](tasks/oscilloscope-xy/), [microwave Bragg diffraction](tasks/microwave-bragg/), [Hall effect](tasks/hall/) |
| Thermodynamics | 15 | [Gas heat-capacity ratio](tasks/gas-adiabatic-ruchardt/), [Stirling cycles](tasks/heat-engine-pv/), [calorimetry](tasks/calorimetry/) |
| Modern physics | 15 | [Electron diffraction](tasks/electron-diffraction/), [Franck–Hertz experiment](tasks/franckhertz/), [photoelectric effect](tasks/photoelectric/) |

The labs span 38 instrument classes, 78 specialized apparatus classes, and 1,056 interactive scene objects. Each task directory contains the experimental configuration, prompt, action schema, simulator and scoring source, reference actions, and a wrong-answer control. [Instrument and apparatus breakdown](docs/assets/task-distribution.png)

Shared components live in [core](core/) and [experiments](experiments/). The [server](server/) hosts the worlds and the [harness](harness/) connects agents to them.

## Citation

```bibtex
@unpublished{cai2026pfe,
  title  = {Physics First Exam: Can Frontier Agents Complete Foundational Physics Experiments?},
  author = {Zhengzhou Cai and Yuxin Chen and Jiazhou Xu and Shugui Liu and
            Rui Wang and Xierui Song and Xiangnan He and Xiang Wang and
            An Zhang and Tat-Seng Chua},
  note   = {Manuscript}
}
```

## License

The benchmark code and task data are released under the [Apache License 2.0](LICENSE). The bundled libraries include their own license notices for [Three.js](core/lib3d/vendor/THREE_LICENSE.txt) and [Rapier](core/lib3d/vendor/LICENSE-rapier).
