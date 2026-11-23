#!/usr/bin/env python3
"""
SCaDA AI Layer 2 — Offline Preprocessing, Training, & 5-Fold Subject-Independent Benchmark
Dataset: Wearable Physiological Signals under Acute Stress and Exercise Conditions
         (Hongn et al., 2025, Scientific Data 12:520; Zenodo 13993658 / PhysioNet zzf8-xv61)

Features (11 online-computable features from 60s sliding window, 30s overlap, 1 Hz):
  hr_mean, hr_slope, hr_std, hr_ratio_up, hr_ratio_down,
  temp_mean, temp_slope, psi_mean, psi_slope,
  delta_hr_base, delta_temp_base

Classes (3 physical physiological trajectory states, strictly from tags.csv):
  0: NORMAL_REST
  1: ACTIVE_STRAIN
  2: RECOVERY

Models benchmarked under strict 5-Fold Subject-Independent GroupKFold:
  1. MLP Neural Network (11 -> 32 -> 16 -> 3) [Exported for Offline Browser Dashboard]
  2. Random Forest (200 trees)
  3. XGBoost (200 trees)
"""

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import GroupKFold
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

# ============================================================================
# CONFIGURATION
# ============================================================================
ROOT_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = ROOT_DIR / "ml" / "data" / "zenodo_13993658" / "extracted" / "Wearable_Dataset"
OUT_JSON = ROOT_DIR / "dashboard" / "model_weights.json"
OUT_JS = ROOT_DIR / "dashboard" / "model_weights.js"

WINDOW_SEC = 60
STEP_SEC = 30
RANDOM_SEED = 42

LABELS = [
    "NORMAL_REST",
    "ACTIVE_STRAIN",
    "RECOVERY",
]

FEATURE_NAMES = [
    "hr_mean",
    "hr_slope",
    "hr_std",
    "hr_ratio_up",
    "hr_ratio_down",
    "temp_mean",
    "temp_slope",
    "psi_mean",
    "psi_slope",
    "delta_hr_base",
    "delta_temp_base",
]

# Excluded corrupted sessions per data_contraints.txt & Hongn et al. (2025, p. 8-9)
EXCLUDED_SESSIONS = {
    ("STRESS", "f07"),
    ("STRESS", "f13"),
    ("AEROBIC", "S12"),
}


# ============================================================================
# 1. SIGNAL LOADING & 1 Hz ALIGNMENT
# ============================================================================
def compute_psi_array(hr: np.ndarray, skin_temp: np.ndarray) -> np.ndarray:
    """Moran PSI formula aligned with firmware/scada_node/src/psi_calculator.cpp."""
    hr_comp = np.clip((hr - 75.0) / (190.0 - 75.0), 0.0, 1.0)
    t_core = skin_temp + 0.8
    t_comp = np.clip((t_core - 36.8) / (39.5 - 36.8), 0.0, 1.0)
    return np.clip(5.0 * hr_comp + 5.0 * t_comp, 0.0, 10.0)


def read_empatica_signal(csv_path: Path):
    """Read Empatica E4 CSV: row 0 = UTC start timestamp, row 1 = Hz, row 2+ = values."""
    with open(csv_path, "r", encoding="utf-8") as f:
        lines = [ln.strip() for ln in f if ln.strip()]
    if len(lines) < 3:
        return None, None, None
    start_ts = pd.Timestamp(lines[0]).timestamp()
    fs = float(lines[1])
    vals = np.array([float(x) for x in lines[2:]], dtype=np.float64)
    return start_ts, fs, vals


def read_tags(tags_path: Path):
    """Read event tag timestamps (UTC) as epoch seconds."""
    if not tags_path.exists():
        return []
    with open(tags_path, "r", encoding="utf-8") as f:
        lines = [ln.strip() for ln in f if ln.strip()]
    return sorted(pd.Timestamp(ln).timestamp() for ln in lines)


def normalize_subject_id(folder_name: str) -> str:
    """Map split/trailing folders (S11_a, S03_, f14_b) to base subject ID for leak-free splits."""
    m = re.match(r"^([A-Za-z]\d+)", folder_name)
    return m.group(1) if m else folder_name


