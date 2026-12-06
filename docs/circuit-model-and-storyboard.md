# Three-Diode, Three-Capacitor Differential Voltage Tripler — ECE Lab Model & Storyboard

## 1. Electrical Topology & Polarity Verification (Group 4 Multisim / Lab Setup)

This visualization models an **asymmetric ground-referenced differential voltage tripler** (`Voltage Multiplier: Tripler — Group 4`) composed of a **Greinacher positive voltage doubler** above `COM (GND)` and a **half-wave negative peak rectifier** below `COM (GND)`, driven by function generator `XFG1`.

### 1.1 Circuit Nodes
- `COM / GND` (`0.00 V`): Reference datum shared by `XFG1` common return, `D1` anode, `C2` negative plate, and `C3` positive plate.
- `A (VAC)`: `XFG1` `+` node after internal source resistance `Rs = 2.0 Ω`.
- `B (N1)`: Junction between `C1(+)`, `D1(cathode)`, and `D2(anode)`.
- `OUT+`: Positive output rail at `D2(cathode)`, `C2(+)`, `R1` top, and `+` output post.
- `OUT-`: Negative output rail at `D3(anode)`, `C3(-)`, `R1` bottom, and `-` output post.

### 1.2 Component List & Connections

| Designator | Type | Nominal Spec | Terminal A | Terminal B | Functional Role |
|---|---|---|---|---|---|
| `XFG1` | Function Generator | `Vp = 5.0 V` default (`5–15 V`), `f = 60 Hz`, `Rs = 2.0 Ω` | `A` (via `Rs`) | `COM (GND)` | `Vs(t) = -Vp * sin(2π f t)` (`phase0 = π` so first active half-cycle is negative) |
| `C1` | Aluminum Electrolytic | `100 µF`, `ESR = 0.2 Ω` | `-` at `A` | `+` at `B` | Input coupling / charge-pump capacitor (`V_C1 ≈ Vp - Vf`) |
| `D1` | Small-Signal Diode (`1N4148`) | `Vf ≈ 0.70 V` | Anode at `GND` | Cathode at `B` | Clamps `B` to `≥ -Vf` on negative half-cycles, charging `C1` |
| `D2` | Small-Signal Diode (`1N4148`) | `Vf ≈ 0.70 V` | Anode at `B` | Cathode at `OUT+` | Transfers boosted `V(A) + V_C1` charge into `C2` on positive half-cycles |
| `C2` | Aluminum Electrolytic | `100 µF`, `ESR = 0.2 Ω` | `+` at `OUT+` | `-` at `GND` | Positive doubler reservoir (`OUT+ ≈ +2Vp - 2Vf`) |
| `D3` | Small-Signal Diode (`1N4148`) | `Vf ≈ 0.70 V` | Anode at `OUT-` | Cathode at `A` | Conducts on negative half-cycles to pull `OUT-` negative |
| `C3` | Aluminum Electrolytic | `100 µF`, `ESR = 0.2 Ω` | `+` at `GND` | `-` at `OUT-` | Negative reservoir (`V_C3 = V(GND) - V(OUT-) ≈ Vp - Vf`, `OUT- ≈ -(Vp - Vf)`) |
| `R1` | Load Resistor | `100 kΩ` lab default (`1 MΩ` / `22 kΩ` / `4.7 kΩ`) | `OUT+` | `OUT-` | Differential load across `VOUT = OUT+ - OUT-` |

### 1.3 Steady-State Analytical Targets (`Vp = 5.0 V` Lab Default, `Vf ≈ 0.7 V`)
- `Ideal 3·Vp = 15.00 V`
- `Model 3(Vp − Vf) ≈ 12.90 V` (`V_C2 ≈ +8.6 V`, `V_C3 ≈ 4.3 V`, `OUT- ≈ -4.3 V`)
- User can compare live simulated `VOUT` and `Ripple p-p` directly against entered **Multisim** and **Bench DMM** readings on the handheld multimeter LCD.

---

## 2. Numerical Solver Formulation (Separated Simulation Layer)

The electrical engine (`js/simulation.js`) solves the continuous-time nonlinear circuit using **Modified Nodal Analysis (MNA)** with **Backward Euler** capacitor discretization and **4×4 Newton-Raphson** iteration over the unknown node vector `v = [v_VAC, v_N1, v_POS, v_NEG]^T`:

