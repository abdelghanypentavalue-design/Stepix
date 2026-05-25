#pragma once
#include <Arduino.h>
#include "config.h"

struct SensorState {
  bool occupied = false;
  bool triggered = false;
  bool error = false;
  int baseline = HIGH;
};

class SensorReader {
public:
  void begin() {
    pinMode(PIN_SENSOR, INPUT_PULLUP);
    baseline_ = digitalRead(PIN_SENSOR);
    lastStable_ = baseline_;
    Serial.println(F("[SENSOR] Reader ready"));
  }

  void calibrate() {
    baseline_ = digitalRead(PIN_SENSOR);
    lastStable_ = baseline_;
    error_ = false;
    Serial.printf("[SENSOR] calibrated baseline=%d\n", baseline_);
  }

  /** Non-blocking debounce; call every loop */
  void tick(unsigned long now) {
    int raw = digitalRead(PIN_SENSOR);
    if (raw != pendingReading_) {
      pendingReading_ = raw;
      lastChangeMs_ = now;
    }
    if (now - lastChangeMs_ < SENSOR_DEBOUNCE_MS) return;

    if (raw != lastStable_) {
      lastStable_ = raw;
      bool pressed = (lastStable_ == LOW);
      state_.occupied = pressed;
      if (pressed && !wasPressed_) {
        state_.triggered = true;
        edgeHit_ = true;
      } else if (!pressed) {
        state_.triggered = false;
        wasPressed_ = false;
      }
      if (pressed) wasPressed_ = true;
    }
  }

  bool consumeHitEdge() {
    if (!edgeHit_) return false;
    edgeHit_ = false;
    return true;
  }

  const SensorState& state() const { return state_; }
  bool hasError() const { return error_; }

  void setError(bool e) {
    error_ = e;
    state_.error = e;
  }

private:
  SensorState state_;
  int baseline_ = HIGH;
  int lastStable_ = HIGH;
  int pendingReading_ = HIGH;
  bool wasPressed_ = false;
  bool edgeHit_ = false;
  bool error_ = false;
  unsigned long lastChangeMs_ = 0;
};
