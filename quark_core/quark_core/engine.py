"""Bar-by-bar execution core. This is the ONE place fill logic lives; paper and live trading should reuse it.

Execution rules (documented so results are explainable):
  * Signals are evaluated at a bar's CLOSE and orders fill at the NEXT bar's OPEN (no lookahead).
  * One position at a time, no pyramiding, no reversal in the same bar.
  * Stop / target / trailing are checked on every bar using that bar's high and low,
    including the bar in which the position was opened.
  * If stop and target are both reachable in one bar, the STOP is assumed to hit first.
  * If a bar opens beyond a stop, the fill is at the open (gap), not at the stop price.
  * Trailing stop uses the extreme of PRIOR bars, then ratchets with the current bar after the check.
  * Market-type fills (signal exits, stops, square-off, entries) pay slippage; take-profit fills do not.
  * If a Session node has square_off set: positions close at the open of the first bar at/after that time,
    and entries that would fill at/after it, or on a different day than the signal, are dropped.
"""
from __future__ import annotations
from dataclasses import dataclass, asdict
import numpy as np
import pandas as pd

from .costs import CostConfig, charges
from .graph import evaluate, input_map, hm
from .metrics import summarize
from .validate import validate, StrategyError
from . import indicators as ind


@dataclass
class BacktestResult:
    summary: dict
    trades: pd.DataFrame
    equity: pd.Series
    issues: list

    def to_dict(self):
        t = self.trades.copy()
        for c in ("entry_time", "exit_time"):
            t[c] = t[c].astype(str)
        return {"summary": self.summary, "trades": t.to_dict("records"),
                "issues": [i.to_dict() for i in self.issues]}


@dataclass
class _Pos:
    side: int
    qty: int
    entry_raw: float
    entry_px: float
    entry_i: int
    entry_charges: float
    stop: float | None
    target: float | None
    trail: float | None
    hwm: float


def _check_df(df):
    if not isinstance(df.index, pd.DatetimeIndex) or not df.index.is_monotonic_increasing:
        raise ValueError("df must have a sorted DatetimeIndex")
    for c in ("open", "high", "low", "close"):
        if c not in df.columns or df[c].isna().any():
            raise ValueError(f"df needs a complete '{c}' column")
    if len(df) < 2:
        raise ValueError("df needs at least 2 bars")


