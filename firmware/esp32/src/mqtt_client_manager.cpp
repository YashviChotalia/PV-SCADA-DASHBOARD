#include "mqtt_client_manager.h"

// Global Singleton Instance
MqttClientManager mqttClientManager;

MqttClientManager::MqttClientManager()
    : _lastWifiReconnectAttemptMs(0),
      _lastMqttReconnectAttemptMs(0) {
}

void MqttClientManager::begin() {
    Serial.println("[MQTT_MGR] Initializing Wi-Fi and MQTT client subsystem...");

    // 1. Configure Wi-Fi in Station Mode
    WiFi.mode(WIFI_STA);

    // 2. Configure MQTT Broker endpoint & buffer
    _mqttClient.setClient(_wifiClient);
    _mqttClient.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
    _mqttClient.setBufferSize(MQTT_BUFFER_SIZE);
    _mqttClient.setKeepAlive(30);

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
    } else {
        Serial.printf("[MQTT] Connection failed (rc=%d). Will retry in %d ms.\n", 
                      _mqttClient.state(), MQTT_RECONNECT_INTERVAL_MS);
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
