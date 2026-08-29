# PV SCADA MQTT Interface Contract

## 1. Overview
This document specifies the standard MQTT topic structure, JSON payload formats, QoS levels, retain policies, and communication contracts between the Embedded/IoT layer (ESP32 / Simulators) and the SCADA / Backend platform via the EMQX MQTT broker.

---

## 2. Topic Architecture & Conventions

**Root Prefix**: `PV/device/{deviceId}/`  
Where `{deviceId}` is a unique hardware identifier (e.g., `ESP32_PV_01`, `SIM_PV_ARRAY_01`).

| Topic | Direction | QoS | Retain | Frequency / Trigger | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PV/device/{deviceId}/telemetry` | Device &rarr; Broker | 0 or 1 | `false` | Periodic (e.g., 1 Hz - 5 Hz) | High-frequency sensor & electrical metrics |
| `PV/device/{deviceId}/state` | Device &rarr; Broker | 1 | `true` | On Change / Heartbeat (30s) | Lifecycle state, relay status, health, LWT |
| `PV/device/{deviceId}/alarm` | Device &rarr; Broker | 1 or 2 | `false` | On Event (Immediate) | Safety trips, threshold violations, faults |
| `PV/device/{deviceId}/command` | Broker &rarr; Device | 1 | `false` | Asynchronous (SCADA Triggered) | Control commands (Relay OPEN/CLOSE, Reset) |
| `PV/device/{deviceId}/ack` | Device &rarr; Broker | 1 | `false` | On Command Receipt/Execution | Execution feedback & command status |

---

## 3. Topic Specifications & Payloads

### 3.1. Telemetry Topic: `PV/device/{deviceId}/telemetry`
Published periodically by the device to deliver live measurements.

```json
{
  "deviceId": "ESP32_PV_01",
  "timestamp": 1771952400,
  "metrics": {
    "voltage_v": 48.32,
    "current_a": 8.45,
    "power_w": 408.30,
    "energy_wh": 12450.8,
    "temperature_c": 34.2,
    "irradiance_wm2": 820.5
  },
  "diagnostics": {
    "rssi": -65,
    "free_heap_bytes": 182420,
    "uptime_seconds": 3600
  }
}
```

---

### 3.2. State Topic: `PV/device/{deviceId}/state`
Used for lifecycle tracking, Last Will and Testament (LWT), and state machine synchronization.

**Standard State Payload:**
```json
{
  "deviceId": "ESP32_PV_01",
  "timestamp": 1771952400,
  "state": "RUNNING",
  "relay": {
    "main_relay": "CLOSED",
    "aux_relay": "OPEN",
    "trip_status": "NORMAL"
  },
  "topology_status": "VALID",
  "firmware_version": "1.0.0",
  "ip_address": "192.168.1.120",
  "connection": "ONLINE"
}
```

**Last Will and Testament (LWT) Payload:**
- **Topic**: `PV/device/{deviceId}/state`
- **QoS**: `1`
- **Retain**: `true`
```json
{
  "deviceId": "ESP32_PV_01",
  "connection": "OFFLINE",
  "state": "DISCONNECTED",
  "timestamp": 1771952400
}
```

---

### 3.3. Alarm Topic: `PV/device/{deviceId}/alarm`
Published immediately whenever a protection rule trips, a fail-safe event occurs, or an anomaly is detected.

```json
{
  "deviceId": "ESP32_PV_01",
  "alarmId": "ALM-20260826-001",
  "timestamp": 1771952400,
  "severity": "CRITICAL",
  "alarm_type": "OVER_CURRENT_TRIP",
  "description": "DC current exceeded safety threshold of 15.0A (measured: 18.2A)",
  "source": "TRIP_TABLE_PROTECTION",
  "trigger_value": 18.2,
  "threshold_value": 15.0,
  "action_taken": "RELAY_FORCE_OPENED",
  "resulting_state": "TRIPPED"
}
```

---

### 3.4. Command Topic: `PV/device/{deviceId}/command`
Subscribed to by the ESP32 to receive control orders from the SCADA HMI.

```json
{
  "commandId": "CMD-987654321",
  "deviceId": "ESP32_PV_01",
  "timestamp": 1771952400,
  "action": "SET_RELAY",
  "params": {
    "relay_id": "main_relay",
    "target_state": "OPEN"
  },
  "issuer": "operator_admin"
}
```

**Supported Actions:**
- `SET_RELAY` (`params`: `relay_id`, `target_state` [`OPEN`, `CLOSE`])
- `RESET_FAULT` (`params`: `clear_alarms` [`true`, `false`])
- `EMERGENCY_STOP` (`params`: `immediate` [`true`])
- `SET_TELEMETRY_RATE` (`params`: `rate_hz` [`1` - `10`])
- `REBOOT` (`params`: `delay_ms` [`1000`])

---

### 3.5. Acknowledgment Topic: `PV/device/{deviceId}/ack`
Published by the device immediately after receiving and evaluating/executing a command.

```json
{
  "commandId": "CMD-987654321",
  "deviceId": "ESP32_PV_01",
  "timestamp": 1771952401,
  "status": "SUCCESS",
  "action": "SET_RELAY",
  "message": "Main relay successfully opened.",
  "execution_time_ms": 15,
  "current_state": "SAFE_STANDBY"
}
```

**Status Codes:**
- `SUCCESS`: Command executed as requested.
- `REJECTED`: Command rejected due to interlock / safety state (e.g., cannot close relay while in `FAULT_TRIPPED` state).
- `FAILED`: Hardware execution error (e.g., relay feedback discrepancy).
- `INVALID_PARAMS`: Malformed or unsupported command payload.

---

## 4. Quality of Service (QoS) & Broker Configuration

- **Broker**: EMQX (MQTT 3.1.1 / 5.0 compatible)
- **Clean Session**: `true` (standard runtime), with persistent state retained on `PV/device/{deviceId}/state`.
- **Keep-Alive Interval**: 30 seconds.
- **Heartbeat Rate**: State published every 30 seconds if no transitions occur.
