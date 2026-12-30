import numpy as np
import pandas as pd


def _f(x):
    return None if x is None or (isinstance(x, float) and not np.isfinite(x)) else float(x)


def summarize(equity: pd.Series, trades: pd.DataFrame, capital: float, bars_in_pos: int, benchmark=None) -> dict:
    end = float(equity.iloc[-1])
    out = {"start_capital": capital, "end_equity": end, "net_pnl": end - capital,
           "total_return_pct": (end / capital - 1) * 100}
    yrs = (equity.index[-1] - equity.index[0]).total_seconds() / (365.25 * 86400)
    out["cagr_pct"] = _f(((end / capital) ** (1 / yrs) - 1) * 100) if yrs >= 0.25 and end > 0 else None

    daily = equity.groupby(equity.index.normalize()).last()
    rets = pd.concat([pd.Series([capital]), daily.reset_index(drop=True)]).pct_change().dropna()
    sd = rets.std(ddof=1) if len(rets) > 1 else 0.0
    out["sharpe"] = _f(rets.mean() / sd * np.sqrt(252)) if sd and sd > 0 else None
    out["max_drawdown_pct"] = float((equity / equity.cummax() - 1).min() * 100)
    out["exposure_pct"] = bars_in_pos / len(equity) * 100

    n = len(trades)
    out["trades"] = n
    if n:
        net = trades["net_pnl"]
        wins, losses = net[net > 0].sum(), -net[net < 0].sum()
        out.update({
            "win_rate_pct": float((net > 0).mean() * 100),
            "profit_factor": _f(wins / losses) if losses > 0 else None,
            "avg_net_per_trade": float(net.mean()),
            "ideal_pnl": float(trades["ideal_pnl"].sum()),      # before slippage and charges
            "slippage_cost": float(trades["slippage"].sum()),
            "charges": float(trades["charges"].sum()),
            "net_pnl_from_trades": float(net.sum()),
            "turnover": float((trades["qty"] * (trades["entry_price"] + trades["exit_price"])).sum()),
            "avg_bars_held": float(trades["bars_held"].mean()),
            "exits_by_reason": trades["exit_reason"].value_counts().to_dict(),
        })
    if benchmark is not None and len(benchmark) > 1:
        b = benchmark.loc[equity.index[0]:equity.index[-1]]
        if len(b) > 1:
            out["benchmark_return_pct"] = float((b.iloc[-1] / b.iloc[0] - 1) * 100)
    return out
