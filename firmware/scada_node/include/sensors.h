#pragma once
#include <Arduino.h>

struct VitalData {
  float bpm;
  float spo2;
  float pi;
  float skinTemp;
  bool fingerDetected;
  bool signalQualityOk;
  bool isMoving;
};

void initSensors();
void sampleMAX30102();
void readEnvironmentAndMotion();
void printSensorDiagnostics();
VitalData getVitalData();
