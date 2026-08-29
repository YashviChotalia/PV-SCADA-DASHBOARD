#!/usr/bin/env python3
"""
PV SCADA - Device Simulator (Phase 2)
=====================================
Deterministic device state model, safety & protection engine, and MQTT
communication layer for the PV SCADA subsystem.

Implements:
- Full fail-safe state machine (docs/device_protocol.md Section 2)
- Relay trip table & persistence timing (docs/device_protocol.md Section 3)
- Automated topology validation (docs/device_protocol.md Section 4)
- Relay close and fault reset safety interlocks (docs/device_protocol.md Section 5)
- MQTT Telemetry, State (LWT), Alarm, Command, and ACK contracts (docs/mqtt_contract.md)
- In-flight fault injection & metric simulation for hardware-in-the-loop / unit testing.
"""

import argparse
import json
import logging
import math
import os
import signal
import ssl
import sys
import time
from collections import OrderedDict
from dataclasses import dataclass
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

try:
    import paho.mqtt.client as mqtt
except ImportError:
    print("[ERROR] 'paho-mqtt' library is required to run the simulator. Install via: pip install paho-mqtt", file=sys.stderr)
    sys.exit(1)


# =============================================================================
# Logging Configuration
# =============================================================================
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("DeviceSimulator")


# =============================================================================
# Documented Enums (docs/device_protocol.md)
# =============================================================================
class DeviceState(str, Enum):
    INITIALIZING = "INITIALIZING"
    SAFE_STANDBY = "SAFE_STANDBY"
    RUNNING = "RUNNING"
    RECONFIGURING = "RECONFIGURING"
    WARNING = "WARNING"
    FAULT_TRIPPED = "FAULT_TRIPPED"
    SAFE_SHUTDOWN = "SAFE_SHUTDOWN"


