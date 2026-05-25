#pragma once

// Shutter Studio — ESP + server PC on SAME network (recommended: router WiFi "Rr")
// WARNING: Windows Mobile Hotspot often blocks ESP from reaching PC port 1883 — use "Rr" instead.
#define WIFI_SSID       "Rr"
#define WIFI_PASS       "Kk.12345"

// PC IP on that WiFi — from: http://localhost:4000/api/iot/network → recommendedMqttHost
// On "Rr" usually 192.168.1.x | On PC hotspot often fails even if 192.168.137.x
#define MQTT_HOST       "192.168.1.50"
#define MQTT_PORT       1883

// Unique per physical tile
#define TILE_ID         4

// Static IP: set to 1 only if you use router 192.168.1.x (same as MQTT_HOST)
// If MQTT fails but WiFi OK, use 0 (DHCP) first
#define USE_STATIC_IP   0
#define STATIC_IP       192, 168, 1, 104
#define STATIC_GW       192, 168, 1, 1
#define STATIC_SN       255, 255, 255, 0

// 74HC595 pins (your wiring)
#define PIN_SR_DATA     4
#define PIN_SR_LATCH    12
#define PIN_SR_CLOCK    14
#define PIN_SENSOR      5
