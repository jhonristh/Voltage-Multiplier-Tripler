# Three-Diode, Three-Capacitor Voltage Tripler — ECE Laboratory Bench

An interactive ECE laboratory documentary and benchtop sandbox visualizing an asymmetric three-diode (`D1–D3` `1N4148`), three-capacitor (`C1–C3` `100 µF`) differential voltage tripler (`Voltage Multiplier: Tripler — Group 4`) in pure HTML, CSS, SVG, and ES-module JavaScript.

## ECE Laboratory Setup & Topology

- **ESD-Safe Workbench & FR-4 Prototype Board**: Function generator `XFG1` (`Vp = 5.0 V` lab default, `60 Hz`, `Rs = 2.0 Ω`) drives node `A` against `COM (0.00 V GND)`.
- **Positive Doubler (`C1, D1, D2, C2`)**: `D1` clamps node `B` near `-Vf` on negative half-cycles so `C1` charges toward `Vp − Vf`; on positive swings `V(B) = V(A) + V(C1)` pumps `C2` through `D2` toward `+(2Vp − 2Vf)`.
- **Negative Rectifier (`D3, C3`)**: `D3` conducts on negative peaks to charge `C3` (`+` at `COM/GND`, `−` at `OUT−`) toward `−(Vp − Vf)`.
- **Differential Output (`OUT+ − OUT−`)**: Sums across `COM` across load resistor `R1` (`100 kΩ` lab default) to `V(C2) + V(C3) ≈ 3(Vp − Vf)`.
- **Benchtop Instruments**:
  - **Handheld Fluke-style DMM** comparing live `VOUT`, `OUT+/OUT−`, `Ripple p-p`, `Ideal 3·Vp`, `Model 3(Vp − Vf)`, and user-entered **Multisim** and **Bench DMM** measurements.
  - **Tektronix 475A CRT Oscilloscope** displaying synchronized 4-channel phosphor-teal waveforms (`CH1 Vin`, `OUT+`, `OUT−`, `DIFF`) plus `Ideal 3·Vp` reference.

See [circuit-model-and-storyboard.md](docs/circuit-model-and-storyboard.md) for the nodal equations and 8-act storyboard.

## Running Locally & Testing

```bash
python -m http.server 8765
```

Open `http://localhost:8765` in a modern desktop browser.

Run electrical simulation tests with Node:

```bash
node --test tests/simulation.test.mjs
```

## Exporting 16:9 Video

Click **Export 16:9 Video** to capture the pure 16:9 ECE laboratory SVG stage (without control deck chrome) at `1280×720` or `1920×1080` into a downloadable `.webm` (or `.mp4` where supported). To convert `.webm` to H.264 `.mp4`:

```bash
ffmpeg -i voltage-tripler-documentary-1080p.webm -c:v libx264 -pix_fmt yuv420p -crf 18 voltage-tripler-documentary-1080p.mp4
```

## QA Checklist

- [x] Electrical solver separated from SVG/animation layers (`js/simulation.js`)
- [x] All 7 unit tests pass (`node --test tests/simulation.test.mjs`)
- [x] ECE Workbench SVG stage, Tektronix 475A CRT, Fluke-style DMM LCD, and Multisim/Bench comparison verified in browser
