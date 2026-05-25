#pragma once
#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include "config.h"

enum class ConnState : uint8_t {
  Disconnected = 0,
  WifiConnecting,
  WifiConnected,
  MqttConnecting,
  MqttConnected,
  Active
};

class ConnectionManager {
public:
  using MqttCallback = void (*)(char*, uint8_t*, unsigned int);

  void begin(MqttCallback cb) {
    mqtt_.setCallback(cb);
    mqtt_.setBufferSize(1024);
    mqtt_.setServer(MQTT_HOST, MQTT_PORT);
    WiFi.mode(WIFI_STA);
    state_ = ConnState::Disconnected;
    Serial.println(F("[CONN] Manager init"));
  }

  void tick(unsigned long now) {
    if (WiFi.status() != WL_CONNECTED) {
      if (state_ != ConnState::WifiConnecting &&
          state_ != ConnState::Disconnected) {
        logState(ConnState::WifiConnecting);
      }
      if (now - lastWifiAttemptMs_ >= WIFI_RECONNECT_MS) {
        lastWifiAttemptMs_ = now;
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_PASS);
        logState(ConnState::WifiConnecting);
        Serial.println(F("[CONN] WiFi reconnecting..."));
      }
      return;
    }

    if (state_ == ConnState::WifiConnecting || state_ == ConnState::Disconnected) {
      logState(ConnState::WifiConnected);
      Serial.printf("[CONN] WiFi OK IP=%s RSSI=%d\n",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }

    if (!mqtt_.connected()) {
      if (state_ != ConnState::MqttConnecting) logState(ConnState::MqttConnecting);
      if (now - lastMqttAttemptMs_ >= MQTT_RECONNECT_MS) {
        lastMqttAttemptMs_ = now;
        attemptMqttConnect();
      }
      return;
    }

    if (state_ != ConnState::MqttConnected && state_ != ConnState::Active) {
      logState(ConnState::MqttConnected);
    }
    mqtt_.loop();
  }

  bool isMqttReady() const {
    return WiFi.status() == WL_CONNECTED && mqtt_.connected();
  }

  ConnState state() const { return state_; }
  void setActive() { logState(ConnState::Active); }

  const char* stateName() const {
    switch (state_) {
      case ConnState::WifiConnecting:  return "wifi_connecting";
      case ConnState::WifiConnected:   return "wifi_connected";
      case ConnState::MqttConnecting:  return "mqtt_connecting";
      case ConnState::MqttConnected:   return "mqtt_connected";
      case ConnState::Active:          return "active";
      default:                         return "disconnected";
    }
  }

  PubSubClient& mqtt() { return mqtt_; }

  int signalStrength() const {
    return WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  }

  void forceReconnect() {
    mqtt_.disconnect();
    lastMqttAttemptMs_ = 0;
    logState(ConnState::MqttConnecting);
    Serial.println(F("[CONN] Force MQTT reconnect"));
  }

private:
  WiFiClient wifiClient_;
  PubSubClient mqtt_{wifiClient_};
  ConnState state_ = ConnState::Disconnected;
  unsigned long lastWifiAttemptMs_ = 0;
  unsigned long lastMqttAttemptMs_ = 0;

  void logState(ConnState s) {
    state_ = s;
    Serial.printf("[CONN] state -> %s\n", stateName());
  }

  void attemptMqttConnect() {
    String clientId = String(DEVICE_NAME) + "-" + String(TILE_ID) + "-" +
                      String(ESP.getChipId(), HEX);
    bool ok;
    if (strlen(MQTT_USER) > 0) {
      ok = mqtt_.connect(clientId.c_str(), MQTT_USER, MQTT_PASS);
    } else {
      ok = mqtt_.connect(clientId.c_str());
    }
    if (ok) {
      Serial.println(F("[CONN] MQTT connected"));
      logState(ConnState::MqttConnected);
    } else {
      Serial.printf("[CONN] MQTT failed rc=%d\n", mqtt_.state());
    }
  }
};