1. **Source Branch (`Vs` + `Rs`)**: `G_s = 1 / R_s`, `i_s = G_s * (v_VAC - V_s(t))`.
2. **Capacitor Companion Model (Backward Euler with ESR)**:
   - For capacitor `k` with capacitance `C_k`, previous capacitor core voltage `v_{C,k}^prev`, and equivalent conductance:
     `G_{C,k} = 1 / (ESR_k + Δt / C_k)`
   - Branch current from `+` to `-`: `i_{C,k} = G_{C,k} * (v_+ - v_- - v_{C,k}^prev)`.
   - After Newton-Raphson convergence: `v_{C,k}^new = v_{C,k}^prev + (Δt / C_k) * i_{C,k}`.
3. **Smooth $C^1$ Shockley-Linearized Diode Model**:
   - Parameters: `Is = 1e-11 A`, `nVt = 0.032 V`, `rOn = 0.5 Ω`, `gLeak = 1e-9 S`.
   - Linearization threshold `v_lin = nVt * ln(nVt / (Is * rOn)) ≈ 0.7225 V`.
   - For `v_d <= v_lin`: `I(v_d) = Is * (exp(v_d / nVt) - 1) + gLeak * v_d` (clamped at `v_d >= -10` inside `exp`).
   - For `v_d > v_lin`: `I(v_d) = I(v_lin) + (1 / rOn + gLeak) * (v_d - v_lin)` — strictly continuous value and derivative, preventing `exp` overflow.
4. **Newton-Raphson Solver**:
   - Substep size: `Δt = 1 / (freq * 240)` (`≈ 69.4 µs` at `60 Hz`).
   - Damped step (`max |Δv| <= 0.25 V` per iteration), partial-pivoting 4×4 Gaussian elimination, stopping at `max |Δv| < 1e-8 V` (max 40 iterations).

---

## 3. 8-Act Documentary Storyboard (`0.0 s – 73.0 s`)

| Act | Time Window | Sim Rate (`cycles/s`) | Camera `(cx, cy, zoom)` | Focus & Technical Narrative |
|---|---|---|---|---|
| **Act 01** | `0.0 – 7.5 s` | `0.00` (Power OFF) | `(960, 410, 0.94 -> 1.00)` | Cinematic Title & Blueprint Reveal — architectural grid fade-in, component silhouette reveal, zero-energy baseline. |
| **Act 02** | `7.5 – 16.0 s` | `0.00` (Power OFF) | `(860, 400, 1.06)` | Topology & Component Architecture — spotlight sequence across `Vs`, `GND`, positive doubler (`C1, D1, D2, C2`), negative rectifier (`D3, C3`), and differential terminals (`VOUT+, VOUT-`). |
| **Act 03** | `16.0 – 27.0 s` | `0.5 / 11.0` (`0.04545`) | `(540, 430, 1.48)` | First Negative Half-Cycle (`0.0 -> 0.5` cycle): Dual Charging — `D1` & `D3` conduct, `D2` reverse-biased; `C1` & `C3` charge simultaneously toward `~9.3 V`. |
| **Act 04** | `27.0 – 38.5 s` | `0.5 / 11.5` (`0.04348`) | `(860, 290, 1.52)` | First Positive Half-Cycle (`0.5 -> 1.0` cycle): Charge-Pump Boost — `D2` conducts, `D1` & `D3` block; `V(N1) = Vs + V_C1` pumps `C2` toward `+9.3 V`. |
| **Act 05** | `38.5 – 49.5 s` | `6.0 / 11.0` (`0.54545`) | `(870, 390, 1.12)` | Multi-Cycle Charge-Pump Buildup (`1.0 -> 7.0` cycles) — authentic stair-step buildup on `C2` toward `+18.6 V` while `C3` holds `-9.3 V`. |
| **Act 06** | `49.5 – 59.5 s` | `0.35` (`7.0 -> 10.5`) | `(1380, 390, 1.24)` | Differential Output Summation — architectural dimension brackets highlight `+18.6 V - (-9.3 V) = 27.9 V` across `VOUT+` and `VOUT-`. |
| **Act 07** | `59.5 – 66.5 s` | `0.45` (`10.5 -> 13.65`) | `(960, 385, 1.00)` | Full System Overview & Oscilloscope Sync — steady-state narrow peak conduction pulses, ripple behavior, and 4-channel trace sync. |
| **Act 08** | `66.5 – 73.0 s` | `0.30` (`13.65 -> 15.6`) | `(960, 385, 0.98)` | Cinematic Conclusion & Interactive Handoff — steady-state engineering spec plate and transition into Interactive Lab mode. |