class RelayState(str, Enum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"


class TripStatus(str, Enum):
    NORMAL = "NORMAL"
    TRIPPED = "TRIPPED"


class AlarmSeverity(str, Enum):
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


# =============================================================================
# Modbus Protocol Enums & Constants (Requirement #5)
# =============================================================================
class ModbusCommsHealth(int, Enum):
    BAD = 0
    DEGRADED = 1
    GOOD = 2


class ModbusSiteMode(int, Enum):
    NORMAL = 0
    MAINTENANCE = 1
    FAULT_SAFE = 2


class ModbusTopology(int, Enum):
    SERIES = 0
    PARALLEL = 1
    THREE_S_TWO_P = 2
    BYPASS_MODE = 3


class ModbusQuality(int, Enum):
    GOOD = 0
    UNCERTAIN = 1
    BAD = 2
    STALE = 3
    OUT_OF_RANGE = 4
    ESTIMATED = 5


class ModbusPanelStatus(int, Enum):
    ACTIVE = 0
    BYPASSED = 1
    ISOLATED = 2
    FAULT = 3


class ModbusSwitchFault(int, Enum):
    OK = 0
    COMMANDED_NOT_ACTUAL = 1
    TIMEOUT = 2
    CONTACT_FAIL = 3


class ModbusOptTrigger(int, Enum):
    NONE = 0
    MISMATCH_DETECTED = 1
    PERIODIC_REEVAL = 2


class ModbusOptValidation(int, Enum):
    PENDING = 0
    SUCCESS = 1
    ROLLBACK = 2
    FAULT_SAFE = 3


class ModbusCmdStatus(int, Enum):
    IDLE = 0
    RECEIVED = 1
    VALIDATING = 2
    EXECUTING = 3
    ACCEPTED = 4
    REJECTED = 5


class ModbusRejectReason(int, Enum):
    NONE = 0
    INVALID_STATE = 1
    INSUFFICIENT_GAIN = 2
    INTERLOCK = 3
    AUTH_FAIL = 4


# =============================================================================
# Modbus Encoding / Decoding Utilities (Requirement #5)
# =============================================================================
def encode_uint16(val: float, scale: float = 1.0) -> int:
    """Encodes a numeric value to a scaled 16-bit unsigned integer (0..65535)."""
    int_val = int(round(val * scale))
    return max(0, min(65535, int_val)) & 0xFFFF


def decode_uint16(raw: int, scale: float = 1.0) -> float:
    """Decodes a 16-bit unsigned register value with scaling."""
    return (raw & 0xFFFF) / scale


def encode_int16(val: float, scale: float = 1.0) -> int:
    """Encodes a numeric value to a signed 16-bit two's complement integer."""
    int_val = int(round(val * scale))
    if int_val < 0:
        int_val = (int_val + 0x10000) & 0xFFFF
    return int_val & 0xFFFF


def decode_int16(raw: int, scale: float = 1.0) -> float:
    """Decodes a 16-bit signed register value with scaling."""
    val = raw & 0xFFFF
    if val >= 0x8000:
        val -= 0x10000
    return val / scale


def encode_uint32(val: float, scale: float = 1.0) -> Tuple[int, int]:
    """Encodes a 32-bit unsigned value across two registers in Big-Endian word order (High, Low)."""
    int_val = int(round(val * scale)) & 0xFFFFFFFF
    high_word = (int_val >> 16) & 0xFFFF
    low_word = int_val & 0xFFFF
    return high_word, low_word


def decode_uint32(high_word: int, low_word: int, scale: float = 1.0) -> float:
    """Decodes two 16-bit registers in Big-Endian order into a 32-bit float value."""
    int_val = ((high_word & 0xFFFF) << 16) | (low_word & 0xFFFF)
    return int_val / scale


# =============================================================================
# Protection Threshold Constants (docs/device_protocol.md Section 3)
# =============================================================================
# Over-Voltage: warning > 52.0 V, trip > 58.0 V, persistence 50 ms
OV_WARN_V = 52.0
OV_TRIP_V = 58.0
OV_PERSISTENCE_SEC = 0.050

# Under-Voltage: warning < 36.0 V, trip < 30.0 V, persistence 500 ms
UV_WARN_V = 36.0
UV_TRIP_V = 30.0
UV_PERSISTENCE_SEC = 0.500

# Over-Current: warning > 12.0 A, trip > 15.0 A, persistence 20 ms
OC_WARN_A = 12.0
OC_TRIP_A = 15.0
OC_PERSISTENCE_SEC = 0.020

# Reverse Current: warning < -0.2 A, trip < -0.5 A, persistence 10 ms
RC_WARN_A = -0.2
RC_TRIP_A = -0.5
RC_PERSISTENCE_SEC = 0.010

# Over-Temperature: warning > 65.0 °C, trip > 80.0 °C, persistence 1000 ms
OT_WARN_C = 65.0
OT_TRIP_C = 80.0
OT_PERSISTENCE_SEC = 1.000

# Sensor Fault / Open: persistence 100 ms -> SAFE_SHUTDOWN
SENSOR_FAULT_PERSISTENCE_SEC = 0.100

# Safe recovery window required before RESET_FAULT is allowed (Section 5.2)
FAULT_RESET_STABILIZATION_SEC = 3.0

# =============================================================================
# Communication & Sensor Timeout Constants (docs/device_protocol.md & Req #2)
# =============================================================================
MQTT_COMM_TIMEOUT_SEC = 10.0       # Max silence before MQTT communication is declared lost
MODBUS_COMM_TIMEOUT_SEC = 5.0      # Max silence before Modbus communication is declared lost
BACKEND_COMM_TIMEOUT_SEC = 15.0    # Max silence before Backend/Gateway is declared disconnected
SENSOR_STALE_TIMEOUT_SEC = 3.0     # Max age of sensor data before considered stale

# =============================================================================
# Command Freshness & Deduplication Constants (Requirement #3)
# =============================================================================
MAX_CLOCK_SKEW_MS = 5000           # Max allowed future/past clock skew in milliseconds (5.0s)
DEFAULT_COMMAND_TTL_MS = 5000      # Default TTL if needed (5.0s)
MAX_COMMAND_TTL_MS = 60000         # Maximum allowable command TTL in milliseconds (60.0s)
MAX_COMMAND_HISTORY_SIZE = 1000    # Bounded cache capacity for processed command IDs


# =============================================================================
# Metrics Data Class
# =============================================================================
@dataclass
class SimulatedMetrics:
    voltage_v: float = 48.0
    current_a: float = 0.0
    power_w: float = 0.0
    energy_wh: float = 12450.0
    temperature_c: float = 34.0
    irradiance_wm2: float = 820.0
    sensor_fault: bool = False
    relay_feedback_fault: bool = False
    rssi: int = -65
    free_heap_bytes: int = 182420


# =============================================================================
# Simulator Configuration
# =============================================================================
class SimulatorConfig:
    def __init__(
        self,
        device_id: str = "ESP32_PV_SCADA_01",
        broker_host: str = "broker.emqx.io",
        broker_port: int = 1883,
        username: str = "",
        password: str = "",
        keepalive: int = 30,
        heartbeat_interval: int = 30,
        telemetry_interval: float = 1.0,
        firmware_version: str = "1.0.0-sim",
        ip_address: str = "127.0.0.1",
        mqtt_timeout: float = MQTT_COMM_TIMEOUT_SEC,
        modbus_timeout: float = MODBUS_COMM_TIMEOUT_SEC,
        backend_timeout: float = BACKEND_COMM_TIMEOUT_SEC,
        sensor_stale_timeout: float = SENSOR_STALE_TIMEOUT_SEC,
        max_clock_skew_ms: int = MAX_CLOCK_SKEW_MS,
        default_ttl_ms: int = DEFAULT_COMMAND_TTL_MS,
        max_ttl_ms: int = MAX_COMMAND_TTL_MS,
        max_command_history: int = MAX_COMMAND_HISTORY_SIZE,
        mqtt_tls_enabled: bool = False,
        mqtt_ca_cert: Optional[str] = None,
        mqtt_client_cert: Optional[str] = None,
        mqtt_client_key: Optional[str] = None,
        mqtt_tls_insecure: bool = False,
    ):
        self.device_id = device_id
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.username = username
        self.password = password
        self.keepalive = keepalive
        self.heartbeat_interval = heartbeat_interval
        self.telemetry_interval = telemetry_interval
        self.firmware_version = firmware_version
        self.ip_address = ip_address
        self.mqtt_timeout = mqtt_timeout
        self.modbus_timeout = modbus_timeout
        self.backend_timeout = backend_timeout
        self.sensor_stale_timeout = sensor_stale_timeout
        self.max_clock_skew_ms = max_clock_skew_ms
        self.default_ttl_ms = default_ttl_ms
        self.max_ttl_ms = max_ttl_ms
        self.max_command_history = max_command_history
        self.mqtt_tls_enabled = mqtt_tls_enabled
        self.mqtt_ca_cert = mqtt_ca_cert
        self.mqtt_client_cert = mqtt_client_cert
        self.mqtt_client_key = mqtt_client_key
        self.mqtt_tls_insecure = mqtt_tls_insecure

        # MQTT Topic Architecture matching docs/mqtt_contract.md
        self.topic_prefix = f"PV/device/{self.device_id}"
        self.topic_telemetry = f"{self.topic_prefix}/telemetry"
        self.topic_state = f"{self.topic_prefix}/state"
        self.topic_alarm = f"{self.topic_prefix}/alarm"
        self.topic_command = f"{self.topic_prefix}/command"
        self.topic_ack = f"{self.topic_prefix}/ack"


# =============================================================================
# Safety & Protection State Machine
# =============================================================================
class DeviceStateMachine:
    """
    Implements the deterministic fail-safe state machine, topology validation,
    protection threshold persistence engine, and relay interlocks.
    """

    def __init__(self, config: SimulatorConfig):
        self.config = config
        self.current_state = DeviceState.INITIALIZING
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.trip_status = TripStatus.NORMAL
        self.topology_status = "VALID"
        self.start_time = time.time()
        self.last_state_change_time = time.time()
        self.last_safe_metrics_time = time.time()

        # Communication & Sensor Health Tracking (Requirement #2)
        self.mqtt_connected = True
        self.modbus_connected = True
        self.backend_connected = True
        self.sensor_healthy = True

        self.last_mqtt_activity_time = time.time()
        self.last_modbus_activity_time = time.time()
        self.last_backend_activity_time = time.time()
        self.last_sensor_activity_time = time.time()

        self._last_mqtt_log_time = 0.0
        self._last_modbus_log_time = 0.0
        self._last_backend_log_time = 0.0
        self._last_sensor_log_time = 0.0

        # Simulated Electrical & Environmental Metrics
        self.metrics = SimulatedMetrics()

        # Persistence Timers for Trip Conditions
        self._ov_breach_start: Optional[float] = None
        self._uv_breach_start: Optional[float] = None
        self._oc_breach_start: Optional[float] = None
        self._rc_breach_start: Optional[float] = None
        self._ot_breach_start: Optional[float] = None
        self._sensor_fault_breach_start: Optional[float] = None

        # Alarm Sequence Counter
        self._alarm_counter = 0

        # Modbus Register Map & State (Requirement #5)
        self.active_topology: ModbusTopology = ModbusTopology.SERIES
        self.relay_cycles: Dict[int, int] = {k: 0 for k in range(1, 16)}
        self.cmd_requested_topology: int = 0
        self.cmd_request_id: int = 0
        self.cmd_status: ModbusCmdStatus = ModbusCmdStatus.IDLE
        self.cmd_reject_reason: ModbusRejectReason = ModbusRejectReason.NONE
        self.opt_trigger: ModbusOptTrigger = ModbusOptTrigger.NONE
        self.opt_validation_result: ModbusOptValidation = ModbusOptValidation.SUCCESS
        self.opt_gpred: float = 0.0
        self.opt_gmeas: float = 0.0

    def generate_alarm_id(self) -> str:
        self._alarm_counter += 1
        date_str = time.strftime("%Y%m%d")
        return f"ALM-{date_str}-{self._alarm_counter:03d}"

    def is_sensor_valid(self) -> Tuple[bool, str]:
        """
        Validates simulated sensor metrics: numeric types, non-NaN, non-Inf, and physical bounds (Requirement #7).
        """
        for metric_name, val, min_v, max_v in [
            ("voltage_v", self.metrics.voltage_v, 0.0, 120.0),
            ("current_a", self.metrics.current_a, -50.0, 50.0),
            ("temperature_c", self.metrics.temperature_c, -40.0, 150.0),
            ("irradiance_wm2", self.metrics.irradiance_wm2, 0.0, 2000.0),
        ]:
            if val is None or not isinstance(val, (int, float)) or isinstance(val, bool):
                return False, f"Sensor metric '{metric_name}' is non-numeric, boolean, or missing"
            if math.isnan(val) or math.isinf(val):
                return False, f"Sensor metric '{metric_name}' is non-finite (NaN or Inf)"
            if val < min_v or val > max_v:
                return False, f"Sensor metric '{metric_name}' value ({val}) is outside physical sensor bounds [{min_v}, {max_v}]"
        return True, "All sensor metrics are valid and within physical bounds"

    def is_sensor_fresh(self, now: Optional[float] = None) -> bool:
        """Evaluates whether sensor measurements are fresh, healthy, and physically valid (Requirement #7)."""
        if now is None:
            now = time.time()
        if not self.sensor_healthy or self.metrics.sensor_fault:
            return False
        is_valid, _ = self.is_sensor_valid()
        if not is_valid:
            return False
        if (now - self.last_sensor_activity_time) > self.config.sensor_stale_timeout:
            return False
        return True

    def is_mqtt_alive(self, now: Optional[float] = None) -> bool:
        """Evaluates whether supervisory MQTT connection is active."""
        if now is None:
            now = time.time()
        if not self.mqtt_connected:
            return False
        if (now - self.last_mqtt_activity_time) > self.config.mqtt_timeout:
            return False
        return True

    def is_modbus_alive(self, now: Optional[float] = None) -> bool:
        """Evaluates whether Modbus communication link is active."""
        if now is None:
            now = time.time()
        if not self.modbus_connected:
            return False
        if (now - self.last_modbus_activity_time) > self.config.modbus_timeout:
            return False
        return True

    def is_backend_alive(self, now: Optional[float] = None) -> bool:
        """Evaluates whether backend/gateway communication link is active."""
        if now is None:
            now = time.time()
        if not self.backend_connected:
            return False
        if (now - self.last_backend_activity_time) > self.config.backend_timeout:
            return False
        return True

    def update_metrics(self) -> None:
        """Calculates derived metrics (P = V * I) and basic energy accumulation."""
        is_valid, _ = self.is_sensor_valid()
        if not is_valid:
            self.metrics.power_w = 0.0
            return

        if self.main_relay == RelayState.CLOSED:
            # If closed and current was 0, establish nominal load current if not overridden
            if self.metrics.current_a == 0.0 and not self.metrics.sensor_fault and self.sensor_healthy:
                self.metrics.current_a = 8.0
        else:
            # Open circuit: no load current
            if not self.metrics.sensor_fault:
                self.metrics.current_a = 0.0

        # P = V * I
        self.metrics.power_w = round(self.metrics.voltage_v * self.metrics.current_a, 2)

    def validate_topology(self) -> Tuple[bool, str]:
        """
        Automated Topology Validation Routine (docs/device_protocol.md Section 4 & Req #2):
        1. Sensor Freshness & Health Check (stale/fault sensor invalidates topology).
        2. Sensor Continuity & Polarity Check (non-negative open-circuit voltage, current ~0 when OPEN).
        3. Relay Interlock & Feedback Verification.
        4. ADC & Sensor Bus Health Check.
        """
        now = time.time()

        # 1. Sensor freshness and availability check
        if not self.is_sensor_fresh(now):
            self.topology_status = "INVALID"
            return False, "Sensor data is stale, unavailable, or faulty"

        # Modbus availability check if active configuration relies on it
        if not self.is_modbus_alive(now):
            self.topology_status = "INVALID"
            return False, "Modbus communication is unavailable; safety feedback untrusted"

        # 2. Polarity check: Voltage must be non-negative
        if self.metrics.voltage_v < 0:
            self.topology_status = "INVALID"
            return False, "Reverse polarity detected on DC input bus (voltage < 0V)"

        # Open circuit current check: When relay is open, current must be ~0 A
        if self.main_relay == RelayState.OPEN and abs(self.metrics.current_a) > 0.5:
            self.topology_status = "INVALID"
            return False, f"Unexpected current ({self.metrics.current_a}A) detected while main relay is OPEN"

        # 3. Relay feedback check (mismatch when relay contacts are closed/commanded)
        if self.metrics.relay_feedback_fault and self.main_relay == RelayState.CLOSED:
            self.topology_status = "INVALID"
            return False, "Relay auxiliary contact feedback mismatch (RELAY_FEEDBACK_FAULT)"

        # 4. Sensor health check
        if self.metrics.sensor_fault or not self.sensor_healthy:
            self.topology_status = "INVALID"
            return False, "Sensor bus / ADC health check failed (out of range or communication loss)"

        self.topology_status = "VALID"
        return True, "Topology validation passed"

    def transition_to(self, new_state: DeviceState, reason: str = "") -> bool:
        """Deterministic state transition logger and handler."""
        old_state = self.current_state
        self.current_state = new_state
        self.last_state_change_time = time.time()
        logger.info(f"[STATE] Transition: {old_state.value} -> {new_state.value} ({reason})")
        return True

    def initialize_system(self) -> None:
        """Startup sequence: INITIALIZING -> SAFE_STANDBY."""
        logger.info("[INIT] System powering on, running self-test & topology check...")
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.trip_status = TripStatus.NORMAL

        valid, reason = self.validate_topology()
        if not valid:
            logger.warning(f"[INIT] Initial topology validation failed: {reason}")
            self.transition_to(DeviceState.SAFE_SHUTDOWN, f"Startup topology failure: {reason}")
            return

        self.transition_to(DeviceState.SAFE_STANDBY, "Self-test & topology validation passed. Relays in safe OPEN position.")

    def evaluate_protection_engine(self) -> Optional[Dict[str, Any]]:
        """
        Evaluates current measurements against the Relay Trip Table (docs/device_protocol.md Section 3)
        and communication/sensor health fail-safe policies (Requirement #2).
        Returns an alarm payload dict if a trip occurs, otherwise None.
        """
        now = time.time()
        self.update_metrics()

        # If already tripped or in shutdown, do not re-trip
        if self.current_state in (DeviceState.FAULT_TRIPPED, DeviceState.SAFE_SHUTDOWN, DeviceState.INITIALIZING):
            return None

        alarm_event = None

        # =====================================================================
        # Requirement #2 & #7: Communication & Sensor Fail-Safe Protection
        # =====================================================================
        # A. Sensor Stale / Unavailable / Fault / Invalid Fail-Safe
        is_valid_sensor, valid_sensor_msg = self.is_sensor_valid()
        if not self.is_sensor_fresh(now) or not is_valid_sensor:
            if (now - self._last_sensor_log_time) > 2.0:
                logger.warning(f"[FAILSAFE] Sensor data stale/fault/invalid ({valid_sensor_msg}). Safety action: Forcing relays OPEN.")
                self._last_sensor_log_time = now
            if self.current_state in (DeviceState.RUNNING, DeviceState.WARNING, DeviceState.RECONFIGURING):
                if self.main_relay == RelayState.CLOSED:
                    self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
                if self.aux_relay == RelayState.CLOSED:
                    self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
                self.main_relay = RelayState.OPEN
                self.aux_relay = RelayState.OPEN

                # If sensor is directly faulty or non-finite/invalid, enter SAFE_SHUTDOWN
                if self.metrics.sensor_fault or not self.sensor_healthy or not is_valid_sensor:
                    self.trip_status = TripStatus.TRIPPED
                    self.transition_to(DeviceState.SAFE_SHUTDOWN, f"FAILSAFE: Critical sensor failure ({valid_sensor_msg})")
                    return {
                        "deviceId": self.config.device_id,
                        "alarmId": self.generate_alarm_id(),
                        "timestamp": int(now),
                        "severity": AlarmSeverity.CRITICAL.value,
                        "alarm_type": "SENSOR_FAULT_TRIP",
                        "description": f"Critical sensor measurement fault: {valid_sensor_msg}",
                        "source": "FAILSAFE_PROTECTION",
                        "trigger_value": 0.0,
                        "threshold_value": 0.0,
                        "action_taken": "RELAY_FORCE_OPENED",
                        "resulting_state": DeviceState.SAFE_SHUTDOWN.value,
                    }
                else:
                    # Staleness timeout
                    self.trip_status = TripStatus.TRIPPED
                    self.transition_to(DeviceState.FAULT_TRIPPED, "FAILSAFE: Sensor data stale or communication failed")
                    return {
                        "deviceId": self.config.device_id,
                        "alarmId": self.generate_alarm_id(),
                        "timestamp": int(now),
                        "severity": AlarmSeverity.CRITICAL.value,
                        "alarm_type": "SENSOR_STALE_OR_FAULT",
                        "description": "Critical sensor data is stale or communication failed",
                        "source": "FAILSAFE_PROTECTION",
                        "trigger_value": 0.0,
                        "threshold_value": 0.0,
                        "action_taken": "RELAY_FORCE_OPENED",
                        "resulting_state": DeviceState.FAULT_TRIPPED.value,
                    }

        # B. Modbus Communication Loss Fail-Safe
        if not self.is_modbus_alive(now):
            if (now - self._last_modbus_log_time) > 2.0:
                logger.warning("[FAILSAFE] Modbus communication lost. Safety action: Forcing relays OPEN, entering FAULT_TRIPPED.")
                self._last_modbus_log_time = now
            if self.current_state in (DeviceState.RUNNING, DeviceState.WARNING, DeviceState.RECONFIGURING):
                self.main_relay = RelayState.OPEN
                self.aux_relay = RelayState.OPEN
                self.trip_status = TripStatus.TRIPPED
                self.transition_to(DeviceState.FAULT_TRIPPED, "FAILSAFE: Modbus communication lost")
                return {
                    "deviceId": self.config.device_id,
                    "alarmId": self.generate_alarm_id(),
                    "timestamp": int(now),
                    "severity": AlarmSeverity.CRITICAL.value,
                    "alarm_type": "MODBUS_COMM_LOSS_TRIP",
                    "description": "Modbus communication loss - safety feedback untrusted",
                    "source": "FAILSAFE_PROTECTION",
                    "trigger_value": 0.0,
                    "threshold_value": 0.0,
                    "action_taken": "RELAY_FORCE_OPENED",
                    "resulting_state": DeviceState.FAULT_TRIPPED.value,
                }

        # C. MQTT Supervisory Communication Loss Fail-Safe
        if not self.is_mqtt_alive(now):
            if (now - self._last_mqtt_log_time) > 2.0:
                logger.warning("[FAILSAFE] MQTT communication lost. Safety action: Forcing relays OPEN, entering SAFE_SHUTDOWN.")
                self._last_mqtt_log_time = now
            if self.current_state in (DeviceState.RUNNING, DeviceState.WARNING, DeviceState.RECONFIGURING):
                self.main_relay = RelayState.OPEN
                self.aux_relay = RelayState.OPEN
                self.transition_to(DeviceState.SAFE_SHUTDOWN, "FAILSAFE: MQTT supervisory communication lost")
                return {
                    "deviceId": self.config.device_id,
                    "alarmId": self.generate_alarm_id(),
                    "timestamp": int(now),
                    "severity": AlarmSeverity.CRITICAL.value,
                    "alarm_type": "MQTT_COMM_LOSS_SHUTDOWN",
                    "description": "MQTT supervisory link lost while device in operation",
                    "source": "FAILSAFE_PROTECTION",
                    "trigger_value": 0.0,
                    "threshold_value": 0.0,
                    "action_taken": "RELAY_FORCE_OPENED",
                    "resulting_state": DeviceState.SAFE_SHUTDOWN.value,
                }

        # D. Backend / Pi Gateway Disconnect Fail-Safe (Supervisory link alert)
        if not self.is_backend_alive(now):
            if (now - self._last_backend_log_time) > 2.0:
                logger.warning("[FAILSAFE] Backend connection lost. Supervisory commands disabled, local safety active.")
                self._last_backend_log_time = now

        # 1. Over-Voltage Evaluation (Warning > 52V, Trip > 58V, Persistence 50ms)
        if self.metrics.voltage_v > OV_TRIP_V:
            if self._ov_breach_start is None:
                self._ov_breach_start = now
            elif (now - self._ov_breach_start) >= OV_PERSISTENCE_SEC:
                alarm_event = self._execute_trip(
                    alarm_type="OVER_VOLTAGE_TRIP",
                    description=f"DC voltage exceeded trip threshold of {OV_TRIP_V}V (measured: {self.metrics.voltage_v}V)",
                    trigger_value=self.metrics.voltage_v,
                    threshold_value=OV_TRIP_V,
                )
        else:
            self._ov_breach_start = None

        # 2. Under-Voltage Evaluation (Warning < 36V, Trip < 30V, Persistence 500ms)
        if not alarm_event and self.main_relay == RelayState.CLOSED:
            if self.metrics.voltage_v < UV_TRIP_V:
                if self._uv_breach_start is None:
                    self._uv_breach_start = now
                elif (now - self._uv_breach_start) >= UV_PERSISTENCE_SEC:
                    alarm_event = self._execute_trip(
                        alarm_type="UNDER_VOLTAGE_TRIP",
                        description=f"DC voltage dropped below trip threshold of {UV_TRIP_V}V (measured: {self.metrics.voltage_v}V)",
                        trigger_value=self.metrics.voltage_v,
                        threshold_value=UV_TRIP_V,
                    )
            else:
                self._uv_breach_start = None

        # 3. Over-Current Evaluation (Warning > 12A, Trip > 15A, Persistence 20ms)
        if not alarm_event and self.metrics.current_a > OC_TRIP_A:
            if self._oc_breach_start is None:
                self._oc_breach_start = now
            elif (now - self._oc_breach_start) >= OC_PERSISTENCE_SEC:
                alarm_event = self._execute_trip(
                    alarm_type="OVER_CURRENT_TRIP",
                    description=f"DC current exceeded trip threshold of {OC_TRIP_A}A (measured: {self.metrics.current_a}A)",
                    trigger_value=self.metrics.current_a,
                    threshold_value=OC_TRIP_A,
                )
        else:
            self._oc_breach_start = None

        # 4. Reverse-Current Evaluation (Warning < -0.2A, Trip < -0.5A, Persistence 10ms)
        if not alarm_event and self.metrics.current_a < RC_TRIP_A:
            if self._rc_breach_start is None:
                self._rc_breach_start = now
            elif (now - self._rc_breach_start) >= RC_PERSISTENCE_SEC:
                alarm_event = self._execute_trip(
                    alarm_type="REVERSE_CURRENT_TRIP",
                    description=f"Reverse DC current exceeded trip threshold of {RC_TRIP_A}A (measured: {self.metrics.current_a}A)",
                    trigger_value=self.metrics.current_a,
                    threshold_value=RC_TRIP_A,
                )
        else:
            self._rc_breach_start = None

        # 5. Over-Temperature Evaluation (Warning > 65°C, Trip > 80°C, Persistence 1000ms)
        if not alarm_event and self.metrics.temperature_c > OT_TRIP_C:
            if self._ot_breach_start is None:
                self._ot_breach_start = now
            elif (now - self._ot_breach_start) >= OT_PERSISTENCE_SEC:
                alarm_event = self._execute_trip(
                    alarm_type="OVER_TEMPERATURE_TRIP",
                    description=f"Internal temperature exceeded trip threshold of {OT_TRIP_C}°C (measured: {self.metrics.temperature_c}°C)",
                    trigger_value=self.metrics.temperature_c,
                    threshold_value=OT_TRIP_C,
                )
        else:
            self._ot_breach_start = None

        # 6. Sensor Fault Evaluation (Persistence 100ms -> SAFE_SHUTDOWN)
        if not alarm_event and (self.metrics.sensor_fault or not self.sensor_healthy):
            if self._sensor_fault_breach_start is None:
                self._sensor_fault_breach_start = now
            elif (now - self._sensor_fault_breach_start) >= SENSOR_FAULT_PERSISTENCE_SEC:
                alarm_event = self._execute_sensor_fault_trip()
        else:
            self._sensor_fault_breach_start = None

        # Warning State Transitions (if not tripped)
        if not alarm_event and self.current_state in (DeviceState.RUNNING, DeviceState.WARNING):
            is_warning = (
                self.metrics.voltage_v > OV_WARN_V
                or (self.main_relay == RelayState.CLOSED and self.metrics.voltage_v < UV_WARN_V)
                or self.metrics.current_a > OC_WARN_A
                or self.metrics.current_a < RC_WARN_A
                or self.metrics.temperature_c > OT_WARN_C
            )

            if is_warning and self.current_state == DeviceState.RUNNING:
                self.transition_to(DeviceState.WARNING, "Measurement reached warning threshold")
            elif not is_warning and self.current_state == DeviceState.WARNING:
                self.transition_to(DeviceState.RUNNING, "All metrics returned to safe normal range")

        # Track safe window for RESET_FAULT eligibility
        if (
            UV_WARN_V <= self.metrics.voltage_v <= OV_WARN_V
            and RC_WARN_A <= self.metrics.current_a <= OC_WARN_A
            and self.metrics.temperature_c <= OT_WARN_C
            and not self.metrics.sensor_fault
            and self.sensor_healthy
            and self.is_sensor_fresh(now)
        ):
            if self._ov_breach_start is None and self._uv_breach_start is None:
                # Keep safe timestamp alive
                pass
        else:
            self.last_safe_metrics_time = now

        return alarm_event

    def _execute_trip(self, alarm_type: str, description: str, trigger_value: float, threshold_value: float) -> Dict[str, Any]:
        """Trips the hardware: forces relays OPEN and transitions to FAULT_TRIPPED."""
        if self.main_relay == RelayState.CLOSED:
            self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
        if self.aux_relay == RelayState.CLOSED:
            self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.trip_status = TripStatus.TRIPPED
        self.transition_to(DeviceState.FAULT_TRIPPED, f"PROTECTION TRIP: {alarm_type}")

        alarm_payload = {
            "deviceId": self.config.device_id,
            "alarmId": self.generate_alarm_id(),
            "timestamp": int(time.time()),
            "severity": AlarmSeverity.CRITICAL.value,
            "alarm_type": alarm_type,
            "description": description,
            "source": "TRIP_TABLE_PROTECTION",
            "trigger_value": trigger_value,
            "threshold_value": threshold_value,
            "action_taken": "RELAY_FORCE_OPENED",
            "resulting_state": DeviceState.FAULT_TRIPPED.value,
        }
        return alarm_payload

    def _execute_sensor_fault_trip(self) -> Dict[str, Any]:
        """Critical sensor failure: forces relays OPEN and transitions to SAFE_SHUTDOWN."""
        if self.main_relay == RelayState.CLOSED:
            self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
        if self.aux_relay == RelayState.CLOSED:
            self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.transition_to(DeviceState.SAFE_SHUTDOWN, "CRITICAL: Sensor acquisition failure / out of range")

        alarm_payload = {
            "deviceId": self.config.device_id,
            "alarmId": self.generate_alarm_id(),
            "timestamp": int(time.time()),
            "severity": AlarmSeverity.CRITICAL.value,
            "alarm_type": "SENSOR_FAULT_TRIP",
            "description": "ADC / Sensor measurement out of range or communication loss",
            "source": "SENSOR_ACQUISITION_HEALTH",
            "trigger_value": 0.0,
            "threshold_value": 0.0,
            "action_taken": "RELAY_FORCE_OPENED",
            "resulting_state": DeviceState.SAFE_SHUTDOWN.value,
        }
        return alarm_payload

    def check_pre_close_interlocks(self) -> Tuple[bool, str]:
        """
        Evaluates pre-execution safety interlocks before contact actuation begins (Section 5.1 & Req #2 & #7).
        Returns (is_allowed, reason).
        """
        now = time.time()
        # Interlock 0: Sensor Validity & Freshness (Req #2 & Req #7)
        is_sensor_valid, sensor_valid_err = self.is_sensor_valid()
        if not is_sensor_valid:
            return False, f"Interlock Active: Invalid sensor data ({sensor_valid_err}); cannot close relay"
        if not self.is_sensor_fresh(now):
            return False, "Interlock Active: Sensor data is stale, invalid, or unavailable; cannot close relay"
        if self.metrics.sensor_fault or not self.sensor_healthy:
            return False, "Interlock Active: Sensor fault present; cannot close relay"
        if not self.is_modbus_alive(now):
            return False, "Interlock Active: Modbus communication is offline; cannot close relay"
        if not self.is_backend_alive(now):
            return False, "Interlock Active: Backend connection is offline; cannot execute supervisory close"
        if not self.is_mqtt_alive(now):
            return False, "Interlock Active: MQTT communication is lost; cannot close relay"

        # Interlock 1: Forbidden device states
        if self.current_state in (DeviceState.FAULT_TRIPPED, DeviceState.SAFE_SHUTDOWN, DeviceState.INITIALIZING):
            return False, f"Interlock Active: Cannot close relay while device is in {self.current_state.value} state"

        # Interlock 2: Topology validation check
        is_valid_topo, topo_reason = self.validate_topology()
        if not is_valid_topo:
            return False, f"Interlock Active: Topology validation failed ({topo_reason})"

        # Interlock 3: Parametric boundary checks (cannot close into an active warning or trip level)
        if self.metrics.voltage_v > OV_WARN_V:
            return False, f"Interlock Active: Voltage ({self.metrics.voltage_v}V) exceeds safe closing limit ({OV_WARN_V}V)"
        if self.metrics.voltage_v < UV_WARN_V:
            return False, f"Interlock Active: Voltage ({self.metrics.voltage_v}V) is below safe closing limit ({UV_WARN_V}V)"
        if self.metrics.temperature_c > OT_WARN_C:
            return False, f"Interlock Active: Temperature ({self.metrics.temperature_c}°C) exceeds safe closing limit ({OT_WARN_C}°C)"
        if self.metrics.current_a > OC_WARN_A:
            return False, f"Interlock Active: Current ({self.metrics.current_a}A) exceeds safe limit ({OC_WARN_A}A)"
        if self.metrics.current_a < RC_WARN_A:
            return False, f"Interlock Active: Reverse current ({self.metrics.current_a}A) detected"

        return True, "All pre-close safety interlocks passed."

    def handle_set_relay(self, relay_id: str, target_state_str: str) -> Tuple[str, str]:
        """
        Evaluates relay actuation against protection interlocks (docs/device_protocol.md Section 5.1 & Req #2)
        and executes the documented closing sequence:
        RECONFIGURING -> BREAK -> DEAD_TIME -> MAKE -> VERIFY -> RUNNING.
        """
        normalized_state = target_state_str.upper()
        if normalized_state in ("CLOSE", "CLOSED"):
            target_relay = RelayState.CLOSED
        elif normalized_state == "OPEN":
            target_relay = RelayState.OPEN
        else:
            return "REJECTED", f"Invalid target_state '{target_state_str}' (must be OPEN or CLOSE)"

        if target_relay == RelayState.CLOSED:
            # Pre-execution safety interlocks check
            can_close, reason = self.check_pre_close_interlocks()
            if not can_close:
                return "REJECTED", reason

            # =========================================================================
            # Sequential Reconfiguration Protocol:
            # RECONFIGURING -> BREAK -> DEAD_TIME -> MAKE -> VERIFY -> RUNNING
            # =========================================================================
            # Step 1: Transition to RECONFIGURING
            self.transition_to(DeviceState.RECONFIGURING, f"Starting reconfiguration sequence for {relay_id}")

            # Step 2: BREAK - Isolate circuits before switching
            logger.info("[RECONFIG] Phase 1/4 (BREAK): Ensuring relays are OPEN before contact make.")
            if self.main_relay == RelayState.CLOSED:
                self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
            if self.aux_relay == RelayState.CLOSED:
                self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
            self.main_relay = RelayState.OPEN
            self.aux_relay = RelayState.OPEN

            # Step 3: DEAD_TIME - Non-overlap guard delay (50ms)
            logger.info("[RECONFIG] Phase 2/4 (DEAD_TIME): Executing dead-time contact delay.")
            time.sleep(0.05)

            # Step 4: MAKE - Actuate target relay contacts
            logger.info(f"[RECONFIG] Phase 3/4 (MAKE): Closing contacts for {relay_id}.")
            self.main_relay = RelayState.CLOSED
            self.aux_relay = RelayState.CLOSED
            self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
            self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1

            # Step 5: VERIFY - Check relay feedback, sensor health, and topology validity
            logger.info("[RECONFIG] Phase 4/4 (VERIFY): Validating contact feedback, sensor health, and topology...")
            now = time.time()
            is_valid_sensor, valid_sensor_msg = self.is_sensor_valid()
            if not is_valid_sensor:
                verify_err = f"Invalid sensor measurement during verification: {valid_sensor_msg}"
            elif not self.is_sensor_fresh(now):
                verify_err = "Sensor data became stale or unavailable during contact verification"
            elif not self.is_modbus_alive(now):
                verify_err = "Modbus communication loss during contact verification"
            elif self.metrics.relay_feedback_fault:
                verify_err = "Relay auxiliary contact feedback mismatch"
            elif self.metrics.sensor_fault or not self.sensor_healthy:
                verify_err = "Sensor acquisition fault during contact verification"
            else:
                topo_ok, topo_msg = self.validate_topology()
                if not topo_ok:
                    verify_err = f"Post-make topology invalid: {topo_msg}"
                else:
                    verify_err = None

            if verify_err:
                # Verification failed: Force both relays OPEN and transition to FAULT_TRIPPED
                logger.error(f"[RECONFIG] VERIFY FAILED: {verify_err}. Forcing relays OPEN.")
                self.main_relay = RelayState.OPEN
                self.aux_relay = RelayState.OPEN
                self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
                self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
                self.trip_status = TripStatus.TRIPPED
                self.transition_to(DeviceState.FAULT_TRIPPED, f"Reconfiguration VERIFY failed: {verify_err}")
                return "FAULT", f"Reconfiguration failed during VERIFY phase: {verify_err}. Relays forced OPEN."

            # Step 6: RUNNING - Transition to normal operation
            self.transition_to(DeviceState.RUNNING, f"Reconfiguration verified: Relay {relay_id} successfully closed")
            self.update_metrics()
            return "VERIFIED", f"Relay {relay_id} successfully closed following RECONFIGURING sequence. System transitioned to RUNNING."

        else:
            # OPEN command: Always permitted
            if self.main_relay == RelayState.CLOSED:
                self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
            if self.aux_relay == RelayState.CLOSED:
                self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
            self.main_relay = RelayState.OPEN
            self.aux_relay = RelayState.OPEN
            if self.current_state in (DeviceState.RUNNING, DeviceState.WARNING, DeviceState.RECONFIGURING):
                self.transition_to(DeviceState.SAFE_STANDBY, f"Relay {relay_id} opened by command")
            self.update_metrics()
            return "VERIFIED", f"Relay {relay_id} successfully opened."

    def handle_emergency_stop(self) -> Tuple[str, str]:
        """E-Stop safety action: Forces relays OPEN and moves to SAFE_SHUTDOWN."""
        if self.main_relay == RelayState.CLOSED:
            self.relay_cycles[1] = self.relay_cycles.get(1, 0) + 1
        if self.aux_relay == RelayState.CLOSED:
            self.relay_cycles[2] = self.relay_cycles.get(2, 0) + 1
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.transition_to(DeviceState.SAFE_SHUTDOWN, "Emergency Stop triggered")
        return "VERIFIED", "Emergency Stop executed. Relays forced OPEN. System entered SAFE_SHUTDOWN."

    def handle_reset_fault(self) -> Tuple[str, str]:
        """
        Fault reset handling per documented policy (docs/device_protocol.md Section 5.2 & Req #7):
        - Only transitions FAULT_TRIPPED -> SAFE_STANDBY if operating metrics are safe for 3s.
        """
        now = time.time()
        if self.current_state == DeviceState.FAULT_TRIPPED:
            is_valid, valid_msg = self.is_sensor_valid()
            if not is_valid or not self.is_sensor_fresh(now):
                return "REJECTED", f"Cannot reset fault: Sensor data is invalid or stale ({valid_msg})."

            # Verify measurements are within safe window
            if (
                self.metrics.voltage_v > OV_WARN_V
                or self.metrics.voltage_v < UV_WARN_V
                or self.metrics.current_a > OC_WARN_A
                or self.metrics.current_a < RC_WARN_A
                or self.metrics.temperature_c > OT_WARN_C
                or self.metrics.sensor_fault
            ):
                return "REJECTED", "Cannot reset fault: Operating metrics are still outside safe thresholds."

            if (now - self.last_safe_metrics_time) < FAULT_RESET_STABILIZATION_SEC:
                remaining = round(FAULT_RESET_STABILIZATION_SEC - (now - self.last_safe_metrics_time), 1)
                return "REJECTED", f"Cannot reset fault: Awaiting metric stabilization window ({remaining}s remaining)."

            self.trip_status = TripStatus.NORMAL
            self.transition_to(DeviceState.SAFE_STANDBY, "Fault cleared by operator after metric verification")
            return "VERIFIED", "Fault reset acknowledged. System transitioned to SAFE_STANDBY."

        elif self.current_state == DeviceState.SAFE_SHUTDOWN:
            return "REJECTED", "Cannot reset fault from SAFE_SHUTDOWN (requires system restart/clearing E-Stop or reboot)."
        else:
            return "VERIFIED", f"No active fault present; device remains in {self.current_state.value}."

    def handle_reboot(self) -> Tuple[str, str]:
        """Simulates software reboot lifecycle: INITIALIZING -> SAFE_STANDBY."""
        logger.info("[SYSTEM] Reboot command initiated...")
        self.main_relay = RelayState.OPEN
        self.aux_relay = RelayState.OPEN
        self.current_state = DeviceState.INITIALIZING
        time.sleep(0.3)
        self.initialize_system()
        return "VERIFIED", "Device reboot completed successfully. System returned to SAFE_STANDBY."

    # =========================================================================
    # Modbus Register Map Implementation (Requirement #5)
    # =========================================================================
    def get_modbus_register(self, address: int) -> int:
        """
        Reads a 16-bit Modbus holding register matching the documented register map.
        - 40001-40004: Block 1 - Site
        - 40101-40108: Block 2 - Array
        - 40200-40399: Block 3 - PVnn Per-Panel (10 regs/panel)
        - 40400-40499: Block 4 - SW.Kn Switch/Relay (3 regs/switch)
        - 40501-40505: Block 5 - Opt
        - 40601-40604: Block 6 - Cmd
        """
        now = time.time()

        # Block 1: SITE (base 40001)
        if address == 40001:  # SITE.CommsHealth
            if (
                not self.is_sensor_fresh(now)
                or not self.sensor_healthy
                or self.metrics.sensor_fault
                or not self.is_mqtt_alive(now)
                or not self.is_modbus_alive(now)
                or not self.is_backend_alive(now)
            ):
                return ModbusCommsHealth.BAD.value
            return ModbusCommsHealth.GOOD.value

        elif address == 40002:  # SITE.Mode
            if self.current_state in (DeviceState.FAULT_TRIPPED, DeviceState.SAFE_SHUTDOWN, DeviceState.WARNING):
                return ModbusSiteMode.FAULT_SAFE.value
            elif self.current_state == DeviceState.RECONFIGURING:
                return ModbusSiteMode.MAINTENANCE.value
            else:
                return ModbusSiteMode.NORMAL.value

        elif address == 40003:  # SITE.TimeSync High 16-bit (Unix timestamp UTC)
            return encode_uint32(now, 1.0)[0]

        elif address == 40004:  # SITE.TimeSync Low 16-bit
            return encode_uint32(now, 1.0)[1]

        # Block 2: ARRAY (base 40101)
        elif address == 40101:  # ARRAY.Vdc (scale /10)
            return encode_uint16(self.metrics.voltage_v, 10.0)

        elif address == 40102:  # ARRAY.Idc (scale /100)
            return encode_uint16(self.metrics.current_a, 100.0)

        elif address == 40103:  # ARRAY.Pdc High 16-bit (scale /10)
            return encode_uint32(self.metrics.power_w, 10.0)[0]

        elif address == 40104:  # ARRAY.Pdc Low 16-bit (scale /10)
            return encode_uint32(self.metrics.power_w, 10.0)[1]

        elif address == 40105:  # ARRAY.Topology.Active
            return int(self.active_topology)

        elif address == 40106:  # ARRAY.EnergyToday High 16-bit (1 Wh)
            return encode_uint32(self.metrics.energy_wh, 1.0)[0]

        elif address == 40107:  # ARRAY.EnergyToday Low 16-bit (1 Wh)
            return encode_uint32(self.metrics.energy_wh, 1.0)[1]

        elif address == 40108:  # ARRAY.Quality
            if self.metrics.sensor_fault:
                return ModbusQuality.BAD.value
            elif not self.is_sensor_fresh(now):
                return ModbusQuality.STALE.value
            elif (
                self.metrics.voltage_v > OV_TRIP_V
                or self.metrics.voltage_v < UV_TRIP_V
                or self.metrics.current_a > OC_TRIP_A
                or self.metrics.current_a < RC_TRIP_A
                or self.metrics.temperature_c > OT_TRIP_C
            ):
                return ModbusQuality.OUT_OF_RANGE.value
            elif self.current_state == DeviceState.WARNING:
                return ModbusQuality.UNCERTAIN.value
            else:
                return ModbusQuality.GOOD.value

        # Block 3: PVnn Per-Panel (Start 40200, 10 regs/panel)
        elif 40200 <= address < 40400:
            panel_idx = ((address - 40200) // 10) + 1  # 1..N
            reg_offset = (address - 40200) % 10

            v_panel = self.metrics.voltage_v / 6.0
            i_panel = self.metrics.current_a
            p_panel = v_panel * i_panel
            t_panel = self.metrics.temperature_c
            h_panel = 100.0  # 100.0% -> 1000 in register

            if reg_offset == 0:    # +0 PVnn.Vdc (/100)
                return encode_uint16(v_panel, 100.0)
            elif reg_offset == 1:  # +1 PVnn.Idc (/1000)
                return encode_uint16(i_panel, 1000.0)
            elif reg_offset == 2:  # +2 PVnn.Pdc High (/100)
                return encode_uint32(p_panel, 100.0)[0]
            elif reg_offset == 3:  # +3 PVnn.Pdc Low (/100)
                return encode_uint32(p_panel, 100.0)[1]
            elif reg_offset == 4:  # +4 PVnn.Temp (/10, INT16)
                return encode_int16(t_panel, 10.0)
            elif reg_offset == 5:  # +5 PVnn.Health (/10)
                return encode_uint16(h_panel * 10.0, 1.0)
            elif reg_offset == 6:  # +6 PVnn.Quality
                if self.metrics.sensor_fault:
                    return ModbusQuality.BAD.value
                elif not self.is_sensor_fresh(now):
                    return ModbusQuality.STALE.value
                elif self.current_state == DeviceState.WARNING:
                    return ModbusQuality.UNCERTAIN.value
                else:
                    return ModbusQuality.GOOD.value
            elif reg_offset == 7:  # +7 PVnn.Status
                if self.metrics.sensor_fault:
                    return ModbusPanelStatus.FAULT.value
                elif self.current_state in (DeviceState.RUNNING, DeviceState.SAFE_STANDBY, DeviceState.WARNING, DeviceState.RECONFIGURING):
                    return ModbusPanelStatus.ACTIVE.value
                else:
                    return ModbusPanelStatus.ISOLATED.value
            else:  # +8..9 Reserved
                return 0

        # Block 4: SW.Kn Switch / Relay (Start 40400, 3 regs/switch)
        elif 40400 <= address < 40500:
            k = ((address - 40400) // 3) + 1  # 1..15
            reg_offset = (address - 40400) % 3

            if reg_offset == 0:  # +0 SW.Kn.State (0=Open, 1=Closed)
                if k == 1:
                    return 1 if self.main_relay == RelayState.CLOSED else 0
                elif k == 2:
                    return 1 if self.aux_relay == RelayState.CLOSED else 0
                else:
                    return 0
            elif reg_offset == 1:  # +1 SW.Kn.Cycles
                return self.relay_cycles.get(k, 0) & 0xFFFF
            elif reg_offset == 2:  # +2 SW.Kn.Fault
                if k in (1, 2) and self.metrics.relay_feedback_fault:
                    return ModbusSwitchFault.CONTACT_FAIL.value
                return ModbusSwitchFault.OK.value

        # Block 5: OPT (base 40501)
        elif address == 40501:  # OPT.Trigger
            return int(self.opt_trigger)
        elif address == 40502:  # OPT.Selected
            return int(self.active_topology)
        elif address == 40503:  # OPT.Gpred (/10, INT16)
            return encode_int16(self.opt_gpred, 10.0)
        elif address == 40504:  # OPT.Gmeas (/10, INT16)
            return encode_int16(self.opt_gmeas, 10.0)
        elif address == 40505:  # OPT.ValidationResult
            return int(self.opt_validation_result)

        # Block 6: CMD Command Interface (base 40601)
        elif address == 40601:  # CMD.RequestedTopology
            return self.cmd_requested_topology & 0xFFFF
        elif address == 40602:  # CMD.RequestID
            return self.cmd_request_id & 0xFFFF
        elif address == 40603:  # CMD.Status
            return int(self.cmd_status)
        elif address == 40604:  # CMD.RejectReason
            return int(self.cmd_reject_reason)

        return 0

    def read_modbus_registers(self, start_address: int, count: int) -> List[int]:
        """Reads a contiguous block of 16-bit Modbus holding registers."""
        return [self.get_modbus_register(start_address + i) for i in range(count)]

    def write_modbus_register(self, address: int, value: int) -> Tuple[bool, str]:
        """
        Handles Modbus register writes through local safety authority (Requirement #5).
        """
        now = time.time()
        self.last_modbus_activity_time = now

        if address == 40602:  # CMD.RequestID
            self.cmd_request_id = value & 0xFFFF
            return True, f"RequestID set to {self.cmd_request_id}"

        elif address == 40601:  # CMD.RequestedTopology
            return self.request_modbus_topology(value, self.cmd_request_id)

        else:
            return False, f"Register {address} is Read-Only or invalid for write"

    def request_modbus_topology(self, topology_id: int, request_id: int = 1) -> Tuple[bool, str]:
        """
        Processes a requested topology through local safety authority, topology validation,
        safety interlocks, and the RECONFIGURING sequence (Requirement #5).
        """
        self.cmd_requested_topology = topology_id
        self.cmd_request_id = request_id
        self.cmd_status = ModbusCmdStatus.RECEIVED
        self.cmd_reject_reason = ModbusRejectReason.NONE

        # 1. Validate topology ID is recognized
        if topology_id not in (0, 1, 2, 3):
            self.cmd_status = ModbusCmdStatus.REJECTED
            self.cmd_reject_reason = ModbusRejectReason.INVALID_STATE
            logger.warning(f"[MODBUS] Rejected: Unknown topology ID {topology_id}")
            return False, f"Rejected: Unknown topology ID {topology_id}"

        # 2. Check forbidden device states
        if self.current_state in (DeviceState.FAULT_TRIPPED, DeviceState.SAFE_SHUTDOWN, DeviceState.INITIALIZING):
            self.cmd_status = ModbusCmdStatus.REJECTED
            self.cmd_reject_reason = ModbusRejectReason.INVALID_STATE
            logger.warning(f"[MODBUS] Rejected: Cannot switch topology while in {self.current_state.value} state")
            return False, f"Rejected: Cannot switch topology while in {self.current_state.value} state"

        # 3. Check pre-execution safety interlocks & topology validation
        can_close, reason = self.check_pre_close_interlocks()
        if not can_close:
            self.cmd_status = ModbusCmdStatus.REJECTED
            self.cmd_reject_reason = ModbusRejectReason.INTERLOCK
            logger.warning(f"[MODBUS] Rejected by safety interlock: {reason}")
            return False, f"Rejected: {reason}"

        # 4. Begin Reconfiguration sequence (Requirement #1)
        self.cmd_status = ModbusCmdStatus.EXECUTING
        status, message = self.handle_set_relay("main_relay", "CLOSE")

        if status in ("FAULT", "FAILED"):
            self.cmd_status = ModbusCmdStatus.REJECTED
            self.cmd_reject_reason = ModbusRejectReason.INTERLOCK
            self.opt_validation_result = ModbusOptValidation.FAULT_SAFE
            return False, f"Topology change failed during VERIFY: {message}"

        # 5. Successfully verified and transitioned to RUNNING
        self.active_topology = ModbusTopology(topology_id)
        self.cmd_status = ModbusCmdStatus.ACCEPTED
        self.cmd_reject_reason = ModbusRejectReason.NONE
        self.opt_validation_result = ModbusOptValidation.SUCCESS
        return True, f"Topology {topology_id} successfully applied and verified."

    def get_state_payload(self, is_online: bool = True) -> Dict[str, Any]:
        """Generates the documented state JSON payload (docs/mqtt_contract.md Section 3.2)."""
        now = int(time.time())
        if not is_online:
            return {
                "deviceId": self.config.device_id,
                "connection": "OFFLINE",
                "state": "DISCONNECTED",
                "timestamp": now,
            }

        return {
            "deviceId": self.config.device_id,
            "timestamp": now,
            "state": self.current_state.value,
            "relay": {
                "main_relay": self.main_relay.value,
                "aux_relay": self.aux_relay.value,
                "trip_status": self.trip_status.value,
            },
            "topology_status": self.topology_status,
            "firmware_version": self.config.firmware_version,
            "ip_address": self.config.ip_address,
            "connection": "ONLINE",
        }

    def get_telemetry_payload(self) -> Dict[str, Any]:
        """Generates the documented telemetry JSON payload (docs/mqtt_contract.md Section 3.1)."""
        now = int(time.time())
        uptime = int(time.time() - self.start_time)
        return {
            "deviceId": self.config.device_id,
            "timestamp": now,
            "metrics": {
                "voltage_v": round(self.metrics.voltage_v, 2),
                "current_a": round(self.metrics.current_a, 3),
                "power_w": round(self.metrics.power_w, 2),
                "energy_wh": round(self.metrics.energy_wh, 1),
                "temperature_c": round(self.metrics.temperature_c, 1),
                "irradiance_wm2": round(self.metrics.irradiance_wm2, 1),
            },
            "diagnostics": {
                "rssi": self.metrics.rssi,
                "free_heap_bytes": self.metrics.free_heap_bytes,
                "uptime_seconds": uptime,
            },
        }


# =============================================================================
# Device Simulator MQTT Client (Phase 2)
# =============================================================================
class DeviceSimulator:
    def __init__(self, config: SimulatorConfig):
        self.config = config
        self.fsm = DeviceStateMachine(config)
        self.client: Optional[mqtt.Client] = None
        self.is_connected = False
        self.running = False
        self.last_heartbeat_time = 0.0
        self.last_telemetry_time = 0.0

        # Bounded Command History for Deduplication (Requirement #3)
        self.processed_command_ids: OrderedDict[str, float] = OrderedDict()
        self._last_ack: Optional[Dict[str, Any]] = None
        self.published_acks: List[Dict[str, Any]] = []

    def read_modbus_register(self, address: int) -> int:
        """Reads a 16-bit Modbus holding register (Requirement #5)."""
        return self.fsm.get_modbus_register(address)

    def read_modbus_registers(self, start_address: int, count: int) -> List[int]:
        """Reads a contiguous block of 16-bit Modbus holding registers (Requirement #5)."""
        return self.fsm.read_modbus_registers(start_address, count)

    def write_modbus_register(self, address: int, value: int) -> Tuple[bool, str]:
        """Writes a Modbus register through the local safety authority (Requirement #5)."""
        return self.fsm.write_modbus_register(address, value)

    def record_processed_command(self, command_id: str) -> None:
        """Stores commandId in a bounded LRU cache to prevent replay attacks."""
        if command_id in self.processed_command_ids:
            self.processed_command_ids.move_to_end(command_id)
        self.processed_command_ids[command_id] = time.time()

        # Evict oldest entries if history capacity exceeded
        while len(self.processed_command_ids) > self.config.max_command_history:
            self.processed_command_ids.popitem(last=False)

    def validate_command_freshness(self, data: Dict[str, Any], start_time_ms: int) -> Tuple[bool, str, str, str]:
        """
        Validates command freshness, clock skew, TTL expiration, and duplicate/replay protection (Requirement #3).
        Returns (is_valid, status, message, command_id).
        """
        now_ms = int(time.time() * 1000)

        # 1. Validate commandId exists and is non-empty
        if "commandId" not in data or data["commandId"] is None:
            return False, "REJECTED", "Missing commandId", "UNKNOWN"
        command_id = str(data["commandId"]).strip()
        if not command_id:
            return False, "REJECTED", "Missing or empty commandId", "UNKNOWN"

        # 2. Validate timestamp exists and is numeric
        if "timestamp" not in data or data["timestamp"] is None:
            return False, "REJECTED", "Missing timestamp", command_id
        ts_val = data["timestamp"]
        if not isinstance(ts_val, (int, float)) or isinstance(ts_val, bool):
            return False, "REJECTED", "Invalid timestamp format (must be numeric milliseconds)", command_id
        cmd_ts_ms = int(ts_val)

        # 3. Validate TTL exists and is numeric
        if "ttl" not in data or data["ttl"] is None:
            return False, "REJECTED", "Missing TTL", command_id
        ttl_val = data["ttl"]
        if not isinstance(ttl_val, (int, float)) or isinstance(ttl_val, bool) or ttl_val <= 0:
            return False, "REJECTED", "Invalid TTL format (must be positive numeric milliseconds)", command_id
        cmd_ttl_ms = int(ttl_val)

        # 4. Validate TTL upper bound limit
        if cmd_ttl_ms > self.config.max_ttl_ms:
            return False, "REJECTED", f"Command TTL ({cmd_ttl_ms}ms) exceeds maximum allowable TTL ({self.config.max_ttl_ms}ms)", command_id

        # 5. Validate timestamp not too far in future (clock skew)
        if cmd_ts_ms > (now_ms + self.config.max_clock_skew_ms):
            skew_ms = cmd_ts_ms - now_ms
            return False, "REJECTED", f"Timestamp outside allowed window (clock skew: +{skew_ms}ms in future)", command_id

        # 6. Validate timestamp not too old in the past (outside allowed window)
        if (now_ms - cmd_ts_ms) > (cmd_ttl_ms + self.config.max_clock_skew_ms):
            age_ms = now_ms - cmd_ts_ms
            return False, "REJECTED", f"Timestamp outside allowed window (command age: {age_ms}ms is too old)", command_id

        # 7. Validate TTL expiration
        if (now_ms - cmd_ts_ms) > cmd_ttl_ms:
            age_ms = now_ms - cmd_ts_ms
            return False, "REJECTED", f"Command expired (age {age_ms}ms exceeds TTL {cmd_ttl_ms}ms)", command_id

        # 8. Validate duplicate / replayed commandId
        if command_id in self.processed_command_ids:
            return False, "REJECTED", f"Duplicate or replayed commandId: '{command_id}' has already been processed", command_id

        return True, "SUCCESS", "Command freshness validated", command_id

    def process_command(self, payload: Any) -> List[Dict[str, Any]]:
        """Direct execution interface for commands, returning all published ACKs for this command."""
        start_time_ms = int(time.time() * 1000)
        if isinstance(payload, dict):
            payload_str = json.dumps(payload)
        else:
            payload_str = str(payload)

        start_ack_count = len(self.published_acks)
        self._last_ack = None
        self._process_command(payload_str, start_time_ms)
        return self.published_acks[start_ack_count:]

    def _setup_client(self) -> None:
        """Initializes the Paho MQTT client with LWT, authentication, TLS, and callbacks."""
        client_id = f"{self.config.device_id}_SIM_{int(time.time())}"

        try:
            self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)
        except AttributeError:
            self.client = mqtt.Client(client_id=client_id)

        # 1. Authentication (Username / Password)
        if self.config.username:
            self.client.username_pw_set(self.config.username, self.config.password)
            logger.info(f"[MQTT] Configured authentication for user: '{self.config.username}' (password redacted)")

        # 2. TLS / Mutual TLS Configuration (Requirement #6)
        if self.config.mqtt_tls_enabled:
            # Validate mTLS certificate/key pairing
            if (self.config.mqtt_client_cert and not self.config.mqtt_client_key) or (self.config.mqtt_client_key and not self.config.mqtt_client_cert):
                err_msg = "Invalid mTLS configuration: Both client_cert and client_key must be provided together."
                logger.error(f"[MQTT] {err_msg}")
                raise ValueError(err_msg)

            # Validate CA cert file existence if specified
            if self.config.mqtt_ca_cert and not os.path.exists(self.config.mqtt_ca_cert):
                err_msg = f"CA certificate file not found: {self.config.mqtt_ca_cert}"
                logger.error(f"[MQTT] {err_msg}")
                raise FileNotFoundError(err_msg)

            # Validate client cert file existence if specified
            if self.config.mqtt_client_cert and not os.path.exists(self.config.mqtt_client_cert):
                err_msg = f"Client certificate file not found: {self.config.mqtt_client_cert}"
                logger.error(f"[MQTT] {err_msg}")
                raise FileNotFoundError(err_msg)

            # Validate client key file existence if specified
            if self.config.mqtt_client_key and not os.path.exists(self.config.mqtt_client_key):
                err_msg = f"Client private key file not found: {self.config.mqtt_client_key}"
                logger.error(f"[MQTT] {err_msg}")
                raise FileNotFoundError(err_msg)

            cert_reqs = ssl.CERT_NONE if self.config.mqtt_tls_insecure else ssl.CERT_REQUIRED
            self.client.tls_set(
                ca_certs=self.config.mqtt_ca_cert,
                certfile=self.config.mqtt_client_cert,
                keyfile=self.config.mqtt_client_key,
                cert_reqs=cert_reqs,
                tls_version=ssl.PROTOCOL_TLS_CLIENT,
            )

            if self.config.mqtt_tls_insecure:
                self.client.tls_insecure_set(True)
                logger.warning("[MQTT] Insecure TLS mode active: Certificate validation and hostname verification disabled!")
            else:
                logger.info("[MQTT] TLS enabled with strict certificate verification.")

        # Last Will and Testament (LWT) per docs/mqtt_contract.md Section 3.2
        lwt_payload = json.dumps(self.fsm.get_state_payload(is_online=False))
        self.client.will_set(
            topic=self.config.topic_state,
            payload=lwt_payload,
            qos=1,
            retain=True,
        )

        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message

    def _on_connect(self, client: Any, userdata: Any, flags: Any, rc: Any, *args: Any) -> None:
        rc_code = rc if isinstance(rc, int) else getattr(rc, "value", rc)
        if rc_code == 0:
            self.is_connected = True
            logger.info(f"[MQTT] Connected to Broker ({self.config.broker_host}:{self.config.broker_port}) [TLS={self.config.mqtt_tls_enabled}]")

            # Subscribe to command topic with QoS 1
            self.client.subscribe(self.config.topic_command, qos=1)
            logger.info(f"[MQTT] Subscribed to Command Topic: {self.config.topic_command}")

            # Publish initial device state (Retained, QoS 1)
            self.publish_state()
        else:
            self.is_connected = False
            err_reasons = {
                1: "Incorrect protocol version",
                2: "Invalid client identifier",
                3: "Server unavailable",
                4: "Bad username or password (Authentication Failed)",
                5: "Not authorized to connect",
            }
            reason_msg = err_reasons.get(rc_code, f"Error code {rc_code}")
            logger.error(f"[MQTT] Connection failed with return code {rc_code}: {reason_msg}")

    def _on_disconnect(self, client: Any, userdata: Any, *args: Any) -> None:
        self.is_connected = False
        logger.warning("[MQTT] Disconnected from MQTT broker.")

    def _on_message(self, client: Any, userdata: Any, msg: Any) -> None:
        start_time_ms = int(time.time() * 1000)
        topic = msg.topic
        payload_str = msg.payload.decode("utf-8", errors="ignore")

        logger.info(f"[MQTT] Inbound message on '{topic}': {payload_str}")

        if topic == self.config.topic_command:
            self._process_command(payload_str, start_time_ms)

    def _process_command(self, payload_str: str, start_time_ms: int) -> None:
        """Parses, validates freshness/replay, and routes commands with lifecycle ACKs (Requirement #4)."""
        now = time.time()
        self.fsm.last_mqtt_activity_time = now

        try:
            data = json.loads(payload_str)
        except json.JSONDecodeError as err:
            logger.error(f"[COMMAND] Malformed JSON: {err}")
            self.send_ack("UNKNOWN", "UNKNOWN", "REJECTED", f"Malformed JSON: {err}", int(time.time() * 1000) - start_time_ms)
            return

        if not isinstance(data, dict):
            logger.error("[COMMAND] Payload must be a JSON object")
            self.send_ack("UNKNOWN", "UNKNOWN", "REJECTED", "Payload must be a JSON object", int(time.time() * 1000) - start_time_ms)
            return

        action = data.get("type") or data.get("action") or "UNKNOWN"
        action_str = str(action).upper()

        # =====================================================================
        # Requirement #3 & #4: Command Freshness, TTL, Clock Skew & Replay Validation
        # =====================================================================
        is_fresh, fresh_status, fresh_msg, command_id = self.validate_command_freshness(data, start_time_ms)
        if not is_fresh:
            logger.warning(f"[COMMAND_REJECTED] commandId={command_id}, action={action_str}: {fresh_msg}")
            self.send_ack(command_id, action_str, "REJECTED", fresh_msg, int(time.time() * 1000) - start_time_ms)
            return

        # Record valid commandId in deduplication cache
        self.record_processed_command(command_id)

        # Validate action/type field
        if not action or action == "UNKNOWN":
            logger.error(f"[COMMAND] Missing action/type in command {command_id}")
            self.send_ack(command_id, "UNKNOWN", "REJECTED", "Missing command action/type field", int(time.time() * 1000) - start_time_ms)
            return

        action_upper = action_str
        params = data.get("params", {})
        if not isinstance(params, dict):
            params = {}

        # Fail-Safe check: Reject supervisory commands if Backend / Gateway is disconnected
        if not self.fsm.is_backend_alive() and action_upper not in ("EMERGENCY_STOP", "INJECT_FAULT", "SET_METRICS"):
            logger.warning(f"[FAILSAFE] Rejecting supervisory command '{action_upper}' due to backend disconnection.")
            self.send_ack(command_id, action_upper, "REJECTED", "Supervisory command rejected: Backend/Gateway connection is offline", int(time.time() * 1000) - start_time_ms)
            return

        # =====================================================================
        # Command Execution Lifecycle (ACCEPTED -> EXECUTING -> VERIFIED / FAULT)
        # =====================================================================

        # 1. SET_RELAY
        if action_upper == "SET_RELAY":
            relay_id = params.get("relay_id") or params.get("relayId") or data.get("relay_id") or "main_relay"
            target_state = params.get("target_state") or params.get("state") or data.get("target_state") or ""
            normalized_target = str(target_state).upper()

            if normalized_target not in ("OPEN", "CLOSE", "CLOSED"):
                self.send_ack(command_id, action_upper, "REJECTED", "SET_RELAY requires valid target_state (OPEN or CLOSE)", int(time.time() * 1000) - start_time_ms)
                return

            if normalized_target in ("CLOSE", "CLOSED"):
                # Pre-execution safety interlocks check (Section 5.1 & Req #2)
                can_close, reason = self.fsm.check_pre_close_interlocks()
                if not can_close:
                    logger.warning(f"[COMMAND_REJECTED] {reason}")
                    self.send_ack(command_id, action_upper, "REJECTED", reason, int(time.time() * 1000) - start_time_ms)
                    return

                # Pre-execution safety checks passed -> publish ACCEPTED and EXECUTING
                self.send_ack(command_id, action_upper, "ACCEPTED", f"SET_RELAY CLOSE command accepted for {relay_id}", int(time.time() * 1000) - start_time_ms)
                self.send_ack(command_id, action_upper, "EXECUTING", f"Executing reconfiguration sequence (BREAK -> DEAD_TIME -> MAKE -> VERIFY) for {relay_id}...", int(time.time() * 1000) - start_time_ms)

                status, message = self.fsm.handle_set_relay(relay_id, target_state)
                if status in ("FAILED", "FAULT"):
                    self.send_ack(command_id, action_upper, "FAULT", message, int(time.time() * 1000) - start_time_ms)
                else:
                    self.send_ack(command_id, action_upper, "VERIFIED", message, int(time.time() * 1000) - start_time_ms)
                self.publish_state()
            else:
                # OPEN
                self.send_ack(command_id, action_upper, "ACCEPTED", f"SET_RELAY OPEN command accepted for {relay_id}", int(time.time() * 1000) - start_time_ms)
                self.send_ack(command_id, action_upper, "EXECUTING", f"Opening relay {relay_id}...", int(time.time() * 1000) - start_time_ms)
                status, message = self.fsm.handle_set_relay(relay_id, target_state)
                self.send_ack(command_id, action_upper, "VERIFIED", message, int(time.time() * 1000) - start_time_ms)
                self.publish_state()

        # 2. EMERGENCY_STOP
        elif action_upper == "EMERGENCY_STOP":
            self.send_ack(command_id, action_upper, "ACCEPTED", "Emergency Stop command accepted", int(time.time() * 1000) - start_time_ms)
            self.send_ack(command_id, action_upper, "EXECUTING", "Executing Emergency Stop sequence...", int(time.time() * 1000) - start_time_ms)
            status, message = self.fsm.handle_emergency_stop()
            self.send_ack(command_id, action_upper, "VERIFIED", message, int(time.time() * 1000) - start_time_ms)
            self.publish_state()

        # 3. RESET_FAULT
        elif action_upper == "RESET_FAULT":
            if self.fsm.current_state == DeviceState.SAFE_SHUTDOWN:
                self.send_ack(command_id, action_upper, "REJECTED", "Cannot reset fault from SAFE_SHUTDOWN (requires system restart/clearing E-Stop).", int(time.time() * 1000) - start_time_ms)
                return

            if self.fsm.current_state == DeviceState.FAULT_TRIPPED:
                now = time.time()
                if (
                    self.fsm.metrics.voltage_v > OV_WARN_V
                    or self.fsm.metrics.voltage_v < UV_WARN_V
                    or self.fsm.metrics.current_a > OC_WARN_A
                    or self.fsm.metrics.current_a < RC_WARN_A
                    or self.fsm.metrics.temperature_c > OT_WARN_C
                    or self.fsm.metrics.sensor_fault
                ):
                    self.send_ack(command_id, action_upper, "REJECTED", "Cannot reset fault: Operating metrics are still outside safe thresholds.", int(time.time() * 1000) - start_time_ms)
                    return

                if (now - self.fsm.last_safe_metrics_time) < FAULT_RESET_STABILIZATION_SEC:
                    remaining = round(FAULT_RESET_STABILIZATION_SEC - (now - self.fsm.last_safe_metrics_time), 1)
                    self.send_ack(command_id, action_upper, "REJECTED", f"Cannot reset fault: Awaiting metric stabilization window ({remaining}s remaining).", int(time.time() * 1000) - start_time_ms)
                    return

            self.send_ack(command_id, action_upper, "ACCEPTED", "Fault reset command accepted", int(time.time() * 1000) - start_time_ms)
            self.send_ack(command_id, action_upper, "EXECUTING", "Clearing fault and stabilizing system...", int(time.time() * 1000) - start_time_ms)
            status, message = self.fsm.handle_reset_fault()
            self.send_ack(command_id, action_upper, "VERIFIED", message, int(time.time() * 1000) - start_time_ms)
            self.publish_state()

        # 4. REBOOT
        elif action_upper == "REBOOT":
            self.send_ack(command_id, action_upper, "ACCEPTED", "Reboot command accepted", int(time.time() * 1000) - start_time_ms)
            self.send_ack(command_id, action_upper, "EXECUTING", "Rebooting device...", int(time.time() * 1000) - start_time_ms)
            status, message = self.fsm.handle_reboot()
            self.send_ack(command_id, action_upper, "VERIFIED", message, int(time.time() * 1000) - start_time_ms)
            self.publish_state()

        # 5. INJECT_FAULT / SET_METRICS (Simulation & Testing Hook)
        elif action_upper in ("INJECT_FAULT", "SET_METRICS"):
            self.send_ack(command_id, action_upper, "ACCEPTED", "Fault injection command accepted", int(time.time() * 1000) - start_time_ms)
            self.send_ack(command_id, action_upper, "EXECUTING", "Applying simulated metrics and fault conditions...", int(time.time() * 1000) - start_time_ms)
            self._handle_fault_injection(command_id, action_upper, params, start_time_ms)

        # Unsupported command
        else:
            logger.warning(f"[COMMAND] Unsupported action '{action}'")
            self.send_ack(command_id, action, "REJECTED", f"Unsupported command action '{action}'", int(time.time() * 1000) - start_time_ms)

    def _handle_fault_injection(self, command_id: str, action: str, params: Dict[str, Any], start_time_ms: int) -> None:
        """Dynamically updates metrics to simulate electrical anomalies and test trip logic."""
        now = time.time()
        if "voltage_v" in params:
            self.fsm.metrics.voltage_v = float(params["voltage_v"])
        if "current_a" in params:
            self.fsm.metrics.current_a = float(params["current_a"])
        if "temperature_c" in params:
            self.fsm.metrics.temperature_c = float(params["temperature_c"])
        if "sensor_fault" in params:
            self.fsm.metrics.sensor_fault = bool(params["sensor_fault"])
        if "relay_feedback_fault" in params:
            self.fsm.metrics.relay_feedback_fault = bool(params["relay_feedback_fault"])
        if "mqtt_connected" in params:
            self.fsm.mqtt_connected = bool(params["mqtt_connected"])
        if "modbus_connected" in params:
            self.fsm.modbus_connected = bool(params["modbus_connected"])
        if "backend_connected" in params:
            self.fsm.backend_connected = bool(params["backend_connected"])
        if "sensor_healthy" in params:
            self.fsm.sensor_healthy = bool(params["sensor_healthy"])
        if "sensor_stale" in params and params["sensor_stale"]:
            self.fsm.last_sensor_activity_time = now - (self.fsm.config.sensor_stale_timeout + 5.0)

        fault_type = params.get("fault_type", "").upper()
        if fault_type == "OVER_VOLTAGE":
            self.fsm.metrics.voltage_v = float(params.get("value", 60.0))
        elif fault_type == "UNDER_VOLTAGE":
            self.fsm.metrics.voltage_v = float(params.get("value", 25.0))
        elif fault_type == "OVER_CURRENT":
            self.fsm.metrics.current_a = float(params.get("value", 18.0))
        elif fault_type == "REVERSE_CURRENT":
            self.fsm.metrics.current_a = float(params.get("value", -1.0))
        elif fault_type == "OVER_TEMPERATURE":
            self.fsm.metrics.temperature_c = float(params.get("value", 85.0))
        elif fault_type == "SENSOR_FAULT":
            self.fsm.metrics.sensor_fault = True
            self.fsm.sensor_healthy = False
        elif fault_type == "SENSOR_STALE":
            self.fsm.last_sensor_activity_time = now - (self.fsm.config.sensor_stale_timeout + 5.0)
        elif fault_type == "MQTT_LOSS":
            self.fsm.mqtt_connected = False
            self.fsm.last_mqtt_activity_time = now - (self.fsm.config.mqtt_timeout + 5.0)
        elif fault_type == "MODBUS_LOSS":
            self.fsm.modbus_connected = False
            self.fsm.last_modbus_activity_time = now - (self.fsm.config.modbus_timeout + 5.0)
        elif fault_type == "BACKEND_DISCONNECT":
            self.fsm.backend_connected = False
            self.fsm.last_backend_activity_time = now - (self.fsm.config.backend_timeout + 5.0)
        elif fault_type in ("CLEAR", "NORMAL"):
            self.fsm.metrics.voltage_v = 48.0
            self.fsm.metrics.current_a = 8.0 if self.fsm.main_relay == RelayState.CLOSED else 0.0
            self.fsm.metrics.temperature_c = 34.0
            self.fsm.metrics.sensor_fault = False
            self.fsm.metrics.relay_feedback_fault = False
            self.fsm.mqtt_connected = True
            self.fsm.modbus_connected = True
            self.fsm.backend_connected = True
            self.fsm.sensor_healthy = True
            self.fsm.last_mqtt_activity_time = now
            self.fsm.last_modbus_activity_time = now
            self.fsm.last_backend_activity_time = now
            self.fsm.last_sensor_activity_time = now

        msg = (
            f"Metrics & Comm Health updated: V={self.fsm.metrics.voltage_v}V, "
            f"I={self.fsm.metrics.current_a}A, T={self.fsm.metrics.temperature_c}°C, "
            f"SensorFresh={self.fsm.is_sensor_fresh()}, MQTTAlive={self.fsm.is_mqtt_alive()}, "
            f"ModbusAlive={self.fsm.is_modbus_alive()}, BackendAlive={self.fsm.is_backend_alive()}"
        )
        logger.info(f"[SIM_INJECT] {msg}")
        self.send_ack(command_id, action, "VERIFIED", msg, int(time.time() * 1000) - start_time_ms)

    def publish_state(self) -> bool:
        """Publishes device state to PV/device/{deviceId}/state (Retained, QoS 1)."""
        if not self.client or not self.is_connected:
            return False

        payload = json.dumps(self.fsm.get_state_payload(is_online=True))
        result = self.client.publish(self.config.topic_state, payload, qos=1, retain=True)
        success = (result.rc == mqtt.MQTT_ERR_SUCCESS)

        if success:
            logger.info(f"[MQTT] State published to '{self.config.topic_state}': {payload}")
        else:
            logger.error(f"[MQTT] Failed to publish state to '{self.config.topic_state}'")

        self.last_heartbeat_time = time.time()
        return success

    def publish_alarm(self, alarm_payload: Dict[str, Any]) -> bool:
        """Publishes an alarm event to PV/device/{deviceId}/alarm (QoS 1, Non-retained)."""
        if not self.client or not self.is_connected:
            return False

        payload_json = json.dumps(alarm_payload)
        result = self.client.publish(self.config.topic_alarm, payload_json, qos=1, retain=False)
        success = (result.rc == mqtt.MQTT_ERR_SUCCESS)

        if success:
            logger.warning(f"[MQTT] ALARM published to '{self.config.topic_alarm}': {payload_json}")
        else:
            logger.error(f"[MQTT] Failed to publish alarm to '{self.config.topic_alarm}'")

        return success

    def publish_telemetry(self) -> bool:
        """Publishes telemetry metrics to PV/device/{deviceId}/telemetry (QoS 0/1)."""
        if not self.client or not self.is_connected:
            return False

        payload = json.dumps(self.fsm.get_telemetry_payload())
        result = self.client.publish(self.config.topic_telemetry, payload, qos=0, retain=False)
        success = (result.rc == mqtt.MQTT_ERR_SUCCESS)

        self.last_telemetry_time = time.time()
        return success

    def send_ack(self, command_id: str, action: str, status: str, message: str, execution_time_ms: int) -> bool:
        """Publishes ACK to PV/device/{deviceId}/ack (QoS 1, Non-retained)."""
        ack_payload = {
            "commandId": command_id,
            "deviceId": self.config.device_id,
            "timestamp": int(time.time()),
            "status": status,
            "action": action,
            "message": message,
            "execution_time_ms": execution_time_ms,
            "current_state": self.fsm.current_state.value,
        }
        self._last_ack = ack_payload
        self.published_acks.append(ack_payload)

        if not self.client or not self.is_connected:
            return False

        payload_json = json.dumps(ack_payload)
        result = self.client.publish(self.config.topic_ack, payload_json, qos=1, retain=False)
        success = (result.rc == mqtt.MQTT_ERR_SUCCESS)

        if success:
            logger.info(f"[MQTT] ACK published to '{self.config.topic_ack}': {payload_json}")
        else:
            logger.error(f"[MQTT] Failed to publish ACK to '{self.config.topic_ack}'")

        return success

    def start(self) -> None:
        """Starts network loop, protection evaluation cycle, and telemetry publishing."""
        logger.info("==================================================")
        logger.info("   PV SCADA - DEVICE SIMULATOR (PHASE 2 ENGINE)   ")
        logger.info("==================================================")
        logger.info(f"Device ID       : {self.config.device_id}")
        logger.info(f"Broker Host     : {self.config.broker_host}:{self.config.broker_port} [TLS={self.config.mqtt_tls_enabled}]")
        if self.config.username:
            logger.info(f"MQTT User       : {self.config.username}")
        logger.info(f"State Topic     : {self.config.topic_state} (Retained)")
        logger.info(f"Telemetry Topic : {self.config.topic_telemetry}")
        logger.info(f"Alarm Topic     : {self.config.topic_alarm}")
        logger.info(f"Command Topic   : {self.config.topic_command}")
        logger.info(f"ACK Topic       : {self.config.topic_ack}")
        logger.info("==================================================")

        self._setup_client()
        self.fsm.initialize_system()

        self.running = True
        logger.info(f"[NETWORK] Connecting to broker {self.config.broker_host}:{self.config.broker_port} (TLS={self.config.mqtt_tls_enabled})...")
        self.client.connect_async(self.config.broker_host, self.config.broker_port, self.config.keepalive)
        self.client.loop_start()

        try:
            while self.running:
                now = time.time()

                # Sync MQTT connection state
                self.fsm.mqtt_connected = self.is_connected
                if self.is_connected:
                    self.fsm.last_mqtt_activity_time = now

                # Refresh sensor timestamp during normal simulation when sensors are healthy
                if self.fsm.sensor_healthy and not self.fsm.metrics.sensor_fault and (now - self.fsm.last_sensor_activity_time < self.config.sensor_stale_timeout):
                    self.fsm.last_sensor_activity_time = now

                # 1. Protection Engine Evaluation Cycle
                alarm = self.fsm.evaluate_protection_engine()
                if alarm:
                    self.publish_alarm(alarm)
                    self.publish_state()

                # 2. Periodic Telemetry Publishing (Default: 1.0s / 1Hz in RUNNING/STANDBY)
                if self.is_connected and (now - self.last_telemetry_time >= self.config.telemetry_interval):
                    self.publish_telemetry()

                # 3. Periodic Heartbeat State Publish (30s)
                if self.is_connected and (now - self.last_heartbeat_time >= self.config.heartbeat_interval):
                    self.publish_state()

                # High-frequency loop for accurate sub-second persistence evaluation
                time.sleep(0.01)

        except KeyboardInterrupt:
            logger.info("[SYSTEM] Shutdown signal received (Ctrl+C).")
        finally:
            self.stop()

    def stop(self) -> None:
        """Gracefully disconnects and marks offline in state topic."""
        self.running = False
        if self.client and self.is_connected:
            logger.info("[CLEANUP] Publishing offline state and disconnecting...")
            offline_payload = json.dumps(self.fsm.get_state_payload(is_online=False))
            self.client.publish(self.config.topic_state, offline_payload, qos=1, retain=True)
            time.sleep(0.2)
            self.client.loop_stop()
            self.client.disconnect()
        logger.info("[SYSTEM] Device simulator stopped.")


# =============================================================================
# CLI Entry Point & Quick Self-Test Mode
# =============================================================================
def main():
    parser = argparse.ArgumentParser(description="PV SCADA - Device Simulator (Phase 2 Safety Engine)")
    parser.add_argument("--device-id", type=str, default=os.getenv("DEVICE_ID", "ESP32_PV_SCADA_01"), help="Unique device ID")
    parser.add_argument("--broker", type=str, default=os.getenv("MQTT_BROKER_HOST", "broker.emqx.io"), help="EMQX Broker hostname or IP")
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_BROKER_PORT", "1883")), help="EMQX Broker port")
    parser.add_argument("--user", type=str, default=os.getenv("MQTT_CLIENT_USER", ""), help="MQTT username (optional)")
    parser.add_argument("--password", type=str, default=os.getenv("MQTT_CLIENT_PASS", ""), help="MQTT password (optional)")
    parser.add_argument("--tls", action="store_true", default=bool(os.getenv("MQTT_TLS_ENABLED", "")), help="Enable TLS/SSL encryption for MQTT connection")
    parser.add_argument("--ca-cert", type=str, default=os.getenv("MQTT_CA_CERT", None), help="Path to CA certificate file (PEM format)")
    parser.add_argument("--client-cert", type=str, default=os.getenv("MQTT_CLIENT_CERT", None), help="Path to client certificate file for mTLS")
    parser.add_argument("--client-key", type=str, default=os.getenv("MQTT_CLIENT_KEY", None), help="Path to client private key file for mTLS")
    parser.add_argument("--tls-insecure", action="store_true", default=bool(os.getenv("MQTT_TLS_INSECURE", "")), help="Disable TLS certificate verification (insecure, testing only)")
    parser.add_argument("--heartbeat", type=int, default=30, help="Heartbeat interval in seconds")
    parser.add_argument("--telemetry-rate", type=float, default=1.0, help="Telemetry publishing interval in seconds")
    parser.add_argument("--inject-fault", type=str, default="", help="Initial fault to inject (OVER_VOLTAGE, UNDER_VOLTAGE, OVER_CURRENT, REVERSE_CURRENT, OVER_TEMPERATURE, SENSOR_FAULT)")

    args = parser.parse_args()

    config = SimulatorConfig(
        device_id=args.device_id,
        broker_host=args.broker,
        broker_port=args.port,
        username=args.user,
        password=args.password,
        heartbeat_interval=args.heartbeat,
        telemetry_interval=args.telemetry_rate,
        mqtt_tls_enabled=args.tls,
        mqtt_ca_cert=args.ca_cert,
        mqtt_client_cert=args.client_cert,
        mqtt_client_key=args.client_key,
        mqtt_tls_insecure=args.tls_insecure,
    )

    simulator = DeviceSimulator(config)

    if args.inject_fault:
        fault_name = args.inject_fault.upper()
        logger.warning(f"[STARTUP] Injecting fault scenario: {fault_name}")
        if fault_name == "OVER_VOLTAGE":
            simulator.fsm.metrics.voltage_v = 60.0
        elif fault_name == "UNDER_VOLTAGE":
            simulator.fsm.metrics.voltage_v = 25.0
        elif fault_name == "OVER_CURRENT":
            simulator.fsm.metrics.current_a = 18.0
        elif fault_name == "REVERSE_CURRENT":
            simulator.fsm.metrics.current_a = -1.0
        elif fault_name == "OVER_TEMPERATURE":
            simulator.fsm.metrics.temperature_c = 85.0
        elif fault_name == "SENSOR_FAULT":
            simulator.fsm.metrics.sensor_fault = True

    def handle_signal(sig, frame):
        simulator.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    simulator.start()


if __name__ == "__main__":
    main()
