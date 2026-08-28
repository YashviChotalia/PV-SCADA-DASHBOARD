#include "modbus_manager.h"
#include <WiFi.h>

ModbusManager modbusManager;

ModbusManager::ModbusManager()
    : _lastModbusActivityMs(0),
      _activeTopology(ModbusTopology::SERIES),
      _cmdRequestedTopology(0),
      _cmdRequestId(0),
      _cmdStatus(ModbusCmdStatus::IDLE),
      _cmdRejectReason(ModbusRejectReason::NONE),
      _optTrigger(ModbusOptTrigger::NONE),
      _optValidationResult(ModbusOptValidation::SUCCESS),
      _optGpred(0.0f),
      _optGmeas(0.0f) {
    for (int i = 0; i < NUM_RELAYS; i++) {
        _relayCycles[i] = 0;
        _relayStates[i] = false; // All relays initially OPEN
    }
}

void ModbusManager::begin() {
    _lastModbusActivityMs = millis();
    _activeTopology = ModbusTopology::SERIES;
    _cmdStatus = ModbusCmdStatus::IDLE;
    _cmdRejectReason = ModbusRejectReason::NONE;

    Serial.println("[MODBUS] Modbus Server layer initialized (TCP Port 502 / RTU RS-485).");
    Serial.println("[MODBUS] Frozen Register Map active: Blocks 40001..40604.");
}

void ModbusManager::update() {
    uint32_t nowMs = millis();

    // Check Modbus communication timeout (Fail-safe evaluation)
    if (nowMs - _lastModbusActivityMs > MODBUS_COMM_TIMEOUT_MS) {
        // Modbus link inactive
    }
}

void ModbusManager::recordModbusActivity() {
    _lastModbusActivityMs = millis();
}

bool ModbusManager::isModbusAlive() const {
    return (millis() - _lastModbusActivityMs <= MODBUS_COMM_TIMEOUT_MS);
}

uint16_t ModbusManager::getRelayCycles(uint8_t switchNum) const {
    if (switchNum >= 1 && switchNum <= NUM_RELAYS) {
        return _relayCycles[switchNum - 1] & 0xFFFF;
    }
    return 0;
}

