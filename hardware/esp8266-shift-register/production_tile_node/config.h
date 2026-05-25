#pragma once

// =============================================================================
// Shutter Studio — Production Tile Node Configuration
// Copy this folder to Arduino IDE and set TILE_ID + network for each device.
// =============================================================================

#define FIRMWARE_VERSION "2.0.0-prod"
#define DEVICE_NAME    "shutter-tile"

// --- Unique tile identity (change per physical tile) ---
#define TILE_ID           2
#define HARDWARE_ID       "tile-2"   // Used for shutter/prod/tiles/{id}/heartbeat

// --- WiFi ---
#define WIFI_SSID         "Rr"
#define WIFI_PASS         "Kk.12345"

// --- MQTT broker (Shutter Studio server LAN IP) ---
#define MQTT_HOST         "192.168.1.50"
#define MQTT_PORT         1883
#define MQTT_USER         ""       // Optional
#define MQTT_PASS         ""
#define MQTT_ENV          "prod"

// --- Timing (non-blocking, millis) ---
#define HEARTBEAT_INTERVAL_MS    3000
#define STATE_PUBLISH_INTERVAL_MS 5000
#define WIFI_RECONNECT_MS        5000
#define MQTT_RECONNECT_MS        3000
#define SENSOR_DEBOUNCE_MS       80
#define HIT_COOLDOWN_MS          1500
#define ANIMATION_TICK_MS        180

// --- 74HC595 shift register (ESP8266 pins from original firmware) ---
#define PIN_SR_DATA   4   // D2
#define PIN_SR_LATCH  12  // D6
#define PIN_SR_CLOCK  14  // D5
#define PIN_SENSOR    5   // D1, INPUT_PULLUP, LOW = pressed

// Active-low relay bit patterns
#define PATTERN_WHITE 0b11111111
#define PATTERN_GREEN 0b11111010
#define PATTERN_RED   0b11111001
#define PATTERN_BLUE  0b11111000  // Adjust if your wiring differs
