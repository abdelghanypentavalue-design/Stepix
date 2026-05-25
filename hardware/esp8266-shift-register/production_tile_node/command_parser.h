#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include "led_controller.h"
#include "sensor_reader.h"

struct CommandResult {
  bool handled = false;
  bool success = false;
  const char* action = "";
  const char* message = "";
};

class CommandParser {
public:
  CommandParser(LedController& led, SensorReader& sensor)
      : led_(led), sensor_(sensor) {}

  void setTileEnabled(bool e) { tileEnabled_ = e; }
  bool isTileEnabled() const { return tileEnabled_; }

  CommandResult parse(const char* json, size_t len) {
    CommandResult r;
    StaticJsonDocument<512> doc;
    DeserializationError err = deserializeJson(doc, json, len);
    if (err) {
      r.message = "invalid_json";
      return r;
    }

    const char* action = doc["action"] | "";
    r.action = action;
    r.handled = true;

    if (strcmp(action, "led") == 0) {
      const char* state = doc["state"] | "";
      if (strcmp(state, "off") == 0) {
        led_.setColor(LedColor::Off);
      } else {
        const char* color = doc["color"] | "#FFFFFF";
        if (color[0] == '#') led_.setHexColor(color);
        else led_.setColorByName(color);
      }
      if (doc["animation"] | false) led_.startAnimation();
      else led_.stopAnimation();
      r.success = true;
      r.message = "led_ok";
    } else if (strcmp(action, "game") == 0) {
      const char* mode = doc["mode"] | "idle";
      if (strcmp(mode, "active") == 0) {
        tileEnabled_ = true;
        led_.setColor(LedColor::White);
      } else {
        tileEnabled_ = false;
        led_.setColor(LedColor::Off);
      }
      r.success = true;
      r.message = "game_ok";
    } else if (strcmp(action, "reset") == 0) {
      r.success = true;
      r.message = "reset_pending";
      pendingReset_ = true;
    } else if (strcmp(action, "reconnect") == 0) {
      r.success = true;
      r.message = "reconnect_ok";
      pendingReconnect_ = true;
    } else if (strcmp(action, "calibrate") == 0) {
      sensor_.calibrate();
      r.success = true;
      r.message = "calibrated";
    } else if (strcmp(action, "enable") == 0) {
      tileEnabled_ = doc["value"] | true;
      r.success = true;
      r.message = tileEnabled_ ? "enabled" : "disabled";
    } else if (strcmp(action, "status") == 0) {
      r.success = true;
      r.message = "status_requested";
      pendingStatus_ = true;
    } else {
      r.handled = false;
      r.message = "unknown_action";
      Serial.printf("[CMD] unknown action: %s\n", action);
    }
    return r;
  }

  bool consumeReset() {
    if (!pendingReset_) return false;
    pendingReset_ = false;
    return true;
  }

  bool consumeReconnect() {
    if (!pendingReconnect_) return false;
    pendingReconnect_ = false;
    return true;
  }

  bool consumeStatusRequest() {
    if (!pendingStatus_) return false;
    pendingStatus_ = false;
    return true;
  }

private:
  LedController& led_;
  SensorReader& sensor_;
  bool tileEnabled_ = true;
  bool pendingReset_ = false;
  bool pendingReconnect_ = false;
  bool pendingStatus_ = false;
};