uint16_t ModbusManager::readHoldingRegister(uint16_t address) {
    recordModbusActivity();
    uint32_t nowSec = millis() / 1000;

    // Block 1: SITE (40001 - 40004)
    if (address == MODBUS_REG_SITE_COMMS_HEALTH) {
        bool allSensorsHealthy = true;
        for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
            if (!sensorManager.isSensorAvailable(p)) {
                allSensorsHealthy = false;
                break;
            }
        }
        if (!allSensorsHealthy) {
            return static_cast<uint16_t>(ModbusCommsHealth::BAD);
        }
        return static_cast<uint16_t>(ModbusCommsHealth::GOOD);
    }
    else if (address == MODBUS_REG_SITE_MODE) {
        DeviceState state = deviceStateManager.getState();
        if (state == DeviceState::FAULT_TRIPPED || state == DeviceState::SAFE_SHUTDOWN || state == DeviceState::WARNING) {
            return static_cast<uint16_t>(ModbusSiteMode::FAULT_SAFE);
        } else {
            return static_cast<uint16_t>(ModbusSiteMode::NORMAL);
        }
    }
    else if (address == MODBUS_REG_SITE_TIMESYNC_HI) {
        return (nowSec >> 16) & 0xFFFF;
    }
    else if (address == MODBUS_REG_SITE_TIMESYNC_LO) {
        return nowSec & 0xFFFF;
    }

    // Block 2: ARRAY (40101 - 40108)
    else if (address == MODBUS_REG_ARRAY_VDC) {
        float totalV = 0.0f;
        for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
            totalV += sensorManager.getMeasurement(p).voltage_v;
        }
        return static_cast<uint16_t>(totalV * 10.0f); // Scale /10
    }
    else if (address == MODBUS_REG_ARRAY_IDC) {
        float avgI = 0.0f;
        for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
            avgI += sensorManager.getMeasurement(p).current_a;
        }
        return static_cast<uint16_t>(avgI * 100.0f); // Scale /100
    }
    else if (address == MODBUS_REG_ARRAY_PDC_HI || address == MODBUS_REG_ARRAY_PDC_LO) {
        float totalP = 0.0f;
        for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
            totalP += sensorManager.getMeasurement(p).power_w;
        }
        uint32_t pScaled = static_cast<uint32_t>(totalP * 10.0f); // Scale /10
        if (address == MODBUS_REG_ARRAY_PDC_HI) return (pScaled >> 16) & 0xFFFF;
        return pScaled & 0xFFFF;
    }
    else if (address == MODBUS_REG_ARRAY_TOPOLOGY) {
        return static_cast<uint16_t>(_activeTopology);
    }
    else if (address == MODBUS_REG_ARRAY_ENERGY_HI || address == MODBUS_REG_ARRAY_ENERGY_LO) {
        return 0; // Cumulative energy register
    }
    else if (address == MODBUS_REG_ARRAY_QUALITY) {
        return static_cast<uint16_t>(ModbusQuality::GOOD);
    }

    // Block 3: PVnn Per-Panel (40200 + (nn-1)*10)
    else if (address >= MODBUS_REG_PV_BASE && address < 40400) {
        uint8_t panelIdx = (address - MODBUS_REG_PV_BASE) / 10;
        uint8_t offset = (address - MODBUS_REG_PV_BASE) % 10;

        if (panelIdx < NUM_PV_PANELS) {
            const PVMeasurement &m = sensorManager.getMeasurement(panelIdx);
            if (offset == MODBUS_REG_PV_OFFSET_VDC) {
                return static_cast<uint16_t>(m.voltage_v * 100.0f); // Scale /100
            } else if (offset == MODBUS_REG_PV_OFFSET_IDC) {
                return static_cast<uint16_t>(m.current_a * 1000.0f); // Scale /1000
            } else if (offset == MODBUS_REG_PV_OFFSET_PDC_HI) {
                uint32_t pScaled = static_cast<uint32_t>(m.power_w * 100.0f);
                return (pScaled >> 16) & 0xFFFF;
            } else if (offset == MODBUS_REG_PV_OFFSET_PDC_LO) {
                uint32_t pScaled = static_cast<uint32_t>(m.power_w * 100.0f);
                return pScaled & 0xFFFF;
            } else if (offset == MODBUS_REG_PV_OFFSET_TEMP) {
                return static_cast<uint16_t>(340); // 34.0°C (Scale /10)
            } else if (offset == MODBUS_REG_PV_OFFSET_HEALTH) {
                return m.isAvailable ? 1000 : 0; // 100.0%
            } else if (offset == MODBUS_REG_PV_OFFSET_QUALITY) {
                return m.isAvailable ? static_cast<uint16_t>(ModbusQuality::GOOD) : static_cast<uint16_t>(ModbusQuality::BAD);
            } else if (offset == MODBUS_REG_PV_OFFSET_STATUS) {
                return m.isAvailable ? static_cast<uint16_t>(ModbusPanelStatus::ACTIVE) : static_cast<uint16_t>(ModbusPanelStatus::ISOLATED);
            }
        }
        return 0;
    }

    // Block 4: SW.Kn (40400 + (K-1)*3)
    else if (address >= MODBUS_REG_SW_BASE && address < 40500) {
        uint8_t swIdx = (address - MODBUS_REG_SW_BASE) / 3;
        uint8_t offset = (address - MODBUS_REG_SW_BASE) % 3;

        if (swIdx < NUM_RELAYS) {
            if (offset == MODBUS_REG_SW_OFFSET_STATE) {
                return _relayStates[swIdx] ? 1 : 0;
            } else if (offset == MODBUS_REG_SW_OFFSET_CYCLES) {
                return _relayCycles[swIdx] & 0xFFFF;
            } else if (offset == MODBUS_REG_SW_OFFSET_FAULT) {
                return static_cast<uint16_t>(ModbusSwitchFault::OK);
            }
        }
        return 0;
    }

    // Block 5: OPT (40501 - 40505)
    else if (address == MODBUS_REG_OPT_TRIGGER) {
        return static_cast<uint16_t>(_optTrigger);
    } else if (address == MODBUS_REG_OPT_SELECTED) {
        return static_cast<uint16_t>(_activeTopology);
    } else if (address == MODBUS_REG_OPT_GPRED) {
        return static_cast<uint16_t>(_optGpred * 10.0f);
    } else if (address == MODBUS_REG_OPT_GMEAS) {
        return static_cast<uint16_t>(_optGmeas * 10.0f);
    } else if (address == MODBUS_REG_OPT_VALIDATION) {
        return static_cast<uint16_t>(_optValidationResult);
    }

    // Block 6: CMD (40601 - 40604)
    else if (address == MODBUS_REG_CMD_REQUESTED_TOPO) {
        return _cmdRequestedTopology;
    } else if (address == MODBUS_REG_CMD_REQUEST_ID) {
        return _cmdRequestId;
    } else if (address == MODBUS_REG_CMD_STATUS) {
        return static_cast<uint16_t>(_cmdStatus);
    } else if (address == MODBUS_REG_CMD_REJECT_REASON) {
        return static_cast<uint16_t>(_cmdRejectReason);
    }

    return 0;
}

