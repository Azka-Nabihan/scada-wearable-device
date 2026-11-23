/**
 * SCaDA AI Layer 2 — Offline MLP Inference & Sliding-Window Feature Engine
 * Pure zero-dependency JavaScript (runs identically in Browser and Node.js).
 * Matches ml/train_fatigue_mlp.py (Hongn et al., 2025; Moran et al., 1998).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ScadaML = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function computeMean(arr) {
    if (!arr || arr.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    return sum / arr.length;
  }

  function computeStd(arr, meanVal) {
    if (!arr || arr.length === 0) return 0;
    const m = meanVal !== undefined ? meanVal : computeMean(arr);
    let sq = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - m;
      sq += d * d;
    }
    return Math.sqrt(sq / arr.length);
  }

  function computeMedian(arr) {
    if (!arr || arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  function computePercentile(arr, p) {
    if (!arr || arr.length === 0) return 0;
    if (arr.length === 1) return arr[0];
    const sorted = [...arr].sort((a, b) => a - b);
    const pos = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const frac = pos - lo;
    return sorted[lo] * (1 - frac) + sorted[hi] * frac;
  }

  function computeLinearSlopePerMin(values, timestampsMs) {
    const n = values.length;
    if (n < 2) return 0;

    const x = new Array(n);
    const t0 = timestampsMs && timestampsMs.length === n ? timestampsMs[0] : null;
    for (let i = 0; i < n; i++) {
      x[i] = t0 !== null ? (timestampsMs[i] - t0) / 60000.0 : i / 60.0;
    }

    const xMean = computeMean(x);
    const yMean = computeMean(values);
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - xMean;
      num += dx * (values[i] - yMean);
      den += dx * dx;
    }
    return den > 1e-12 ? num / den : 0;
  }

  /**
   * Extract 11 features from history window:
   * [{ hr, temp, psi, tsMs }, ...]
   * Order matches model_weights.json feature_names:
   *   [hr_mean, hr_slope, hr_std, hr_ratio_up, hr_ratio_down,
   *    temp_mean, temp_slope, psi_mean, psi_slope, delta_hr_base, delta_temp_base]
   */
  function extractWindowFeatures(historyPoints, baseHr, baseTemp) {
    if (!Array.isArray(historyPoints) || historyPoints.length < 2) {
      return null;
    }

    // Keep points within latest 60 seconds (or all points if timestamps absent)
    const lastTs = historyPoints[historyPoints.length - 1].tsMs;
    const windowPts = typeof lastTs === 'number'
      ? historyPoints.filter(pt => typeof pt.tsMs !== 'number' || (lastTs - pt.tsMs) <= 60000)
      : historyPoints;

    const pts = windowPts.length >= 2 ? windowPts : historyPoints;
    const hrs = pts.map(p => Number(p.hr) || 0);
    const temps = pts.map(p => Number(p.temp) || 0);
    const psis = pts.map(p => Number(p.psi) || 0);
    const tsMs = pts.every(p => typeof p.tsMs === 'number') ? pts.map(p => p.tsMs) : null;

    // Smooth discrete uint8_t HR over ~6 samples (~9-10s, matching Empatica E4 HR.csv averaging)
    // before computing first-order derivative percentiles (hr_ratio_up / hr_ratio_down).
    const smoothK = 6;
    const smoothHrs = new Array(hrs.length);
    for (let i = 0; i < hrs.length; i++) {
      const startIdx = Math.max(0, i - smoothK + 1);
      let sum = 0;
      for (let j = startIdx; j <= i; j++) sum += hrs[j];
      smoothHrs[i] = sum / (i - startIdx + 1);
    }

    const dhr = [];
    for (let i = 1; i < smoothHrs.length; i++) {
      const dtSec = tsMs ? Math.max(0.5, (tsMs[i] - tsMs[i - 1]) / 1000.0) : 1.0;
      dhr.push((smoothHrs[i] - smoothHrs[i - 1]) / dtSec);
    }

    const hrMean = computeMean(hrs);
    const tempMean = computeMean(temps);
    const refHr = typeof baseHr === 'number' && !Number.isNaN(baseHr) ? baseHr : hrs[0];
    const refTemp = typeof baseTemp === 'number' && !Number.isNaN(baseTemp) ? baseTemp : temps[0];

    return [
      hrMean,
      computeLinearSlopePerMin(hrs, tsMs),
      computeStd(hrs, hrMean),
      computePercentile(dhr, 95),
      computePercentile(dhr, 5),
      tempMean,
      computeLinearSlopePerMin(temps, tsMs),
      computeMean(psis),
      computeLinearSlopePerMin(psis, tsMs),
      hrMean - refHr,
      tempMean - refTemp
    ];
  }

  /**
   * Execute StandardScaler + 3-layer MLP forward pass (ReLU + Softmax).
   */
  function predictFatigueMLP(features, modelWeights) {
    if (!modelWeights || !Array.isArray(modelWeights.layers) || !Array.isArray(features)) {
      return null;
    }

    const mean = modelWeights.scaler_mean;
    const std = modelWeights.scaler_std;
    if (features.length !== mean.length || features.length !== std.length) {
      throw new Error(`Feature dimension mismatch: got ${features.length}, expected ${mean.length}`);
    }

    let act = new Array(features.length);
    for (let i = 0; i < features.length; i++) {
      const s = std[i] > 1e-12 ? std[i] : 1.0;
      act[i] = (features[i] - mean[i]) / s;
    }

    for (let l = 0; l < modelWeights.layers.length; l++) {
      const layer = modelWeights.layers[l];
      const W = layer.weights; // [in_dim][out_dim]
      const b = layer.biases;  // [out_dim]
      const outDim = b.length;
      const z = new Array(outDim);

      for (let j = 0; j < outDim; j++) {
        let sum = b[j];
        for (let i = 0; i < act.length; i++) {
          sum += act[i] * W[i][j];
        }
        z[j] = sum;
      }

      if (layer.activation === 'relu') {
        act = z.map(v => (v > 0 ? v : 0));
      } else if (layer.activation === 'softmax') {
        const maxZ = Math.max(...z);
        const exps = z.map(v => Math.exp(v - maxZ));
        const sumExp = exps.reduce((a, v) => a + v, 0);
        act = exps.map(e => e / sumExp);
      } else {
        act = z;
      }
    }

    let bestIdx = 0;
    for (let i = 1; i < act.length; i++) {
      if (act[i] > act[bestIdx]) bestIdx = i;
    }

    return {
      classId: bestIdx,
      label: modelWeights.labels[bestIdx],
      confidence: act[bestIdx],
      probs: act
    };
  }

  return {
    computeMean,
    computeStd,
    computeMedian,
    computePercentile,
    computeLinearSlopePerMin,
    extractWindowFeatures,
    predictFatigueMLP
  };
}));
