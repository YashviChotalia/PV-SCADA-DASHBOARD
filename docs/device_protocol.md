# PV SCADA Device Protocol & Control Specification

## 1. System Overview
This specification details the embedded operational architecture, fail-safe state machine, relay trip table, sensor acquisition standards, and command interlocks for the ESP32 firmware and device simulator within the PV SCADA ecosystem.

---

## 2. Device State Machine

The firmware implements a deterministic, fail-safe Finite State Machine (FSM).

```
   +------------------+
   |   INITIALIZING   | <---------+ (Power On / Hard Reset)
   +--------+---------+           |
            | (Sensors Validated) |
            v                     |
   +------------------+           |
   |   SAFE_STANDBY   | ----------+
   +--------+---------+           |
            | (Command: CLOSE)    |
            v                     |
   +------------------+           |
   |     RUNNING      |           |
   +--------+---------+           |
            | (Threshold Alert)   |
            v                     |
   +------------------+           |
   |     WARNING      |           |
   +--------+---------+           |
            | (Trip Exceeded)     |
            v                     |
   +------------------+           |
   |  FAULT_TRIPPED   | ----------+ (Manual Reset / Acknowledged)
   +--------+---------+
            | (Emergency Stop)
            v
   +------------------+
   |  SAFE_SHUTDOWN   |
   +------------------+
```

### State Definitions

| State | Main Relay | Aux Relay | Telemetry Publishing | Description |
| :--- | :--- | :--- | :--- | :--- |
| `INITIALIZING` | OPEN | OPEN | Disabled | Hardware self-test, ADC calibration, WiFi/MQTT connection setup. |
| `SAFE_STANDBY` | OPEN | OPEN | Active (1 Hz) | System healthy, relays safe/isolated, awaiting close command. |
| `RUNNING` | CLOSED | CLOSED | Active (1 - 5 Hz) | Normal power generation and transfer to load/grid. |
| `WARNING` | CLOSED | CLOSED | Active (5 Hz) | Parametric boundary reached (e.g., high temp). Fast logging active. |
| `FAULT_TRIPPED` | OPEN | OPEN | Active (1 Hz) | Hardware protection tripped. Relay forced OPEN. Awaiting reset. |
| `SAFE_SHUTDOWN` | OPEN | OPEN | Active (0.2 Hz) | Emergency stop activated or critical sensor loss. |

---

## 3. Relay Trip Table & Protection Thresholds

The relay trip logic evaluates sampled metrics against the safety thresholds below. If a limit is exceeded for longer than the persistence delay, an immediate hardware trip is triggered.

| Fault Condition | Parameter | Warning Level | Trip Level | Persistence (Trip Delay) | Trip Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Over-Voltage (DC)** | `voltage_v` | > 52.0 V | > 58.0 V | 50 ms | Force Relay OPEN, Transition to `FAULT_TRIPPED` |
| **Under-Voltage (DC)** | `voltage_v` | < 36.0 V | < 30.0 V | 500 ms | Force Relay OPEN, Transition to `FAULT_TRIPPED` |
| **Over-Current (DC)** | `current_a` | > 12.0 A | > 15.0 A | 20 ms | Force Relay OPEN, Transition to `FAULT_TRIPPED` |
| **Reverse Current** | `current_a` | < -0.2 A | < -0.5 A | 10 ms | Force Relay OPEN, Transition to `FAULT_TRIPPED` |
| **Over-Temperature** | `temperature_c`| > 65.0 °C | > 80.0 °C | 1000 ms | Force Relay OPEN, Transition to `FAULT_TRIPPED` |
| **Sensor Fault / Open** | ADC range | N/A | Out of Range | 100 ms | Force Relay OPEN, Transition to `SAFE_SHUTDOWN` |
| **E-Stop (Hardware/MQTT)** | Input Signal | N/A | Triggered | 0 ms (Immediate) | Force Relay OPEN, Transition to `SAFE_SHUTDOWN` |

---

## 4. Topology Validation Protocol

Before transitioning from `INITIALIZING` to `SAFE_STANDBY` (or before closing the main relay), the firmware runs an automated **Topology Validation Routine**:

1. **Sensor Continuity & Polarity Check**:
   - Verify non-negative open-circuit voltage during daylight (or simulated test profile).
   - Ensure measured current is `~0.0 A` when the relay is in the `OPEN` state.
2. **Relay Interlock & Feedback Verification**:
   - Verify hardware auxiliary contact feedback matches command state.
   - Discrepancy between command and feedback flag triggers an immediate `RELAY_FEEDBACK_FAULT`.
3. **ADC / Communication Bus Health**:
   - Validate I2C / SPI communication with power monitors (e.g., INA219 / INA226 or custom analog frontend).
   - Reject operation if sensor readings are stuck at rail limits ($0\text{V}$ or $3.3\text{V}$ fixed ADC codes).

---

## 5. Command Handling & Interlock Logic

To ensure fail-safe operation:

1. **Relay Close Interlocks**:
   - A `SET_RELAY: CLOSE` command is **REJECTED** if:
     - Current state is `FAULT_TRIPPED`, `SAFE_SHUTDOWN`, or `INITIALIZING`.
     - Topology validation has not passed.
     - Voltage or Current exceeds warning thresholds at the time of the request.
2. **Fault Reset Policy**:
   - A `RESET_FAULT` command will only transition the state from `FAULT_TRIPPED` back to `SAFE_STANDBY` if:
     - Measured metrics have returned to safe operating windows for at least 3 seconds.
     - All active alarms are cleared.
