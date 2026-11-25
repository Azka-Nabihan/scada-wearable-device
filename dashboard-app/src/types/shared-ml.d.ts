declare module '@shared-ml/ml_engine.js' {
  export interface HistoryInput {
    hr: number;
    temp: number;
    psi: number;
    tsMs?: number;
  }

  export interface MlpLayer {
    weights: number[][];
    biases: number[];
    activation: 'relu' | 'softmax' | string;
  }

  export interface ModelWeights {
    model_type: string;
    feature_names: string[];
    labels: string[];
    scaler_mean: number[];
    scaler_std: number[];
    layers: MlpLayer[];
    parity_samples?: Array<{
      true_class: number;
      sample_features: number[];
      expected_probs: number[];
      expected_class: number;
    }>;
  }

  export interface ScadaMlApi {
    computeMean(arr: number[]): number;
    computeStd(arr: number[], meanVal?: number): number;
    computeMedian(arr: number[]): number;
    computePercentile(arr: number[], p: number): number;
    computeLinearSlopePerMin(values: number[], timestampsMs?: number[] | null): number;
    extractWindowFeatures(
      historyPoints: HistoryInput[],
      baseHr: number | null,
      baseTemp: number | null,
    ): number[] | null;
    predictFatigueMLP(
      features: number[],
      modelWeights: ModelWeights,
    ): {
      classId: number;
      label: string;
      confidence: number;
      probs: number[];
    } | null;
  }

  const ml: ScadaMlApi;
  export default ml;
}

declare module '@shared-ml/model_weights.json' {
  import type { ModelWeights } from '@shared-ml/ml_engine.js';
  const weights: ModelWeights;
  export default weights;
}