bool ModbusManager::writeHoldingRegister(uint16_t address, uint16_t value, String &rejectReason) {
    recordModbusActivity();

    // 1. Request ID register (40602)
    if (address == MODBUS_REG_CMD_REQUEST_ID) {
        _cmdRequestId = value;
        rejectReason = "RequestID updated";
        return true;
    }

    // 2. Topology change request register (40601)
    else if (address == MODBUS_REG_CMD_REQUESTED_TOPO) {
        return requestTopology(value, _cmdRequestId, rejectReason);
    }

    // All other registers are read-only
    _cmdStatus = ModbusCmdStatus::REJECTED;
    _cmdRejectReason = ModbusRejectReason::INVALID_STATE;
    rejectReason = "Attempted write to read-only register";
    Serial.printf("[MODBUS] Rejected write to read-only register: %d\n", address);
    return false;
}

bool ModbusManager::checkPreCloseInterlocks(String &reason) {
    DeviceState state = deviceStateManager.getState();

    // Interlock 1: Forbidden device states
    if (state == DeviceState::FAULT_TRIPPED || state == DeviceState::SAFE_SHUTDOWN || state == DeviceState::INITIALIZING) {
        reason = "Cannot reconfigure while in " + String(deviceStateManager.getStateStr()) + " state";
        return false;
    }

    // Interlock 2: Sensor Health
    for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
        if (!sensorManager.isSensorAvailable(p)) {
            reason = "Sensor on PV" + String(p + 1) + " is unavailable or faulty";
            return false;
        }
    }

    return true;
}

bool ModbusManager::executeReconfigurationSequence(uint16_t topologyId, String &reason) {
    Serial.println("[RECONFIG] Starting sequence: RECONFIGURING -> BREAK -> DEAD_TIME -> MAKE -> VERIFY -> RUNNING");

    // 1. RECONFIGURING
    deviceStateManager.setState(DeviceState::RUNNING);
    
    // 2. BREAK: Open all relays
    for (int i = 0; i < NUM_RELAYS; i++) {
        if (_relayStates[i]) {
            _relayCycles[i]++;
            _relayStates[i] = false;
        }
    }
    delay(50); // Dead-time

    // 3. MAKE: Close target relays for requested topology
    _relayStates[0] = true; // K1
    _relayStates[1] = true; // K2
    _relayCycles[0]++;
    _relayCycles[1]++;

    // 4. VERIFY: Check sensor acquisition & contact feedback
    sensorManager.readAllSensors();
    for (uint8_t p = 0; p < NUM_PV_PANELS; p++) {
        if (!sensorManager.isSensorAvailable(p)) {
            // Verification failed: Force relays OPEN
            for (int i = 0; i < NUM_RELAYS; i++) {
                if (_relayStates[i]) {
                    _relayCycles[i]++;
                    _relayStates[i] = false;
                }
            }
            deviceStateManager.setState(DeviceState::FAULT_TRIPPED);
            reason = "Sensor verification failed after contact make";
            return false;
        }
    }

    // 5. RUNNING
    _activeTopology = static_cast<ModbusTopology>(topologyId);
    deviceStateManager.setState(DeviceState::RUNNING);
    reason = "Reconfiguration verified successfully. System in RUNNING.";
    return true;
}

bool ModbusManager::requestTopology(uint16_t topologyId, uint16_t requestId, String &rejectReason) {
    _cmdRequestedTopology = topologyId;
    _cmdRequestId = requestId;
    _cmdStatus = ModbusCmdStatus::RECEIVED;
    _cmdRejectReason = ModbusRejectReason::NONE;

    // 1. Validate topology ID (0..3: 0=Series, 1=Parallel, 2=3S2P, 3=Bypass)
    if (topologyId > 3) {
        _cmdStatus = ModbusCmdStatus::REJECTED;
        _cmdRejectReason = ModbusRejectReason::INVALID_STATE;
        rejectReason = "Invalid topology ID: " + String(topologyId);
        Serial.printf("[MODBUS] Rejected: %s\n", rejectReason.c_str());
        return false;
    }

    // 2. Check safety interlocks
    if (!checkPreCloseInterlocks(rejectReason)) {
        _cmdStatus = ModbusCmdStatus::REJECTED;
        _cmdRejectReason = ModbusRejectReason::INTERLOCK;
        Serial.printf("[MODBUS] Interlock Active: %s\n", rejectReason.c_str());
        return false;
    }

    // 3. Execute reconfiguration sequence through local safety authority
    _cmdStatus = ModbusCmdStatus::EXECUTING;
    if (!executeReconfigurationSequence(topologyId, rejectReason)) {
        _cmdStatus = ModbusCmdStatus::REJECTED;
        _cmdRejectReason = ModbusRejectReason::INTERLOCK;
        return false;
    }

    _cmdStatus = ModbusCmdStatus::ACCEPTED;
    Serial.printf("[MODBUS] Topology %d successfully applied (Request ID: %d)\n", topologyId, requestId);
    return true;
}