def run_backtest(ir: dict, df: pd.DataFrame, benchmark: pd.Series | None = None,
                 signal_overrides: dict | None = None) -> BacktestResult:
    issues = validate(ir)
    errors = [i for i in issues if i.level == "error"]
    if errors:
        raise StrategyError(errors)
    _check_df(df)

    st = ir.get("settings", {})
    capital = float(st.get("capital", 500000))
    leverage = float(st.get("leverage", 1))
    cc = CostConfig.from_dict(st.get("costs"))
    slip = cc.slippage_pct / 100.0

    sig = evaluate(ir, df)
    for k, v in (signal_overrides or {}).items():
        sig[k] = np.asarray(v, dtype=bool)
    inputs = input_map(ir)

    entries, exits, risks, sq = [], [], [], None
    for n in ir["nodes"]:
        t, p = n["type"], n.get("params", {})
        if t == "entry":
            entries.append((1 if p["side"] == "long" else -1, float(p["percent"]), sig[inputs[n["id"]][0]]))
        elif t == "exit":
            exits.append((1 if p["side"] == "long" else -1, sig[inputs[n["id"]][0]]))
        elif t == "risk_exit":
            risks.append(p)
        elif t == "session" and sq is None and p.get("square_off"):
            sq = hm(p["square_off"])

    atr_cache = {}
    def atr_at(period, i):
        if period not in atr_cache:
            atr_cache[period] = ind.atr(df["high"], df["low"], df["close"], period).to_numpy()
        return atr_cache[period][max(i, 0)]

    idx = df.index
    o, h, l, c = (df[x].to_numpy(float) for x in ("open", "high", "low", "close"))
    mod = (idx.hour * 60 + idx.minute).to_numpy()
    day = (idx.year * 10000 + idx.month * 100 + idx.day).to_numpy()
    n = len(df)

    cash = capital
    pos: _Pos | None = None
    pending = None
    equity = np.empty(n)
    trades, bars_in_pos = [], 0

    def open_pos(i, side, pct, dec_i):
        nonlocal cash, pos
        raw = o[i]
        px = raw * (1 + side * slip)
        qty = int((cash * pct / 100.0 * leverage) // px)
        if side == 1:
            while qty > 0:
                need = qty * px + charges(1, qty * px, cc)["total"]
                if need <= cash * leverage:
                    break
                qty = max(0, qty - max(1, int((need - cash * leverage) // px) + 1))
        if qty < 1:
            return
        ch = charges(side, qty * px, cc)["total"]
        cash -= side * qty * px + ch
        stop = target = trail = None
        for r in risks:
            if r["applies_to"] not in ("both", "long" if side == 1 else "short"):
                continue
            v = float(r["value"])
            if r["basis"] == "percent":
                dist = raw * v / 100.0
            elif r["basis"] == "atr":
                dist = v * atr_at(int(r.get("atr_period", 14)), dec_i)
                if not np.isfinite(dist):
                    continue
            else:
                dist = v
            if r["kind"] == "stop_loss":
                lvl = raw - side * dist
                stop = lvl if stop is None else (max(stop, lvl) if side == 1 else min(stop, lvl))
            elif r["kind"] == "take_profit":
                lvl = raw + side * dist
                target = lvl if target is None else (min(target, lvl) if side == 1 else max(target, lvl))
            else:
                trail = dist if trail is None else min(trail, dist)
        pos = _Pos(side, qty, raw, px, i, ch, stop, target, trail, raw)

    def close_pos(i, raw, reason, slipped=True):
        nonlocal cash, pos
        p = pos
        osd = -p.side
        px = raw * (1 + osd * slip) if slipped else raw
        ch = charges(osd, p.qty * px, cc)["total"]
        cash -= osd * p.qty * px + ch
        gross = p.side * (px - p.entry_px) * p.qty
        ideal = p.side * (raw - p.entry_raw) * p.qty
        trades.append({
            "entry_time": idx[p.entry_i], "exit_time": idx[i], "side": "long" if p.side == 1 else "short",
            "qty": p.qty, "entry_price": p.entry_px, "exit_price": px, "exit_reason": reason,
            "ideal_pnl": ideal, "slippage": ideal - gross, "gross_pnl": gross,
            "charges": p.entry_charges + ch, "net_pnl": gross - p.entry_charges - ch,
            "bars_held": i - p.entry_i,
        })
        pos = None

    for i in range(n):
        # A) fills at this bar's open
        if pos is not None and sq is not None and (mod[i] >= sq or day[i] != day[pos.entry_i]):
            close_pos(i, o[i], "square_off")
            pending = None
        elif pending is not None:
            if pending[0] == "exit" and pos is not None and pos.side == pending[1]:
                close_pos(i, o[i], "signal")
            elif pending[0] == "enter" and pos is None:
                open_pos(i, pending[1], pending[2], i - 1)
            pending = None

        # B) intrabar risk exits
        if pos is not None:
            p, s = pos, pos.side
            cands = []
            if p.stop is not None:
                cands.append((p.stop, "stop_loss"))
            if p.trail is not None:
                cands.append((p.hwm - s * p.trail, "trailing_stop"))
            done = False
            if cands:
                lvl, why = max(cands) if s == 1 else min(cands)
                if (l[i] <= lvl) if s == 1 else (h[i] >= lvl):
                    close_pos(i, min(o[i], lvl) if s == 1 else max(o[i], lvl), why)
                    done = True
            if not done and p.target is not None:
                if (h[i] >= p.target) if s == 1 else (l[i] <= p.target):
                    close_pos(i, max(o[i], p.target) if s == 1 else min(o[i], p.target),
                              "take_profit", slipped=False)
                    done = True
            if not done:
                p.hwm = max(p.hwm, h[i]) if s == 1 else min(p.hwm, l[i])

        # C) mark to market, then decide next bar's order
        if pos is not None:
            bars_in_pos += 1
            equity[i] = cash + pos.side * pos.qty * c[i]
        else:
            equity[i] = cash

        if i < n - 1:
            if pos is not None:
                if any(sd == pos.side and sg[i] for sd, sg in exits):
                    pending = ("exit", pos.side)
            else:
                same_day = day[i + 1] == day[i]
                for sd, pct, sg in entries:
                    if not sg[i]:
                        continue
                    if sq is not None and (mod[i + 1] >= sq or not same_day):
                        continue
                    pending = ("enter", sd, pct)
                    break

    if pos is not None:
        close_pos(n - 1, c[n - 1], "end_of_data")
        equity[n - 1] = cash

    cols = ["entry_time", "exit_time", "side", "qty", "entry_price", "exit_price", "exit_reason",
            "ideal_pnl", "slippage", "gross_pnl", "charges", "net_pnl", "bars_held"]
    tdf = pd.DataFrame(trades, columns=cols)
    eq = pd.Series(equity, index=idx, name="equity")
    return BacktestResult(summarize(eq, tdf, capital, bars_in_pos, benchmark), tdf, eq, issues)