def load_subject_session(session_type: str, folder_path: Path):
    """Load HR (1 Hz) and TEMP (4 Hz -> 1 Hz) aligned on a common 1-second UTC grid."""
    hr_path = folder_path / "HR.csv"
    temp_path = folder_path / "TEMP.csv"
    tags_path = folder_path / "tags.csv"

    if not hr_path.exists() or not temp_path.exists() or not tags_path.exists():
        return None

    hr_t0, hr_fs, hr_vals = read_empatica_signal(hr_path)
    tmp_t0, tmp_fs, tmp_vals = read_empatica_signal(temp_path)
    tags = read_tags(tags_path)
    if hr_vals is None or tmp_vals is None or len(tags) < 3:
        return None

    # Truncate STRESS/S02 before duplicated rows (TEMP row 6195 per data_contraints.txt)
    if session_type == "STRESS" and folder_path.name == "S02":
        tmp_vals = tmp_vals[:6190]

    # Resample TEMP from 4 Hz to 1 Hz by block averaging (Lange et al., 2024, Sec. 4.3)
    tmp_step = max(1, int(round(tmp_fs)))
    n_tmp_sec = len(tmp_vals) // tmp_step
    if n_tmp_sec < WINDOW_SEC:
        return None
    tmp_1hz = tmp_vals[: n_tmp_sec * tmp_step].reshape(n_tmp_sec, tmp_step).mean(axis=1)

    hr_step = max(1, int(round(hr_fs)))
    n_hr_sec = len(hr_vals) // hr_step
    hr_1hz = hr_vals[: n_hr_sec * hr_step].reshape(n_hr_sec, hr_step).mean(axis=1)

    t_start = max(int(round(hr_t0)), int(round(tmp_t0)))
    t_end = min(int(round(hr_t0)) + len(hr_1hz), int(round(tmp_t0)) + len(tmp_1hz))
    if t_end - t_start < WINDOW_SEC:
        return None

    hr_offset = t_start - int(round(hr_t0))
    tmp_offset = t_start - int(round(tmp_t0))
    length = t_end - t_start

    hr_aligned = hr_1hz[hr_offset : hr_offset + length]
    tmp_aligned = tmp_1hz[tmp_offset : tmp_offset + length]
    psi_aligned = compute_psi_array(hr_aligned, tmp_aligned)
    time_axis = np.arange(t_start, t_end, dtype=np.float64)

    return {
        "subject": normalize_subject_id(folder_path.name),
        "folder": folder_path.name,
        "is_v2": folder_path.name.startswith("f"),
        "session": session_type,
        "time": time_axis,
        "hr": hr_aligned,
        "temp": tmp_aligned,
        "psi": psi_aligned,
        "tags": tags,
    }


# ============================================================================
# 2. PROTOCOL-FAITHFUL PHASE LABELING (v1/v2 AWARE) & FEATURE EXTRACTION
# ============================================================================
def label_session_timeline(rec: dict) -> np.ndarray:
    """Assign per-second physical trajectory labels (0=REST, 1=ACTIVE_STRAIN, 2=RECOVERY)."""
    t = rec["time"]
    tags = rec["tags"]
    sess = rec["session"]
    is_v2 = rec["is_v2"]
    labels = np.full(len(t), -1, dtype=np.int32)

    if sess == "STRESS":
        # Clean resting periods only (mental stress without EDA is excluded from physical strain)
        labels[t < tags[0]] = 0
        for i in range(len(tags) - 1):
            dur = tags[i + 1] - tags[i]
            if dur >= 240.0:
                # Second half of 5-min rest block per Hongn et al. (2025, p. 8)
                labels[(t >= tags[i] + dur * 0.5) & (t < tags[i + 1])] = 0

    elif sess == "AEROBIC":
        labels[t < tags[0]] = 0
        # v2 has 3-min cool-down + rest starting at tags[-3]; v1 cool-down starts at tags[-2]
        rec_tag = tags[-3] if (is_v2 and len(tags) >= 7) else tags[-2]
        # Skip light initial warm-up; take sustained/progressive exertion block
        ex_start = tags[0] + 0.40 * (rec_tag - tags[0])
        labels[(t >= ex_start) & (t < rec_tag)] = 1
        # Active post-exercise recovery window (first 4 min after cool-down starts)
        labels[(t >= rec_tag) & (t < rec_tag + 240.0)] = 2

    elif sess == "ANAEROBIC":
        labels[t < tags[0]] = 0
        # Final post-sprint recovery cool-down
        labels[(t >= tags[-2]) & (t < tags[-2] + 240.0)] = 2

    return labels


