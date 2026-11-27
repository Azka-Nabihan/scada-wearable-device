#include <Wire.h>
#include <math.h>
#include "../include/config.h"
#include "../include/sensors.h"

// ============================================================================
// SCaDA Multi-Sensor I2C Drivers (MAX30102 + MCP9808/MAX30205 + BMI160/LSM6DS3)
// ============================================================================

static uint8_t mcpAddr = 0;
static uint8_t imuAddr = 0;
static uint8_t imuType = 0; // 1 = BMI160, 2 = LSM6DS3

static bool max30102Ok = false;
static bool mcp9808Ok  = false;
static bool imuOk      = false;

// --- MAX30102 & PI Gatekeeper State ---
static float bpmVal          = 0.0f;
static float spo2Val         = 0.0f;
static float piVal           = 0.0f;
static uint32_t lastIr       = 0;
static bool fingerDetected   = false;
static bool signalQualityOk  = false;

static float dcIr = 0.0f, dcRed = 0.0f;
static float prevAcIr = 0.0f;
static float maxAcIr = -99999.0f, minAcIr = 99999.0f;
static float maxAcRed = -99999.0f, minAcRed = 99999.0f;
static bool peakRegistered = false;
static unsigned long lastBeatTime = 0;

static const byte RATE_SIZE = 12;
static float rates[RATE_SIZE] = {0};
static byte rateSpot = 0;
static byte rateCount = 0;

// --- Temperature & Motion State ---
static float skinTemp        = 0.0f;
static float lastGyroRate    = 0.0f;
static float lastAccelMag    = 0.0f;
static bool isMoving         = true;
static unsigned long lastRescanTime = 0;

static void writeI2C(uint8_t devAddr, uint8_t regAddr, uint8_t val) {
  Wire.beginTransmission(devAddr);
  Wire.write(regAddr);
  Wire.write(val);
  Wire.endTransmission();
}

static bool initMAX30102() {
  Wire.beginTransmission(I2C_ADDR_MAX30102);
  if (Wire.endTransmission() != 0) {
    max30102Ok = false;
    lastIr = 0;
    return false;
  }

  writeI2C(I2C_ADDR_MAX30102, 0x09, 0x40); // Reset chip
  delay(50);
  writeI2C(I2C_ADDR_MAX30102, 0x04, 0x00); // FIFO Write Pointer = 0
  writeI2C(I2C_ADDR_MAX30102, 0x05, 0x00); // Overflow Counter = 0
  writeI2C(I2C_ADDR_MAX30102, 0x06, 0x00); // FIFO Read Pointer = 0
  writeI2C(I2C_ADDR_MAX30102, 0x08, 0x4F); // Sample averaging 4
  writeI2C(I2C_ADDR_MAX30102, 0x09, 0x03); // SpO2 mode (Red + IR)
  writeI2C(I2C_ADDR_MAX30102, 0x0A, 0x27); // 4096 ADC, 100 Hz, 411us
  writeI2C(I2C_ADDR_MAX30102, 0x0C, 0x24); // Red LED ~7.2 mA
  writeI2C(I2C_ADDR_MAX30102, 0x0D, 0x24); // IR LED ~7.2 mA

  max30102Ok = true;
  return true;
}

static bool scanAndInitMCP9808() {
  for (uint8_t addr = I2C_ADDR_MCP9808_MIN; addr <= I2C_ADDR_MCP9808_MAX; addr++) {
    Wire.beginTransmission(addr);
    Wire.write(0x06); // Manufacturer ID
    if (Wire.endTransmission() == 0) {
      Wire.requestFrom(addr, (uint8_t)2);
      if (Wire.available() >= 2) {
        uint16_t mfgId = (Wire.read() << 8) | Wire.read();
        if (mfgId == 0x0054) {
          mcpAddr = addr;
          mcp9808Ok = true;
          return true;
        }
      }
    }
  }

  // Fallback: MAX30205 (0x48)
  Wire.beginTransmission(I2C_ADDR_MAX30205);
  if (Wire.endTransmission() == 0) {
    mcpAddr = I2C_ADDR_MAX30205;
    mcp9808Ok = true;
    return true;
  }

  mcpAddr = 0;
  mcp9808Ok = false;
  return false;
}

