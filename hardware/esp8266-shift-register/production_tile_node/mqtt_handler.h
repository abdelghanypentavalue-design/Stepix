#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include "config.h"
#include "connection_manager.h"
#include "command_parser.h"
#include "led_controller.h"
#include "sensor_reader.h"

class MqttHandler {
public:
  MqttHandler(ConnectionManager& conn, CommandParser& cmd, LedController& led, SensorReader& sensor)
      : conn_(conn), cmd_(cmd), led_(led), sensor_(sensor) {}

  // --- Topic builders ---
  static String topicFloorHits() { return F("floor/hits"); }
  static String topicFloorColor() {
    return String(F("floor/tile/")) + String(TILE_ID) + F("/color");
  }
  static String topicFloorColorWildcard() { return F("floor/tile/+/color"); }

  static String topicTile(const char* suffix) {
    return String(F("tile/")) + String(TILE_ID) + F("/") + suffix;
  }
  static String topicShutterHeartbeat() {
    return String(F("shutter/")) + MQTT_ENV + F("/tiles/") + HARDWARE_ID + F("/heartbeat");
  }
  static String topicShutterRegister() {
    return String(F("shutter/")) + MQTT_ENV + F("/tiles/register");
  }

  void onMqttConnected() {
    auto& mqtt = conn_.mqtt();
    mqtt.subscribe(topicFloorColor().c_str());
    mqtt.subscribe(topicTile("command").c_str());
    mqtt.subscribe(topicTile("config").c_str());
    mqtt.subscribe(topicTile("reset").c_str());
    mqtt.subscribe(topicTile("led").c_str());
    mqtt.subscribe(topicTile("mode").c_str());

    publishRegister();
    publishState("online");
    Serial.println(F("[MQTT] Subscribed + registered"));
  }

  void handleMessage(char* topic, byte* payload, unsigned int length) {
    String t = String(topic);
    Serial.printf("[MQTT] RX topic=%s len=%u\n", topic, length);

    // Shutter Studio game color — plain text: white|green|red|blue
    if (t.endsWith(F("/color"))) {
      char buf[32];
      size_t n = length < sizeof(buf) - 1 ? length : sizeof(buf) - 1;
      memcpy(buf, payload, n);
      buf[n] = '\0';
      for (size_t i = 0; buf[i]; i++) {
        if (buf[i] >= 'A' && buf[i] <= 'Z') buf[i] += 32;
      }
      led_.setColorByName(buf);
      publishAck("color", buf, true);
      return;
    }

    if (t.endsWith(F("/reset"))) {
      static const char kReset[] = "{\"action\":\"reset\"}";
      cmd_.parse(kReset, sizeof(kReset) - 1);
      publishAck("reset", "ok", true);
      return;
    }

    // JSON command channels
    static char jsonBuf[768];
    size_t n = length < sizeof(jsonBuf) - 1 ? length : sizeof(jsonBuf) - 1;
    memcpy(jsonBuf, payload, n);
    jsonBuf[n] = '\0';

    CommandResult r = cmd_.parse(jsonBuf, n);
    if (r.handled) {
      publishAck(r.action, r.message, r.success);
    }
  }

  void publishHit() {
    StaticJsonDocument<128> doc;
    doc["tile_id"] = TILE_ID;
    char buf[128];
    serializeJson(doc, buf);
    conn_.mqtt().publish(topicFloorHits().c_str(), buf, false);
    publishSensorEvent();
    Serial.printf("[MQTT] TX floor/hits tile_id=%d\n", TILE_ID);
  }

  void publishSensorEvent() {
    StaticJsonDocument<256> doc;
    doc["tileId"] = TILE_ID;
    doc["occupied"] = sensor_.state().occupied;
    doc["triggered"] = sensor_.state().triggered;
    doc["error"] = sensor_.hasError();
    doc["timestamp"] = millis();
    char buf[256];
    serializeJson(doc, buf);
    conn_.mqtt().publish(topicTile("sensor").c_str(), buf, false);
  }

  void publishHeartbeat(unsigned long uptimeMs) {
    StaticJsonDocument<256> doc;
    doc["tileId"] = TILE_ID;
    doc["hardwareId"] = HARDWARE_ID;
    doc["status"] = conn_.stateName();
    doc["firmwareVersion"] = FIRMWARE_VERSION;
    doc["uptime"] = uptimeMs;
    doc["signalStrength"] = conn_.signalStrength();
    doc["timestamp"] = millis();
    doc["led"] = led_.currentColorName();
    doc["tileEnabled"] = cmd_.isTileEnabled();

    char buf[256];
    serializeJson(doc, buf);

    conn_.mqtt().publish(topicTile("heartbeat").c_str(), buf, false);
    conn_.mqtt().publish(topicShutterHeartbeat().c_str(), buf, false);
  }

  void publishState(const char* status) {
    StaticJsonDocument<256> doc;
    doc["tileId"] = TILE_ID;
    doc["status"] = status;
    doc["connection"] = conn_.stateName();
    doc["color"] = led_.currentColorName();
    doc["occupied"] = sensor_.state().occupied;
    doc["enabled"] = cmd_.isTileEnabled();
    doc["timestamp"] = millis();
    char buf[256];
    serializeJson(doc, buf);
    conn_.mqtt().publish(topicTile("state").c_str(), buf, false);
  }

  void publishAck(const char* action, const char* message, bool ok) {
    StaticJsonDocument<192> doc;
    doc["tileId"] = TILE_ID;
    doc["action"] = action;
    doc["success"] = ok;
    doc["message"] = message;
    doc["timestamp"] = millis();
    char buf[192];
    serializeJson(doc, buf);
    conn_.mqtt().publish(topicTile("ack").c_str(), buf, false);
    Serial.printf("[MQTT] TX ack action=%s ok=%d\n", action, ok);
  }

private:
  ConnectionManager& conn_;
  CommandParser& cmd_;
  LedController& led_;
  SensorReader& sensor_;

  void publishRegister() {
    StaticJsonDocument<256> doc;
    doc["hardwareId"] = HARDWARE_ID;
    doc["tileId"] = TILE_ID;
    doc["row"] = TILE_ID / 6;
    doc["col"] = TILE_ID % 6;
    doc["protocol"] = "wifi";
    doc["ledType"] = "relay";
    doc["firmwareVersion"] = FIRMWARE_VERSION;
    char buf[256];
    serializeJson(doc, buf);
    conn_.mqtt().publish(topicShutterRegister().c_str(), buf, false);
  }
};