def linear_slope_per_min(y: np.ndarray) -> float:
    """Linear regression slope in units per minute for 1 Hz array."""
    x = np.arange(len(y), dtype=np.float64) / 60.0
    x_mean = x.mean()
    y_mean = y.mean()
    denom = np.sum((x - x_mean) ** 2)
    if denom == 0.0:
        return 0.0
    return float(np.sum((x - x_mean) * (y - y_mean)) / denom)


def extract_windows(rec: dict, sec_labels: np.ndarray):
    """Extract 60s sliding windows (30s overlap) with 11 features including online baseline deltas."""
    hr = rec["hr"]
    tmp = rec["temp"]
    psi = rec["psi"]
    n = len(hr)

    # Online-computable initial user baseline (median of first 2 minutes, filtering sensor glitches)
    base_n = min(120, n)
    hr_slice = hr[:base_n]
    tmp_slice = tmp[:base_n]
    valid_hr = hr_slice[(hr_slice >= 30.0) & (hr_slice <= 230.0)]
    valid_tmp = tmp_slice[(tmp_slice >= 25.0) & (tmp_slice <= 42.0)]
    if len(valid_hr) == 0 or len(valid_tmp) == 0:
        return []
    base_hr = float(np.median(valid_hr))
    base_tmp = float(np.median(valid_tmp))

    rows = []
    for start in range(0, n - WINDOW_SEC + 1, STEP_SEC):
        end = start + WINDOW_SEC
        win_lbl = sec_labels[start:end]
        valid = win_lbl[win_lbl >= 0]
        if len(valid) < 50:
            continue
        vals, counts = np.unique(valid, return_counts=True)
        best_idx = int(np.argmax(counts))
        if counts[best_idx] < 50:
            continue
        y_label = int(vals[best_idx])

        hw = hr[start:end]
        tw = tmp[start:end]
        pw = psi[start:end]
        if np.any(np.isnan(hw)) or np.any(np.isnan(tw)):
            continue
        if np.any(tw < 25.0) or np.any(tw > 42.0) or np.any(hw < 30.0) or np.any(hw > 230.0):
            continue

        dhr = np.diff(hw)
        hr_mean = float(np.mean(hw))
        tmp_mean = float(np.mean(tw))

        feats = [
            hr_mean,
            linear_slope_per_min(hw),
            float(np.std(hw)),
            float(np.percentile(dhr, 95)),  # hr_ratio_up (Hongn et al., 2025 Table 3)
            float(np.percentile(dhr, 5)),   # hr_ratio_down (Hongn et al., 2025 Table 3)
            tmp_mean,
            linear_slope_per_min(tw),
            float(np.mean(pw)),
            linear_slope_per_min(pw),
            hr_mean - base_hr,              # online adaptive delta HR
            tmp_mean - base_tmp,            # online adaptive delta TEMP
        ]
        rows.append((feats, y_label, rec["subject"]))
    return rows


