import * as ScadaMlNamespace from '@shared-ml/ml_engine.js';
import type { ScadaMlApi, ModelWeights } from '@shared-ml/ml_engine.js';
import modelWeightsJson from '@shared-ml/model_weights.json';
import type {
  AiBaselineState,
  AiLabel,
  AiPrediction,
  AiTrajectoryStatus,
  HistoryPoint,
} from '../types/telemetry';

export const AI_MIN_SAMPLES = 10;
export const AI_BASELINE_MAX_SAMPLES = 20;

function resolveScadaMl(): ScadaMlApi | null {
  const ns = ScadaMlNamespace as unknown as {
    default?: ScadaMlApi;
    extractWindowFeatures?: ScadaMlApi['extractWindowFeatures'];
  };
  if (ns.default && typeof ns.default.extractWindowFeatures === 'function') {
    return ns.default;
  }
  if (typeof ns.extractWindowFeatures === 'function') {
    return ns as unknown as ScadaMlApi;
  }
  const globalApi = (globalThis as unknown as { ScadaML?: ScadaMlApi }).ScadaML;
  if (globalApi && typeof globalApi.extractWindowFeatures === 'function') {
    return globalApi;
  }
  return null;
}

export const MODEL_WEIGHTS: ModelWeights = modelWeightsJson as ModelWeights;

export function getScadaMlApi(): ScadaMlApi | null {
  return resolveScadaMl();
}

export function createInitialBaseline(): AiBaselineState {
  return {
    hrSamples: [],
    tempSamples: [],
    baseHr: null,
    baseTemp: null,
    maxSamples: AI_BASELINE_MAX_SAMPLES,
  };
}

export function appendBaselineSample(
  baseline: AiBaselineState,
  hr: number,
  temp: number,
): AiBaselineState {
  const ml = resolveScadaMl();
  if (!ml || baseline.hrSamples.length >= baseline.maxSamples) {
    return baseline;
  }

  if (hr < 35 || hr > 220 || temp < 25 || temp > 45) {
    return baseline;
  }

  const hrSamples = [...baseline.hrSamples, hr];
  const tempSamples = [...baseline.tempSamples, temp];

  return {
    ...baseline,
    hrSamples,
    tempSamples,
    baseHr: ml.computeMedian(hrSamples),
    baseTemp: ml.computeMedian(tempSamples),
  };
}

export function evaluateAiTrajectory(
  history: HistoryPoint[],
  baseline: AiBaselineState,
): AiTrajectoryStatus {
  if (history.length === 0) {
    return { phase: 'IDLE' };
  }
  if (history.length < AI_MIN_SAMPLES) {
    return { phase: 'CALIBRATING', samples: history.length, required: AI_MIN_SAMPLES };
  }

  const ml = resolveScadaMl();
  if (!ml || !MODEL_WEIGHTS) {
    return { phase: 'UNAVAILABLE' };
  }

  const features = ml.extractWindowFeatures(history, baseline.baseHr, baseline.baseTemp);
  if (!features) {
    return { phase: 'UNAVAILABLE' };
  }

  const pred = ml.predictFatigueMLP(features, MODEL_WEIGHTS);
  if (!pred) {
    return { phase: 'UNAVAILABLE' };
  }

  return {
    phase: 'READY',
    prediction: {
      classId: pred.classId,
      label: pred.label as AiLabel,
      confidence: pred.confidence,
      probs: pred.probs,
    },
  };
}

export function predictFromFeatures(features: number[]): AiPrediction | null {
  const ml = resolveScadaMl();
  if (!ml) return null;
  const pred = ml.predictFatigueMLP(features, MODEL_WEIGHTS);
  if (!pred) return null;
  return {
    classId: pred.classId,
    label: pred.label as AiLabel,
    confidence: pred.confidence,
    probs: pred.probs,
  };
}
