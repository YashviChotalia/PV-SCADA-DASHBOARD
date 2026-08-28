#include "mqtt_client_manager.h"

// Global Singleton Instance
MqttClientManager mqttClientManager;

// Static callback trampoline for PubSubClient
static void mqttMessageCallback(char* topic, byte* payload, unsigned int length) {
    mqttClientManager.handleIncomingMessage(topic, payload, length);
}

MqttClientManager::MqttClientManager()
    : _lastWifiReconnectAttemptMs(0),
      _lastMqttReconnectAttemptMs(0) {
}

void MqttClientManager::begin() {
    Serial.println("[MQTT_MGR] Initializing Wi-Fi and MQTT client subsystem...");

    // 1. Configure Wi-Fi in Station Mode
    WiFi.mode(WIFI_STA);

    // 2. Configure MQTT Broker endpoint, buffer, keepalive, and inbound message callback
    _mqttClient.setClient(_wifiClient);
    _mqttClient.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
    _mqttClient.setBufferSize(MQTT_BUFFER_SIZE);
    _mqttClient.setKeepAlive(30);
    _mqttClient.setCallback(mqttMessageCallback);

    // 3. Initiate first non-blocking Wi-Fi connection
    connectWifi();
}

void MqttClientManager::update() {
    unsigned long currentMs = millis();

    // 1. Maintain Wi-Fi Connection (Non-blocking)
    if (WiFi.status() != WL_CONNECTED) {
        if (currentMs - _lastWifiReconnectAttemptMs >= WIFI_RECONNECT_INTERVAL_MS) {
            _lastWifiReconnectAttemptMs = currentMs;
            connectWifi();
        }
        return; // Wait for Wi-Fi before processing MQTT
    }

    // 2. Maintain MQTT Broker Connection (Non-blocking)
    if (!_mqttClient.connected()) {
        if (currentMs - _lastMqttReconnectAttemptMs >= MQTT_RECONNECT_INTERVAL_MS) {
            _lastMqttReconnectAttemptMs = currentMs;
            connectMqtt();
        }
    } else {
        // Process background MQTT keepalive and packet processing
        _mqttClient.loop();
    }
}

