"""End-to-end demo on SYNTHETIC data. Numbers are meaningless; this proves the pipeline runs.
Replace make_data() with real NSE 5-minute OHLCV (indexed by bar START time, IST)."""
import json, pathlib, time
import numpy as np, pandas as pd
from quark_core import run_backtest, validate

def make_data(days=500, seed=7):
    rng = np.random.default_rng(seed)
    frames, last, drift = [], 1000.0, 0.0
    for d in pd.bdate_range("2025-01-01", periods=days):
        t = pd.date_range(d + pd.Timedelta(hours=9, minutes=15), periods=75, freq="5min")
        drift = 0.9 * drift + rng.normal(0, 0.00004)
        r = drift + rng.normal(0, 0.0007, 75)
        close = last * (1 + rng.normal(0, 0.002)) * np.cumprod(1 + r)
        open_ = np.r_[close[0] / (1 + r[0]), close[:-1]]
        hi = np.maximum(open_, close) * (1 + np.abs(rng.normal(0, 0.0004, 75)))
        lo = np.minimum(open_, close) * (1 - np.abs(rng.normal(0, 0.0004, 75)))
        frames.append(pd.DataFrame({"open": open_, "high": hi, "low": lo, "close": close, "volume": 1000}, index=t))
        last = close[-1]
    return pd.concat(frames)

if __name__ == "__main__":
    spec = json.load(open(pathlib.Path(__file__).parent / "examples" / "ema_rsi_macd.json"))
    print("Validation issues:", [i.to_dict() for i in validate(spec)] or "none")
    df = make_data()
    t0 = time.time()
    res = run_backtest(spec, df, benchmark=df["close"])
    print(f"{len(df):,} bars in {time.time() - t0:.2f}s\n")
    for k, v in res.summary.items():
        print(f"{k:>22}: {round(v, 2) if isinstance(v, float) else v}")
    s = res.summary
    if s["trades"]:
        print("\nWhere the edge goes (INR): ideal %.0f -> slippage -%.0f -> charges -%.0f -> net %.0f"
              % (s["ideal_pnl"], s["slippage_cost"], s["charges"], s["net_pnl_from_trades"]))
