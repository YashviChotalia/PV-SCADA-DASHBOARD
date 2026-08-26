#include "device_state.h"

// Global singleton instance
DeviceStateManager deviceStateManager;

DeviceStateManager::DeviceStateManager()
    : _currentState(DeviceState::INITIALIZING) {
}

void DeviceStateManager::begin() {
    _currentState = DeviceState::INITIALIZING;
}

DeviceState DeviceStateManager::getState() const {
    return _currentState;
}

bool DeviceStateManager::setState(DeviceState newState) {
    _currentState = newState;
    return true;
}

const char* DeviceStateManager::getStateStr() const {
    return deviceStateToString(_currentState);
}

const char* deviceStateToString(DeviceState state) {
    switch (state) {
        case DeviceState::INITIALIZING:
            return "INITIALIZING";
        case DeviceState::SAFE_STANDBY:
            return "SAFE_STANDBY";
        case DeviceState::RUNNING:
            return "RUNNING";
        case DeviceState::WARNING:
            return "WARNING";
        case DeviceState::FAULT_TRIPPED:
            return "FAULT_TRIPPED";
        case DeviceState::SAFE_SHUTDOWN:
            return "SAFE_SHUTDOWN";
        default:
            return "UNKNOWN";
    }
}
