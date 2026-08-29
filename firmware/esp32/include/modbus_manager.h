#ifndef MODBUS_MANAGER_H
#define MODBUS_MANAGER_H

#include <Arduino.h>
#include "config.h"
#include "device_state.h"
#include "sensor_manager.h"

// =============================================================================
// Frozen Modbus Holding Register Map (Requirement #5 & #8)
// =============================================================================

// Block 1: SITE (40001 - 40004)
#define MODBUS_REG_SITE_COMMS_HEALTH   40001
#define MODBUS_REG_SITE_MODE           40002
#define MODBUS_REG_SITE_TIMESYNC_HI    40003
#define MODBUS_REG_SITE_TIMESYNC_LO    40004

// Block 2: ARRAY (40101 - 40108)
#define MODBUS_REG_ARRAY_VDC           40101
#define MODBUS_REG_ARRAY_IDC           40102
#define MODBUS_REG_ARRAY_PDC_HI        40103
#define MODBUS_REG_ARRAY_PDC_LO        40104
#define MODBUS_REG_ARRAY_TOPOLOGY      40105
#define MODBUS_REG_ARRAY_ENERGY_HI     40106
#define MODBUS_REG_ARRAY_ENERGY_LO     40107
#define MODBUS_REG_ARRAY_QUALITY       40108

// Block 3: PVnn Per-Panel (Start 40200, 10 regs/panel)
#define MODBUS_REG_PV_BASE             40200
#define MODBUS_REG_PV_OFFSET_VDC       0
#define MODBUS_REG_PV_OFFSET_IDC       1
#define MODBUS_REG_PV_OFFSET_PDC_HI    2
#define MODBUS_REG_PV_OFFSET_PDC_LO    3
#define MODBUS_REG_PV_OFFSET_TEMP      4
#define MODBUS_REG_PV_OFFSET_HEALTH    5
#define MODBUS_REG_PV_OFFSET_QUALITY   6
#define MODBUS_REG_PV_OFFSET_STATUS    7

// Block 4: SW.Kn Switch/Relay (Start 40400, 3 regs/switch)
#define MODBUS_REG_SW_BASE             40400
#define MODBUS_REG_SW_OFFSET_STATE     0
#define MODBUS_REG_SW_OFFSET_CYCLES    1
#define MODBUS_REG_SW_OFFSET_FAULT     2

// Block 5: OPT (40501 - 40505)
#define MODBUS_REG_OPT_TRIGGER         40501
#define MODBUS_REG_OPT_SELECTED        40502
#define MODBUS_REG_OPT_GPRED           40503
#define MODBUS_REG_OPT_GMEAS           40504
#define MODBUS_REG_OPT_VALIDATION      40505

// Block 6: CMD Command Interface (40601 - 40604)
#define MODBUS_REG_CMD_REQUESTED_TOPO  40601
#define MODBUS_REG_CMD_REQUEST_ID      40602
#define MODBUS_REG_CMD_STATUS          40603
#define MODBUS_REG_CMD_REJECT_REASON   40604

// =============================================================================
// Frozen Modbus Register Enums (Requirement #5)
// =============================================================================
enum class ModbusCommsHealth : uint16_t {
    BAD = 0,
    DEGRADED = 1,
    GOOD = 2
};

enum class ModbusSiteMode : uint16_t {
    NORMAL = 0,
    MAINTENANCE = 1,
    FAULT_SAFE = 2
};

enum class ModbusTopology : uint16_t {
    SERIES = 0,
    PARALLEL = 1,
    THREE_S_TWO_P = 2,
    BYPASS_MODE = 3
};

enum class ModbusQuality : uint16_t {
    GOOD = 0,
    UNCERTAIN = 1,
    BAD = 2,
    STALE = 3,
    OUT_OF_RANGE = 4,
    ESTIMATED = 5
};

enum class ModbusPanelStatus : uint16_t {
    ACTIVE = 0,
    BYPASSED = 1,
    ISOLATED = 2,
    FAULT = 3
};

enum class ModbusSwitchFault : uint16_t {
    OK = 0,
    COMMANDED_NOT_ACTUAL = 1,
    TIMEOUT = 2,
    CONTACT_FAIL = 3
};

enum class ModbusOptTrigger : uint16_t {
    NONE = 0,
    MISMATCH_DETECTED = 1,
    PERIODIC_REEVAL = 2
};

enum class ModbusOptValidation : uint16_t {
    PENDING = 0,
    SUCCESS = 1,
    ROLLBACK = 2,
    FAULT_SAFE = 3
};

enum class ModbusCmdStatus : uint16_t {
    IDLE = 0,
    RECEIVED = 1,
    VALIDATING = 2,
    EXECUTING = 3,
    ACCEPTED = 4,
    REJECTED = 5
};

enum class ModbusRejectReason : uint16_t {
    NONE = 0,
    INVALID_STATE = 1,
    INSUFFICIENT_GAIN = 2,
    INTERLOCK = 3,
    AUTH_FAIL = 4
};

// =============================================================================
// Modbus Manager Class Definition
// =============================================================================
class ModbusManager {
public:
    ModbusManager();

    void begin();
    void update();

    uint16_t readHoldingRegister(uint16_t address);
    bool writeHoldingRegister(uint16_t address, uint16_t value, String &rejectReason);
    bool requestTopology(uint16_t topologyId, uint16_t requestId, String &rejectReason);

    bool isModbusAlive() const;
    void recordModbusActivity();
    uint16_t getRelayCycles(uint8_t switchNum) const;

private:
    uint32_t _lastModbusActivityMs;
    ModbusTopology _activeTopology;
    uint16_t _cmdRequestedTopology;
    uint16_t _cmdRequestId;
    ModbusCmdStatus _cmdStatus;
    ModbusRejectReason _cmdRejectReason;
    ModbusOptTrigger _optTrigger;
    ModbusOptValidation _optValidationResult;
    float _optGpred;
    float _optGmeas;

    uint32_t _relayCycles[NUM_RELAYS];
    bool _relayStates[NUM_RELAYS];

    bool checkPreCloseInterlocks(String &reason);
    bool executeReconfigurationSequence(uint16_t topologyId, String &reason);
};

extern ModbusManager modbusManager;

#endif // MODBUS_MANAGER_H