void MqttClientManager::connectWifi() {
    // Check if default placeholder credentials are still in place
    if (strcmp(WIFI_SSID, "YOUR_WIFI_SSID_HERE") == 0) {
        static bool warningPrinted = false;
        if (!warningPrinted) {
            Serial.println("[WIFI] Warning: Default placeholder SSID detected. Update WIFI_SSID in config.h to connect.");
            warningPrinted = true;
        }
        return;
    }

    Serial.printf("[WIFI] Connecting to SSID '%s'...\n", WIFI_SSID);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

bool MqttClientManager::connectMqtt() {
    if (WiFi.status() != WL_CONNECTED) {
        return false;
    }

    // Unique client ID based on DEVICE_ID and ESP32 MAC address
    String clientId = String(DEVICE_ID) + "_" + String((uint32_t)ESP.getEfuseMac(), HEX);

    Serial.printf("[MQTT] Connecting to EMQX Broker (%s:%d) as '%s'...\n", 
                  MQTT_BROKER_HOST, MQTT_BROKER_PORT, clientId.c_str());

    bool success = false;
    if (strlen(MQTT_CLIENT_USER) > 0) {
        success = _mqttClient.connect(clientId.c_str(), MQTT_CLIENT_USER, MQTT_CLIENT_PASS);
    } else {
        success = _mqttClient.connect(clientId.c_str());
    }

    if (success) {
        Serial.println("[MQTT] Successfully connected to EMQX broker.");
        subscribeTopics();
    } else {
        Serial.printf("[MQTT] Connection failed (rc=%d). Will retry in %d ms.\n", 
                      _mqttClient.state(), MQTT_RECONNECT_INTERVAL_MS);
    }

    return success;
}

void MqttClientManager::subscribeTopics() {
    if (_mqttClient.connected()) {
        _mqttClient.subscribe(MQTT_TOPIC_COMMAND, 1);
        Serial.printf("[MQTT] Subscribed to command topic: %s\n", MQTT_TOPIC_COMMAND);
    }
}

void MqttClientManager::handleIncomingMessage(char* topic, byte* payload, unsigned int length) {
    uint32_t startTimeMs = millis();

    Serial.printf("[MQTT] Incoming message on topic '%s' (%u bytes)\n", topic, length);

    // Verify message is destined for our command topic
    if (strcmp(topic, MQTT_TOPIC_COMMAND) == 0) {
        char jsonBuffer[MQTT_BUFFER_SIZE];
        unsigned int copyLen = (length < MQTT_BUFFER_SIZE - 1) ? length : (MQTT_BUFFER_SIZE - 1);
        memcpy(jsonBuffer, payload, copyLen);
        jsonBuffer[copyLen] = '\0';

        processCommand(jsonBuffer, startTimeMs);
    }
}

void MqttClientManager::processCommand(const char* jsonStr, uint32_t startTimeMs) {
#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
#else
    StaticJsonDocument<1024> doc;
#endif

    DeserializationError err = deserializeJson(doc, jsonStr);
    if (err) {
        Serial.printf("[MQTT] Command rejected: Malformed JSON (%s)\n", err.c_str());
        sendAck("UNKNOWN", "UNKNOWN", "INVALID_PARAMS", "Malformed JSON payload", millis() - startTimeMs);
        return;
    }

    // 1. Validate commandId existence
    if (!doc["commandId"].is<const char*>() || strlen(doc["commandId"].as<const char*>()) == 0) {
        Serial.println("[MQTT] Command rejected: Missing or invalid commandId");
        sendAck("UNKNOWN", "UNKNOWN", "INVALID_PARAMS", "Missing or empty commandId", millis() - startTimeMs);
        return;
    }
    const char* cmdId = doc["commandId"].as<const char*>();

    // 2. Validate Command Type / Action existence
    const char* cmdType = nullptr;
    if (doc["type"].is<const char*>()) {
        cmdType = doc["type"].as<const char*>();
    } else if (doc["action"].is<const char*>()) {
        cmdType = doc["action"].as<const char*>();
    }

    if (!cmdType || strlen(cmdType) == 0) {
        Serial.println("[MQTT] Command rejected: Missing command type/action");
        sendAck(cmdId, "UNKNOWN", "INVALID_PARAMS", "Missing command type or action field", millis() - startTimeMs);
        return;
    }

    // 3. Evaluate supported command types
    if (strcmp(cmdType, "SET_RELAY") == 0) {
        const char* relayId = nullptr;
        const char* targetState = nullptr;

        if (doc["params"].is<JsonObject>()) {
            JsonObject params = doc["params"].as<JsonObject>();
            if (params["relay_id"].is<const char*>()) relayId = params["relay_id"].as<const char*>();
            else if (params["relayId"].is<const char*>()) relayId = params["relayId"].as<const char*>();

            if (params["target_state"].is<const char*>()) targetState = params["target_state"].as<const char*>();
            else if (params["state"].is<const char*>()) targetState = params["state"].as<const char*>();
        } else {
            if (doc["relay_id"].is<const char*>()) relayId = doc["relay_id"].as<const char*>();
            else if (doc["relayId"].is<const char*>()) relayId = doc["relayId"].as<const char*>();

            if (doc["target_state"].is<const char*>()) targetState = doc["target_state"].as<const char*>();
            else if (doc["state"].is<const char*>()) targetState = doc["state"].as<const char*>();
        }

        if (!relayId || !targetState) {
            sendAck(cmdId, cmdType, "INVALID_PARAMS", "SET_RELAY requires relay_id and target_state parameters", millis() - startTimeMs);
            return;
        }

        bool isClose = (strcasecmp(targetState, "CLOSE") == 0 || strcasecmp(targetState, "CLOSED") == 0);
        bool isOpen = (strcasecmp(targetState, "OPEN") == 0);

        if (!isClose && !isOpen) {
            sendAck(cmdId, cmdType, "INVALID_PARAMS", "Invalid target_state (must be OPEN or CLOSE)", millis() - startTimeMs);
            return;
        }

        // Interlock check per device_protocol.md
        DeviceState curState = deviceStateManager.getState();
        if (isClose && (curState == DeviceState::FAULT_TRIPPED || 
                        curState == DeviceState::SAFE_SHUTDOWN || 
                        curState == DeviceState::INITIALIZING)) {
            sendAck(cmdId, cmdType, "REJECTED", "Cannot close relay while device is in FAULT_TRIPPED, SAFE_SHUTDOWN, or INITIALIZING", millis() - startTimeMs);
            return;
        }

        // Validated successfully (Hardware actuation deliberately bypassed)
        char msgBuf[128];
        snprintf(msgBuf, sizeof(msgBuf), "Relay %s command '%s' validated (physical actuation bypassed)", relayId, targetState);
        sendAck(cmdId, cmdType, "SUCCESS", msgBuf, millis() - startTimeMs);
    }
    else if (strcmp(cmdType, "EMERGENCY_STOP") == 0) {
        // Route safety command to state machine (physical actuation bypassed)
        deviceStateManager.setState(DeviceState::SAFE_SHUTDOWN);
        Serial.println("[SAFETY] EMERGENCY_STOP received -> Transitioned state to SAFE_SHUTDOWN");
        sendAck(cmdId, cmdType, "SUCCESS", "Emergency stop triggered. System transitioned to SAFE_SHUTDOWN.", millis() - startTimeMs);
    }
    else if (strcmp(cmdType, "RESET_FAULT") == 0) {
        DeviceState curState = deviceStateManager.getState();
        if (curState == DeviceState::FAULT_TRIPPED) {
            deviceStateManager.setState(DeviceState::SAFE_STANDBY);
            Serial.println("[STATE] RESET_FAULT acknowledged -> Transitioned FAULT_TRIPPED to SAFE_STANDBY");
            sendAck(cmdId, cmdType, "SUCCESS", "Fault reset acknowledged. System transitioned to SAFE_STANDBY.", millis() - startTimeMs);
        } else if (curState == DeviceState::SAFE_SHUTDOWN) {
            sendAck(cmdId, cmdType, "REJECTED", "Cannot reset fault from SAFE_SHUTDOWN (requires system restart/clearing E-Stop)", millis() - startTimeMs);
        } else {
            // No active fault present
            sendAck(cmdId, cmdType, "SUCCESS", "No active fault present; device remains in current state.", millis() - startTimeMs);
        }
    }
    else if (strcmp(cmdType, "REBOOT") == 0) {
        // Parsed and validated only (actual hardware reboot bypassed)
        Serial.println("[COMMAND] REBOOT command parsed & validated (hardware reset bypassed in prototype)");
        sendAck(cmdId, cmdType, "SUCCESS", "Reboot command parsed and validated (actual hardware reboot bypassed)", millis() - startTimeMs);
    }
    else {
        // Unsupported command type
        char msgBuf[96];
        snprintf(msgBuf, sizeof(msgBuf), "Unsupported command type: %s", cmdType);
        sendAck(cmdId, cmdType, "INVALID_PARAMS", msgBuf, millis() - startTimeMs);
    }
}

bool MqttClientManager::sendAck(const char* commandId, const char* action, const char* status, const char* message, uint32_t executionTimeMs) {
    if (!_mqttClient.connected()) {
        return false;
    }

#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
#else
    StaticJsonDocument<512> doc;
#endif

    doc["commandId"] = commandId;
    doc["deviceId"] = DEVICE_ID;
    doc["timestamp"] = String(millis() / 1000) + "s";
    doc["status"] = status;
    doc["action"] = action;
    doc["message"] = message;
    doc["execution_time_ms"] = executionTimeMs;
    doc["current_state"] = deviceStateManager.getStateStr();

    String payload;
    serializeJson(doc, payload);

    bool success = _mqttClient.publish(MQTT_TOPIC_ACK, payload.c_str(), false);
    if (success) {
        Serial.printf("[MQTT] ACK published to %s: %s\n", MQTT_TOPIC_ACK, payload.c_str());
    } else {
        Serial.printf("[MQTT] Failed to publish ACK to %s\n", MQTT_TOPIC_ACK);
    }

    return success;
}

bool MqttClientManager::publishTelemetry(const SensorManager &sensors) {
    if (!_mqttClient.connected()) {
        return false;
    }

    String payload;
    buildTelemetryJson(sensors, payload);

    bool success = _mqttClient.publish(MQTT_TOPIC_TELEMETRY, payload.c_str(), false);

    if (success) {
        Serial.printf("[MQTT] Telemetry published to %s (%d bytes)\n", 
                      MQTT_TOPIC_TELEMETRY, payload.length());
    } else {
        Serial.printf("[MQTT] Failed to publish telemetry to %s\n", MQTT_TOPIC_TELEMETRY);
    }

    return success;
}

void MqttClientManager::buildTelemetryJson(const SensorManager &sensors, String &output) {
#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
#else
    StaticJsonDocument<1024> doc;
#endif

    doc["deviceId"] = DEVICE_ID;
    doc["timestamp"] = String(millis() / 1000) + "s"; // Device uptime representation

#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
    JsonArray panelsArray = doc["panels"].to<JsonArray>();
#else
    JsonArray panelsArray = doc.createNestedArray("panels");
#endif

    for (uint8_t i = 0; i < NUM_PV_PANELS; i++) {
        const PVMeasurement &m = sensors.getMeasurement(i);

#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
        JsonObject panel = panelsArray.add<JsonObject>();
#else
        JsonObject panel = panelsArray.createNestedObject();
#endif

        panel["panelId"] = m.panelId;
        panel["tcaChannel"] = m.tcaChannel;

        if (m.isAvailable) {
            panel["voltage"] = m.voltage_v;
            panel["current"] = m.current_a;
            panel["power"] = m.power_w;
            panel["available"] = true;
        } else {
            // Null representation for missing sensor values (no fabricated metrics)
            panel["voltage"] = (char*)nullptr;
            panel["current"] = (char*)nullptr;
            panel["power"] = (char*)nullptr;
            panel["available"] = false;
        }
    }

    output = "";
    serializeJson(doc, output);
}

bool MqttClientManager::isWifiConnected() const {
    return (WiFi.status() == WL_CONNECTED);
}

bool MqttClientManager::isMqttConnected() {
    return _mqttClient.connected();
}

bool MqttClientManager::isConnected() {
    return (isWifiConnected() && isMqttConnected());
}