# ============================================================================
# 3. 5-FOLD SUBJECT-INDEPENDENT BENCHMARK & EXPORT
# ============================================================================
def run_5fold_benchmark(X: np.ndarray, y: np.ndarray, groups: np.ndarray):
    """Evaluate MLP, Random Forest, and XGBoost via strict 5-fold subject-independent CV."""
    gkf = GroupKFold(n_splits=5)

    model_specs = [
        (
            "MLP (11->32->16->3)",
            False,
            lambda: MLPClassifier(
                hidden_layer_sizes=(32, 16),
                activation="relu",
                solver="adam",
                alpha=0.10,
                max_iter=600,
                early_stopping=True,
                validation_fraction=0.15,
                n_iter_no_change=25,
                random_state=RANDOM_SEED,
            ),
        ),
        (
            "Random Forest",
            True,
            lambda: RandomForestClassifier(
                n_estimators=200,
                max_depth=10,
                random_state=RANDOM_SEED,
                n_jobs=-1,
            ),
        ),
        (
            "XGBoost",
            True,
            lambda: XGBClassifier(
                n_estimators=200,
                max_depth=4,
                learning_rate=0.05,
                subsample=0.8,
                colsample_bytree=0.8,
                random_state=RANDOM_SEED,
                eval_metric="mlogloss",
            ),
        ),
    ]

    results = []
    for name, use_oversample, builder in model_specs:
        fold_accs, fold_f1s = [], []
        y_true_all, y_pred_all = [], []

        for tr_idx, te_idx in gkf.split(X, y, groups=groups):
            assert set(groups[tr_idx]).isdisjoint(set(groups[te_idx])), "Subject leakage detected!"

            scaler = StandardScaler()
            X_tr = scaler.fit_transform(X[tr_idx])
            X_te = scaler.transform(X[te_idx])
            y_tr = y[tr_idx]

            if use_oversample:
                rng = np.random.default_rng(RANDOM_SEED)
                classes, counts = np.unique(y_tr, return_counts=True)
                mx = int(counts.max())
                bal_idx = np.concatenate([
                    rng.choice(np.where(y_tr == c)[0], size=mx, replace=True) for c in classes
                ])
                X_tr, y_tr = X_tr[bal_idx], y_tr[bal_idx]

            model = builder()
            model.fit(X_tr, y_tr)
            preds = model.predict(X_te)

            fold_accs.append(accuracy_score(y[te_idx], preds))
            fold_f1s.append(f1_score(y[te_idx], preds, average="macro", zero_division=0))
            y_true_all.extend(y[te_idx].tolist())
            y_pred_all.extend(preds.tolist())

        y_true_arr = np.array(y_true_all)
        y_pred_arr = np.array(y_pred_all)
        results.append({
            "name": name,
            "acc_mean": float(np.mean(fold_accs)),
            "acc_std": float(np.std(fold_accs)),
            "precision_macro": float(precision_score(y_true_arr, y_pred_arr, average="macro", zero_division=0)),
            "recall_macro": float(recall_score(y_true_arr, y_pred_arr, average="macro", zero_division=0)),
            "f1_macro": float(f1_score(y_true_arr, y_pred_arr, average="macro", zero_division=0)),
            "confusion_matrix": confusion_matrix(y_true_arr, y_pred_arr, labels=[0, 1, 2]).tolist(),
            "report": classification_report(
                y_true_arr, y_pred_arr, labels=[0, 1, 2], target_names=LABELS, zero_division=0
            ),
        })

    return results