static bool scanAndInitIMU() {
  // 1. BMI160 (0x68 - 0x69)
  for (uint8_t addr = I2C_ADDR_BMI160; addr <= 0x69; addr++) {
    Wire.beginTransmission(addr);
    Wire.write(0x00); // CHIP_ID
    if (Wire.endTransmission() == 0) {
      Wire.requestFrom(addr, (uint8_t)1);
      uint8_t id = Wire.available() ? Wire.read() : 0;
      if (id == 0xD1) {
        imuAddr = addr;
        imuType = 1;
        writeI2C(addr, 0x7E, 0x11); // Accel Normal Mode
        delay(50);
        writeI2C(addr, 0x7E, 0x15); // Gyro Normal Mode
        delay(50);
        writeI2C(addr, 0x41, 0x03); // Range Accel +-2g
        writeI2C(addr, 0x43, 0x00); // Range Gyro +-2000 dps
        imuOk = true;
        return true;
      }
    }
  }

  // 2. LSM6DS3 (0x6A - 0x6B)
  for (uint8_t addr = I2C_ADDR_LSM6DS3; addr <= 0x6B; addr++) {
    Wire.beginTransmission(addr);
    Wire.write(0x0F); // WHO_AM_I
    if (Wire.endTransmission() == 0) {
      Wire.requestFrom(addr, (uint8_t)1);
      uint8_t id = Wire.available() ? Wire.read() : 0;
      if (id == 0x69 || id == 0x6A || id == 0x6C) {
        imuAddr = addr;
        imuType = 2;
        writeI2C(addr, 0x10, 0x40); // Accel 104 Hz, +-2g
        writeI2C(addr, 0x11, 0x4C); // Gyro 104 Hz, 2000 dps
        imuOk = true;
        return true;
      }
    }
  }

  imuAddr = 0;
  imuType = 0;
  imuOk = false;
  return false;
}

static void printI2CScanLine() {
  uint8_t count = 0;
  char buf[96];
  size_t pos = 0;
  for (uint8_t addr = 0x08; addr <= 0x77; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      count++;
      if (pos + 6 < sizeof(buf)) {
        pos += snprintf(buf + pos, sizeof(buf) - pos, "0x%02X ", addr);
      }
    }
  }
  if (count == 0) {
    Serial.printf("  I2C Bus  : KOSONG! (cek SDA=GPIO%d, SCL=GPIO%d, 3V3, GND)\n",
                  PIN_I2C_SDA, PIN_I2C_SCL);
  } else {
    Serial.printf("  I2C Bus  : %u device ditemukan -> %s\n", count, buf);
  }
}

void printSensorDiagnostics() {
  Serial.println("---------- [DEBUG SENSOR SCaDA NODE] ----------");

  // Scan I2C penuh bila ada sensor yang belum terdeteksi agar alamat asli langsung terlihat
  if (!max30102Ok || !mcp9808Ok || !imuOk) {
    printI2CScanLine();
  }

  // 1. MAX30102
  if (max30102Ok) {
    Serial.printf("  MAX30102 : OK @0x%02X | IR=%lu Jari=%s PI=%.2f%% HR=%.0f SpO2=%.0f%%\n",
                  I2C_ADDR_MAX30102,
                  (unsigned long)lastIr,
                  fingerDetected ? "YA" : "TIDAK",
                  piVal,
                  bpmVal,
                  spo2Val);
  } else {
    Serial.println("  MAX30102 : FAIL (tidak merespons di 0x57)");
  }

  // 2. Suhu (MCP9808 / MAX30205)
  if (mcp9808Ok) {
    const char* tempName = (mcpAddr == I2C_ADDR_MAX30205) ? "MAX30205" : "MCP9808";
    Serial.printf("  SUHU     : OK (%s @0x%02X) | Temp=%.2f C\n", tempName, mcpAddr, skinTemp);
  } else {
    Serial.println("  SUHU     : FAIL (tidak ada MCP9808 0x18-0x1F / MAX30205 0x48)");
  }

  // 3. IMU (BMI160 / LSM6DS3)
  if (imuOk) {
    const char* imuName = (imuType == 1) ? "BMI160" : "LSM6DS3";
    Serial.printf("  IMU      : OK (%s @0x%02X) | Gyro=%.1fdps Acc=%.2fg Gerak=%s\n",
                  imuName,
                  imuAddr,
                  lastGyroRate,
                  lastAccelMag,
                  isMoving ? "YA" : "TIDAK");
  } else {
    Serial.println("  IMU      : FAIL (tidak ada BMI160 0x68-69 / LSM6DS3 0x6A-6B; cek CS->3V3)");
  }

  // 4. Tombol SOS fisik
  bool sosPressed = (digitalRead(PIN_SOS_BUTTON) == LOW);
  Serial.printf("  SOS BTN  : %s (GPIO%d=%s)\n",
                sosPressed ? "DITEKAN!" : "IDLE",
                PIN_SOS_BUTTON,
                sosPressed ? "LOW" : "HIGH");

  Serial.println("-----------------------------------------------");
}

