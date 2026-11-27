#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <math.h>
#include "../include/config.h"
#include "../include/sensors.h"

// Forward Declarations dari modul pendukung
void initPassHardware();
void setMotionDetected(bool motion);
uint8_t updatePassFSM();
float calculatePSI(float currentHR, float currentSkinTemp);
uint8_t evaluateRiskLevel(float psiScore, uint8_t spO2, uint8_t passState);

// ============================================================================
// FreeRTOS Queues & Global State
// ============================================================================
static QueueHandle_t telemetryQueue;

// Checksum XOR 8-bit
uint8_t calculateChecksum(const TelemetryPacket& packet) {
  const uint8_t* ptr = reinterpret_cast<const uint8_t*>(&packet);
  uint8_t xorSum = 0;
  for (size_t i = 0; i < sizeof(TelemetryPacket) - 1; ++i) {
    xorSum ^= ptr[i];
  }
  return xorSum;
}

// ============================================================================
// CORE 1: Sensor Sampling (100 Hz PPG + 10 Hz Env/IMU), PASS FSM & PSI Task
// ============================================================================
void vSensorTask(void* pvParameters) {
  TelemetryPacket packet;
  packet.nodeId = DEFAULT_NODE_ID;
  uint8_t cycleCount = 0;

  for (;;) {
    // 1. Sampling MAX30102 pada ~100 Hz (tiap 10 ms) agar deteksi puncak PPG akurat
    sampleMAX30102();

    // 2. Setiap 100 ms (10 Hz): baca Suhu & IMU, update FSM, hitung mPSI, update Queue
    cycleCount++;
    if (cycleCount >= 10) {
      cycleCount = 0;

      readEnvironmentAndMotion();
      VitalData vital = getVitalData();

      // Update status gerak IMU ke PASS FSM
      setMotionDetected(vital.isMoving);
      uint8_t passState = updatePassFSM();

      // Hitung mPSI & Evaluasi Risiko
      float hr = vital.bpm;
      float temp = vital.skinTemp;
      uint8_t spo2 = static_cast<uint8_t>(roundf(vital.spo2));

      float psi = calculatePSI(hr, temp);
      uint8_t risk = evaluateRiskLevel(psi, spo2, passState);

      // Susun Paket Telemetri 8-Byte
      packet.heartRate   = static_cast<uint8_t>(roundf(hr));
      packet.spO2        = spo2;
      packet.temperature = static_cast<int8_t>(roundf(temp));
      packet.respRate    = 0; // Belum ada sensor RR terpisah
      packet.passState   = passState;
      packet.riskLevel   = risk;
      packet.checksum    = calculateChecksum(packet);

      // Dorong ke FreeRTOS Queue (Non-Blocking Overwrite)
      xQueueOverwrite(telemetryQueue, &packet);
    }

    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

// ============================================================================
// CORE 0: LoRa Periodic Transmitter & Priority Preemption Task
// ============================================================================
void vLoRaTask(void* pvParameters) {
  TelemetryPacket currentPacket;
  TickType_t lastTxTick = xTaskGetTickCount();
  // Anti-collision jitter agar 2+ node yang menyala bersamaan tidak tabrakan berulang
  uint32_t jitterMs = esp_random() % 181;

  for (;;) {
    if (xQueuePeek(telemetryQueue, &currentPacket, 0) == pdTRUE) {
      bool isEmergency = (currentPacket.passState == 2 || currentPacket.passState == 3);
      uint32_t baseIntervalMs = isEmergency ? LORA_SOS_INTERVAL_MS : LORA_TX_INTERVAL_MS;
      TickType_t intervalTicks = pdMS_TO_TICKS(baseIntervalMs + jitterMs);
      TickType_t nowTick = xTaskGetTickCount();

      if ((nowTick - lastTxTick) >= intervalTicks) {
        lastTxTick = nowTick;
        jitterMs = isEmergency ? (esp_random() % 81) : (esp_random() % 181);

        LoRa.beginPacket();
        LoRa.write(reinterpret_cast<uint8_t*>(&currentPacket), sizeof(TelemetryPacket));
        LoRa.endPacket();

        Serial.printf("[LoRa TX] HR:%d SpO2:%d Temp:%d PASS:%d Risk:%d\n",
                      currentPacket.heartRate,
                      currentPacket.spO2,
                      currentPacket.temperature,
                      currentPacket.passState,
                      currentPacket.riskLevel);
      }
    }

    vTaskDelay(pdMS_TO_TICKS(20)); // Yielding CPU Core 0
  }
}

// ============================================================================
// Setup & Initialization
// ============================================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  // 1. Matikan Radio Wi-Fi & Bluetooth untuk Menghemat Baterai
  WiFi.mode(WIFI_OFF);
  btStop();

  // 2. Inisialisasi Hardware PASS & Buzzer lebih dulu agar PIN_SOS_BUTTON sudah INPUT_PULLUP saat debug boot
  initPassHardware();

  // 3. Inisialisasi Bus I2C & Sensor Fisik (MAX30102, MCP9808, BMI160/LSM6DS3)
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, I2C_FREQ_HZ);
  initSensors();

  // 4. Inisialisasi Modul LoRa Ra-02 (SX1278 433 MHz)
  SPI.begin(PIN_LORA_SCK, PIN_LORA_MISO, PIN_LORA_MOSI, PIN_LORA_SS);
  LoRa.setSPI(SPI);
  LoRa.setPins(PIN_LORA_SS, PIN_LORA_RST, PIN_LORA_DIO0);

  if (!LoRa.begin(LORA_FREQUENCY_HZ)) {
    Serial.printf("[LORA] FAIL! Cek SPI (SCK:%d MISO:%d MOSI:%d NSS:%d RST:%d DIO0:%d) & 3V3/GND.\n",
                  PIN_LORA_SCK, PIN_LORA_MISO, PIN_LORA_MOSI, PIN_LORA_SS, PIN_LORA_RST, PIN_LORA_DIO0);
    while (1) delay(1000);
  }
  Serial.println("[LORA] OK (Ra-02 433 MHz, SF7, BW125k, 17 dBm).");

  LoRa.setTxPower(LORA_TX_POWER_DBM);
  LoRa.setSpreadingFactor(LORA_SPREADING_FACTOR);
  LoRa.setSignalBandwidth(LORA_SIGNAL_BANDWIDTH);
  LoRa.setCodingRate4(LORA_CODING_RATE);
  LoRa.setSyncWord(LORA_SYNC_WORD);
  LoRa.enableCrc();

  Serial.println("[SCaDA] Node Wearable Siap (FreeRTOS + LoRa 433 MHz Active).");

  // 5. Inisialisasi FreeRTOS Queue (Kapasitas 1 Item / Overwrite)
  telemetryQueue = xQueueCreate(1, sizeof(TelemetryPacket));

  // 6. Spawn Asymmetric Dual-Core Tasks
  xTaskCreatePinnedToCore(
    vLoRaTask,
    "LoRaTask",
    4096,
    NULL,
    2, // Priority 2 (High)
    NULL,
    0  // CORE 0 (PRO_CPU)
  );

  xTaskCreatePinnedToCore(
    vSensorTask,
    "SensorTask",
    8192,
    NULL,
    1, // Priority 1
    NULL,
    1  // CORE 1 (APP_CPU)
  );
}

void loop() {
  vTaskDelete(NULL);
}