def export_final_mlp(X: np.ndarray, y: np.ndarray, benchmark: list):
    """Train final production MLP on full cleaned dataset and export weights for browser."""
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    mlp = MLPClassifier(
        hidden_layer_sizes=(32, 16),
        activation="relu",
        solver="adam",
        alpha=0.10,
        max_iter=600,
        early_stopping=True,
        validation_fraction=0.15,
        n_iter_no_change=25,
        random_state=RANDOM_SEED,
    )
    mlp.fit(X_scaled, y)

    # Pick 3 representative parity samples (one per class) for exact Python-vs-JS verification
    parity_samples = []
    for cls_id in [0, 1, 2]:
        idx = int(np.where(y == cls_id)[0][0])
        raw_vec = X[idx].tolist()
        probs = mlp.predict_proba(X_scaled[idx : idx + 1])[0].tolist()
        parity_samples.append({
            "true_class": cls_id,
            "sample_features": [round(v, 6) for v in raw_vec],
            "expected_probs": [round(p, 6) for p in probs],
            "expected_class": int(np.argmax(probs)),
        })

    layers = []
    for idx, (w, b) in enumerate(zip(mlp.coefs_, mlp.intercepts_)):
        act = "softmax" if idx == len(mlp.coefs_) - 1 else "relu"
        layers.append({
            "activation": act,
            "weights": np.round(w, 6).tolist(),
            "biases": np.round(b, 6).tolist(),
        })

    payload = {
        "model_type": "MLP_11_32_16_3",
        "dataset": "Hongn et al. (2025) Scientific Data 12:520 (Zenodo 13993658 / PhysioNet zzf8-xv61)",
        "window_sec": WINDOW_SEC,
        "step_sec": STEP_SEC,
        "feature_names": FEATURE_NAMES,
        "labels": LABELS,
        "scaler_mean": np.round(scaler.mean_, 6).tolist(),
        "scaler_std": np.round(scaler.scale_, 6).tolist(),
        "layers": layers,
        "parity_check": parity_samples[0],
        "parity_samples": parity_samples,
        "benchmark_5fold_unseen_subjects": [
            {
                "model": r["name"],
                "accuracy_mean": round(r["acc_mean"], 4),
                "accuracy_std": round(r["acc_std"], 4),
                "precision_macro": round(r["precision_macro"], 4),
                "recall_macro": round(r["recall_macro"], 4),
                "f1_macro": round(r["f1_macro"], 4),
            }
            for r in benchmark
        ],
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("// Auto-generated by ml/train_fatigue_mlp.py — Do not edit manually\n")
        f.write("window.SCADA_MLP_WEIGHTS = ")
        json.dump(payload, f)
        f.write(";\n")

    n_params = sum(w.size + b.size for w, b in zip(mlp.coefs_, mlp.intercepts_))
    print(f"\n[EXPORT] Final MLP ({n_params} params) saved:")
    print(f"         -> {OUT_JSON}")
    print(f"         -> {OUT_JS}")


def main():
    if not DATASET_DIR.exists():
        raise FileNotFoundError(f"Dataset directory not found: {DATASET_DIR}")

    all_rows = []
    loaded_sessions = 0
    for session_type in ["STRESS", "AEROBIC", "ANAEROBIC"]:
        sess_dir = DATASET_DIR / session_type
        if not sess_dir.exists():
            continue
        for sub_dir in sorted(sess_dir.iterdir()):
            if not sub_dir.is_dir():
                continue
            if (session_type, sub_dir.name) in EXCLUDED_SESSIONS:
                continue
            rec = load_subject_session(session_type, sub_dir)
            if rec is None:
                continue
            sec_labels = label_session_timeline(rec)
            rows = extract_windows(rec, sec_labels)
            all_rows.extend(rows)
            loaded_sessions += 1

    X = np.array([r[0] for r in all_rows], dtype=np.float64)
    y = np.array([r[1] for r in all_rows], dtype=np.int32)
    groups = np.array([r[2] for r in all_rows])

    print(f"[DATA] Loaded {loaded_sessions} valid sessions -> {len(X)} clean 60s windows")
    print(f"[DATA] Unique subjects: {len(np.unique(groups))}")
    for i, name in enumerate(LABELS):
        print(f"       Class {i} ({name:15s}): {int(np.sum(y == i))} windows")

    results = run_5fold_benchmark(X, y, groups)

    print("\n========= 5-FOLD SUBJECT-INDEPENDENT BENCHMARK =========")
    print(f"{'Model':<22} | {'Acc (Mean ± SD)':>16} | {'Prec':>7} | {'Rec':>7} | {'Macro F1':>8}")
    print("-" * 74)
    for r in results:
        print(
            f"{r['name']:<22} | {r['acc_mean']*100:6.2f}% ± {r['acc_std']*100:4.2f}% | "
            f"{r['precision_macro']*100:6.2f}% | {r['recall_macro']*100:6.2f}% | {r['f1_macro']*100:7.2f}%"
        )

    for r in results:
        print(f"\n--- {r['name']} (Aggregated 5-Fold Unseen Subjects) ---")
        print(r["report"])
        print("Confusion Matrix (rows=true, cols=pred [0=REST, 1=ACTIVE_STRAIN, 2=RECOVERY]):")
        print(np.array(r["confusion_matrix"]))

    export_final_mlp(X, y, results)


if __name__ == "__main__":
    main()
