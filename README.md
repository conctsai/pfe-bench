# Physics First Exam

<p align="center">
  <a href="tasks/catalog.json"><img src="https://img.shields.io/badge/Dataset-110_labs-176B67?style=for-the-badge" alt="Browse the 110 experiments"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Quick_start-Replay_a_lab-23578A?style=for-the-badge" alt="Replay an experiment locally"></a>
  <a href="docs/model-evaluation.md"><img src="https://img.shields.io/badge/Evaluation-Run_a_model-614B89?style=for-the-badge" alt="Run a model on PFE"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-2EA44F?style=for-the-badge" alt="Apache License 2.0"></a>
</p>

**Physics First Exam (PFE)** is a benchmark of 110 interactive 3D experiments in mechanics, optics, electromagnetism, thermodynamics, and modern physics. Agents use visual feedback to operate instruments and collect measurements. To pass an experiment, an agent must report every requested quantity within its specified tolerance.

[![Figure 1 from the Physics First Exam manuscript. The upper panel shows the model comparison. The lower panel shows 15 laboratory scenes across five disciplines.](docs/assets/pfe-overview.png)](docs/assets/pfe-overview.png)

## Quick start

Use Python 3.12 on macOS or Linux. A reference replay runs locally without a model account or API key.

```bash
git clone https://github.com/conctsai/pfe-bench.git
cd pfe-bench
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m playwright install chromium
python server/service.py
```

In a second terminal, open the same checkout and replay the surface-tension experiment.

```bash
source .venv/bin/activate
python tools/replay.py capillary-tension
python tools/replay.py capillary-tension --wrong-answer
```

Both runs make the same measurements. The first submits the reference answer and scores `1`. The second changes only the final answer and scores `0`. Each takes 25 actions. To try another lab, pass its ID from the [task catalog](tasks/catalog.json).

<details>
<summary>Linux browser setup and service ports</summary>

On a fresh Linux system, run `python -m playwright install --with-deps chromium` to install Chromium and its system dependencies. If a headless host lacks working hardware WebGL, start the service with software rendering.

```bash
ULAB_CHROME_ARGS='["--use-angle=swiftshader","--enable-unsafe-swiftshader"]' python server/service.py
```

The service binds to loopback. The operator API, agent API, and renderer use ports 18780, 18781, and 18782, respectively.

</details>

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
@unpublished{caiPhysicsFirstExam,
  title  = {Physics First Exam: Can Frontier Agents Complete Foundational Physics Experiments?},
  author = {Zhengzhou Cai and Yuxin Chen and Jiazhou Xu and Shugui Liu and
            Rui Wang and Xierui Song and Xiangnan He and Xiang Wang and
            An Zhang and Tat-Seng Chua},
  note   = {Manuscript}
}
```

## License

The benchmark code and task data are released under the [Apache License 2.0](LICENSE). The bundled libraries include their own license notices for [Three.js](core/lib3d/vendor/THREE_LICENSE.txt) and [Rapier](core/lib3d/vendor/LICENSE-rapier).