void initSensors() {
  initMAX30102();
  scanAndInitMCP9808();
  scanAndInitIMU();
#if DEBUG_SENSORS
  printSensorDiagnostics();
#endif
}

void sampleMAX30102() {
  if (!max30102Ok) return;

  Wire.beginTransmission(I2C_ADDR_MAX30102);
  Wire.write(0x07);
  if (Wire.endTransmission(false) != 0) {
    max30102Ok = false;
    lastIr = 0;
    fingerDetected = false;
    signalQualityOk = false;
    bpmVal = 0.0f;
    spo2Val = 0.0f;
    piVal = 0.0f;
    return;
  }

  Wire.requestFrom((uint8_t)I2C_ADDR_MAX30102, (uint8_t)6);
  if (Wire.available() < 6) return;

  uint32_t red = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  uint32_t ir  = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  red &= 0x03FFFF;
  ir  &= 0x03FFFF;
  lastIr = ir;

  if (ir < 50000) {
    fingerDetected = false;
    signalQualityOk = false;
    piVal = 0.0f;
    bpmVal = 0.0f;
    spo2Val = 0.0f;
    dcIr = 0.0f;
    dcRed = 0.0f;
    prevAcIr = 0.0f;
    peakRegistered = false;
    rateCount = 0;
    rateSpot = 0;
    return;
  }

  fingerDetected = true;

  const float alpha = 0.95f;
  if (dcIr == 0.0f) {
    dcIr = ir;
    dcRed = red;
  } else {
    dcIr = alpha * dcIr + (1.0f - alpha) * ir;
    dcRed = alpha * dcRed + (1.0f - alpha) * red;
  }

  float acIr = ir - dcIr;
  float acRed = red - dcRed;

  if (acIr > maxAcIr)   maxAcIr = acIr;
  if (acIr < minAcIr)   minAcIr = acIr;
  if (acRed > maxAcRed) maxAcRed = acRed;
  if (acRed < minAcRed) minAcRed = acRed;

  if (prevAcIr > 85.0f && acIr < prevAcIr && !peakRegistered) {
    unsigned long now = millis();
    if (lastBeatTime == 0 || (now - lastBeatTime) >= 2200) {
      lastBeatTime = now;
    } else {
      unsigned long dt = now - lastBeatTime;
      if (dt >= 650 && dt <= 1400) {
        float instantBpm = 60000.0f / (float)dt;
        float vppIr = maxAcIr - minAcIr;
        float vppRed = maxAcRed - minAcRed;

        piVal = (dcIr > 1000.0f) ? ((vppIr / dcIr) * 100.0f) : 0.0f;

        if (piVal >= MIN_PERFUSION_INDEX && vppIr > 20.0f && dcRed > 1000.0f) {
          signalQualityOk = true;

          rates[rateSpot++] = instantBpm;
          rateSpot %= RATE_SIZE;
          if (rateCount < RATE_SIZE) rateCount++;

          float sum = 0.0f;
          for (byte i = 0; i < rateCount; i++) sum += rates[i];
          bpmVal = sum / (float)rateCount;

          lastBeatTime = now;

          float r = (vppRed / dcRed) / (vppIr / dcIr);
          float calcSpo2 = 104.0f - 7.5f * r;
          if (calcSpo2 > 99.0f) calcSpo2 = 99.0f;
          if (calcSpo2 < 80.0f) calcSpo2 = 80.0f;

          spo2Val = (spo2Val == 0.0f) ? calcSpo2 : (0.85f * spo2Val + 0.15f * calcSpo2);
        } else {
          signalQualityOk = false;
        }

        maxAcIr = -99999.0f; minAcIr = 99999.0f;
        maxAcRed = -99999.0f; minAcRed = 99999.0f;
      }
    }
    peakRegistered = true;
  } else if (acIr < 15.0f) {
    peakRegistered = false;
  }

  prevAcIr = acIr;
}

