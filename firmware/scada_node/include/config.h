#pragma once
#include <Arduino.h>

// ============================================================================
// SCaDA Node Configuration & Pinout Definitions (ESP32 DevKit V1 30-Pin)
// ============================================================================

// 1. I2C Bus Configuration (Shared for MAX30102, MCP9808/MAX30205, BMI160/LSM6DS3)
#define PIN_I2C_SDA           21
#define PIN_I2C_SCL           22
#define I2C_FREQ_HZ           400000 // 400 kHz Fast-Mode I2C

// I2C Addresses
#define I2C_ADDR_MAX30102     0x57
#define I2C_ADDR_MCP9808_MIN  0x18
#define I2C_ADDR_MCP9808_MAX  0x1F
#define I2C_ADDR_MAX30205     0x48
#define I2C_ADDR_BMI160       0x68
#define I2C_ADDR_LSM6DS3      0x6A

// Perfusion Index Gatekeeper Threshold (%)
#define MIN_PERFUSION_INDEX   0.4f

// 2. Hardware Interrupts & Inputs
#define PIN_BMI160_INT1       4   // Opsional Hardware No-Motion Interrupt
#define PIN_SOS_BUTTON        27  // Waterproof Push Button (Pull-Up active)

// 3. Actuators & Outputs
#define PIN_BUZZER_PWM        25  // LEDC PWM channel for Pre-Alarm & Siren
#define PIN_STROBE_LED        26  // Visual Distress Strobe LED

#define BUZZER_LEDC_CHANNEL   0
#define BUZZER_LEDC_FREQ      2700 // Resonant freq piezo ~2.7 kHz
#define BUZZER_LEDC_RES       8    // 8-bit resolution (0-255)

// 4. LoRa Ra-02 (SX1278 433 MHz) SPI Configuration
#define PIN_LORA_SCK          18
#define PIN_LORA_MISO         19
#define PIN_LORA_MOSI         23
#define PIN_LORA_SS           5
#define PIN_LORA_RST          14
#define PIN_LORA_DIO0         2

#define LORA_FREQUENCY_HZ     433E6 // 433 MHz (Ra-02 SX1278)
#define LORA_SPREADING_FACTOR 7     // SF7
#define LORA_SIGNAL_BANDWIDTH 125E3 // 125 kHz
#define LORA_CODING_RATE      5     // 4/5
#define LORA_SYNC_WORD        0x12  // Private Sync Word
#define LORA_TX_POWER_DBM     17    // 17 dBm (~50 mW)

#define LORA_TX_INTERVAL_MS   1500  // Interval kirim periodik normal (1.5 detik)
#define LORA_SOS_INTERVAL_MS  500   // Interval kirim cepat saat darurat SOS (0.5 detik)

// 5. PASS (Personal Alert Safety System) Timing (NFPA 1982)
#define PASS_PRE_ALARM_MS     15000 // 15 seconds no motion
#define PASS_FULL_ALARM_MS    30000 // 30 seconds no motion

// 6. Node ID & Debug Configuration
#define DEFAULT_NODE_ID       1
#define DEBUG_SENSORS         1    // 1 = tampilkan ringkasan debug semua sensor tiap 5 detik
#define DEBUG_INTERVAL_MS     5000

// 7. Compact 8-Byte Telemetry Data Structure
#pragma pack(push, 1)
struct TelemetryPacket {
  uint8_t nodeId;       // 1 Byte: Unique Worker ID
  uint8_t heartRate;    // 1 Byte: Heart Rate in BPM (0 - 240)
  uint8_t spO2;         // 1 Byte: SpO2 in % (0 - 100)
  int8_t  temperature;  // 1 Byte: Skin Temp in Celsius (-10 to +80)
  uint8_t respRate;     // 1 Byte: Estimated Respiration Rate (0 - 60 BPM)
  uint8_t passState;    // 1 Byte: 0=Normal, 1=PreAlarm, 2=FullDistress, 3=ManualSOS
  uint8_t riskLevel;    // 1 Byte: 0=Safe (Green), 1=Warning (Yellow), 2=Danger (Red)
  uint8_t checksum;     // 1 Byte: Simple XOR checksum
};
#pragma pack(pop)
