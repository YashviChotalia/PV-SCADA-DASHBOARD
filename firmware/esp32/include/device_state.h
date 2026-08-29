#ifndef DEVICE_STATE_H
#define DEVICE_STATE_H

#include <Arduino.h>

// =============================================================================
// Device State Machine States
// =============================================================================
enum class DeviceState {
    INITIALIZING,
    SAFE_STANDBY,
    RUNNING,
    WARNING,
    FAULT_TRIPPED,
    SAFE_SHUTDOWN
};

// Convert DeviceState enum to string representation
const char* deviceStateToString(DeviceState state);

// =============================================================================
// Device State Manager Interface
// =============================================================================
class DeviceStateManager {
public:
    DeviceStateManager();
    
    void begin();
    DeviceState getState() const;
    bool setState(DeviceState newState);
    const char* getStateStr() const;

private:
    DeviceState _currentState;
};

extern DeviceStateManager deviceStateManager;

#endif // DEVICE_STATE_H