static void readTemperature() {
  if (!mcp9808Ok || mcpAddr == 0) return;

  if (mcpAddr == I2C_ADDR_MAX30205) {
    Wire.beginTransmission(I2C_ADDR_MAX30205);
    Wire.write(0x00);
    if (Wire.endTransmission() != 0) { mcp9808Ok = false; skinTemp = 0.0f; return; }
    Wire.requestFrom((uint8_t)I2C_ADDR_MAX30205, (uint8_t)2);
    if (Wire.available() >= 2) {
      int16_t raw = (Wire.read() << 8) | Wire.read();
      skinTemp = raw * 0.00390625f;
    }
  } else {
    Wire.beginTransmission(mcpAddr);
    Wire.write(0x05);
    if (Wire.endTransmission() != 0) { mcp9808Ok = false; skinTemp = 0.0f; return; }
    Wire.requestFrom(mcpAddr, (uint8_t)2);
    if (Wire.available() < 2) return;

    uint8_t upper = Wire.read() & 0x1F;
    uint8_t lower = Wire.read();
    if ((upper & 0x10) == 0x10) {
      upper &= 0x0F;
      skinTemp = 256.0f - ((upper * 16.0f) + (lower / 16.0f));
    } else {
      skinTemp = (upper * 16.0f) + (lower / 16.0f);
    }
  }
}

static void readIMU() {
  if (!imuOk || imuAddr == 0) return;

  int16_t rawGx = 0, rawGy = 0, rawGz = 0;
  int16_t rawAx = 0, rawAy = 0, rawAz = 0;
  float gx = 0.0f, gy = 0.0f, gz = 0.0f;
  float ax = 0.0f, ay = 0.0f, az = 1.0f;

  uint8_t startReg = (imuType == 1) ? 0x0C : 0x22;
  Wire.beginTransmission(imuAddr);
  Wire.write(startReg);
  if (Wire.endTransmission(false) != 0) {
    imuOk = false;
    lastGyroRate = 0.0f;
    lastAccelMag = 0.0f;
    return;
  }

  Wire.requestFrom(imuAddr, (uint8_t)12);
  if (Wire.available() < 12) return;

  rawGx = Wire.read() | (Wire.read() << 8);
  rawGy = Wire.read() | (Wire.read() << 8);
  rawGz = Wire.read() | (Wire.read() << 8);
  rawAx = Wire.read() | (Wire.read() << 8);
  rawAy = Wire.read() | (Wire.read() << 8);
  rawAz = Wire.read() | (Wire.read() << 8);

  if (imuType == 1) {
    // BMI160
    gx = rawGx / 16.4f;
    gy = rawGy / 16.4f;
    gz = rawGz / 16.4f;
    ax = rawAx / 16384.0f;
    ay = rawAy / 16384.0f;
    az = rawAz / 16384.0f;
  } else {
    // LSM6DS3
    gx = rawGx * 0.070f;
    gy = rawGy * 0.070f;
    gz = rawGz * 0.070f;
    ax = rawAx * 0.000061f;
    ay = rawAy * 0.000061f;
    az = rawAz * 0.000061f;
  }

  float gyroRate = sqrtf(gx * gx + gy * gy + gz * gz);
  float accelMag = sqrtf(ax * ax + ay * ay + az * az);
  lastGyroRate = gyroRate;
  lastAccelMag = accelMag;
  isMoving = (gyroRate > 10.0f) || (fabsf(accelMag - 1.0f) > 0.15f);
}

void readEnvironmentAndMotion() {
  unsigned long now = millis();
  bool shouldPrintDiag = false;
  if (now - lastRescanTime >= DEBUG_INTERVAL_MS) {
    lastRescanTime = now;
    if (!max30102Ok) initMAX30102();
    if (!mcp9808Ok)  scanAndInitMCP9808();
    if (!imuOk)      scanAndInitIMU();
    shouldPrintDiag = true;
  }

  readTemperature();
  readIMU();

#if DEBUG_SENSORS
  if (shouldPrintDiag) {
    printSensorDiagnostics();
  }
#endif
}

VitalData getVitalData() {
  VitalData d;
  d.bpm = bpmVal;
  d.spo2 = spo2Val;
  d.pi = piVal;
  d.skinTemp = skinTemp;
  d.fingerDetected = fingerDetected;
  d.signalQualityOk = signalQualityOk;
  d.isMoving = isMoving;
  return d;
}
