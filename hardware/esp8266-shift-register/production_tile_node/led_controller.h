#pragma once
#include <Arduino.h>
#include "config.h"

enum class LedColor : uint8_t { White, Green, Red, Blue, Off };

class LedController {
public:
  void begin() {
    pinMode(PIN_SR_DATA, OUTPUT);
    pinMode(PIN_SR_LATCH, OUTPUT);
    pinMode(PIN_SR_CLOCK, OUTPUT);
    applyPattern(PATTERN_WHITE);
    current_ = LedColor::White;
    Serial.println(F("[LED] Controller ready"));
  }

  void setEnabled(bool on) {
    enabled_ = on;
    if (!on) applyPattern(PATTERN_WHITE);
    Serial.printf("[LED] enabled=%d\n", on);
  }

  bool isEnabled() const { return enabled_; }

  void setColor(LedColor c) {
    animation_ = false;
    current_ = c;
    if (!enabled_) return;
    switch (c) {
      case LedColor::Green: applyPattern(PATTERN_GREEN); break;
      case LedColor::Red:   applyPattern(PATTERN_RED); break;
      case LedColor::Blue:  applyPattern(PATTERN_BLUE); break;
      case LedColor::Off:   applyPattern(PATTERN_WHITE); break;
      default:              applyPattern(PATTERN_WHITE); break;
    }
    Serial.printf("[LED] color=%d\n", (int)c);
  }

  static bool ieq(const char* a, const char* b) {
    if (!a || !b) return false;
    while (*a && *b) {
      char ca = *a >= 'A' && *a <= 'Z' ? *a + 32 : *a;
      char cb = *b >= 'A' && *b <= 'Z' ? *b + 32 : *b;
      if (ca != cb) return false;
      a++; b++;
    }
    return *a == *b;
  }

  void setColorByName(const char* name) {
    if (!name) return;
    if (ieq(name, "green"))  setColor(LedColor::Green);
    else if (ieq(name, "red"))   setColor(LedColor::Red);
    else if (ieq(name, "blue"))  setColor(LedColor::Blue);
    else if (ieq(name, "white")) setColor(LedColor::White);
    else if (ieq(name, "off"))   setColor(LedColor::Off);
    else setColor(LedColor::White);
  }

  /** Parse #RRGGBB — maps to nearest relay color */
  void setHexColor(const char* hex) {
    if (!hex || hex[0] != '#') { setColor(LedColor::White); return; }
    long v = strtol(hex + 1, nullptr, 16);
    int r = (v >> 16) & 0xFF;
    int g = (v >> 8) & 0xFF;
    int b = v & 0xFF;
    if (g > r && g > b) setColor(LedColor::Green);
    else if (r > g && r > b) setColor(LedColor::Red);
    else if (b > r && b > g) setColor(LedColor::Blue);
    else setColor(LedColor::White);
  }

  void startAnimation() {
    animation_ = true;
    animPhase_ = false;
    lastAnimMs_ = millis();
    Serial.println(F("[LED] animation ON"));
  }

  void stopAnimation() {
    animation_ = false;
    setColor(LedColor::White);
    Serial.println(F("[LED] animation OFF"));
  }

  void tick(unsigned long now) {
    if (!animation_ || !enabled_) return;
    if (now - lastAnimMs_ < ANIMATION_TICK_MS) return;
    lastAnimMs_ = now;
    animPhase_ = !animPhase_;
    applyPattern(animPhase_ ? PATTERN_GREEN : PATTERN_WHITE);
  }

  LedColor currentColor() const { return current_; }
  const char* currentColorName() const {
    switch (current_) {
      case LedColor::Green: return "green";
      case LedColor::Red:   return "red";
      case LedColor::Blue:  return "blue";
      case LedColor::Off:   return "off";
      default:              return "white";
    }
  }

private:
  bool enabled_ = true;
  bool animation_ = false;
  bool animPhase_ = false;
  unsigned long lastAnimMs_ = 0;
  LedColor current_ = LedColor::White;

  void applyPattern(byte pattern) {
    digitalWrite(PIN_SR_LATCH, LOW);
    shiftOut(PIN_SR_DATA, PIN_SR_CLOCK, MSBFIRST, pattern);
    digitalWrite(PIN_SR_LATCH, HIGH);
  }
};
