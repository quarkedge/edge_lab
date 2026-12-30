import json, pathlib
import numpy as np, pandas as pd, pytest
import jsonschema
from quark_core import run_backtest, validate, StrategyError, CostConfig, charges
from quark_core import indicators as ind
from quark_core.graph import evaluate

ROOT = pathlib.Path(__file__).resolve().parents[1]
ZERO = {k: 0 for k in ("brokerage_flat", "brokerage_pct", "stt_sell_pct", "exchange_txn_pct",
                       "sebi_pct", "stamp_buy_pct", "gst_pct", "slippage_pct")}


def bars(rows, start="2026-01-05 09:15"):
    idx = pd.date_range(start, periods=len(rows), freq="5min")
    return pd.DataFrame(rows, columns=["open", "high", "low", "close"], index=idx).assign(volume=1)


def ir(extra_nodes=(), entry_side="long", capital=100000, nodes_only=False):
    nodes = [
        {"id": "sig", "type": "rsi", "params": {"is": "above", "period": 14, "level": 50}},
        {"id": "e", "type": "entry", "params": {"side": entry_side, "percent": 100, "order": "market"}},
        *extra_nodes,
    ]
    return {"version": "1.0",
            "meta": {"symbol": "T", "interval_minutes": 5},
            "settings": {"capital": capital, "costs": ZERO},
            "nodes": nodes, "edges": [{"from": "sig", "to": "e"}]}


def risk(kind, basis, value, applies="both"):
    return {"id": f"r_{kind}", "type": "risk_exit",
            "params": {"kind": kind, "basis": basis, "value": value, "applies_to": applies}}


def sig_at(n, *where):
    a = np.zeros(n, bool)
    a[list(where)] = True
    return {"sig": a}


def test_entry_fills_next_open_not_signal_close():
    df = bars([(100, 100, 100, 100), (101, 101, 101, 101), (105, 106, 104, 105), (105, 105, 105, 105)])
    r = run_backtest(ir(), df, signal_overrides=sig_at(4, 1))
    assert r.trades.iloc[0]["entry_price"] == 105          # open of bar 2, not close of bar 1


def test_stop_and_target_same_bar_stop_wins():
    df = bars([(100, 100, 100, 100), (100, 103, 98, 100), (100, 100, 100, 100)])
    r = run_backtest(ir([risk("stop_loss", "percent", 1), risk("take_profit", "percent", 2)]), df,
                     signal_overrides=sig_at(3, 0))
    t = r.trades.iloc[0]
    assert t["exit_reason"] == "stop_loss" and t["exit_price"] == pytest.approx(99.0)


def test_gap_through_stop_fills_at_open():
    df = bars([(100, 100, 100, 100), (100, 100, 100, 100), (95, 96, 94, 95), (95, 95, 95, 95)])
    r = run_backtest(ir([risk("stop_loss", "percent", 1)]), df, signal_overrides=sig_at(4, 0))
    assert r.trades.iloc[0]["exit_price"] == pytest.approx(95.0)


def test_short_take_profit_pnl_positive():
    df = bars([(100, 100, 100, 100), (100, 100, 100, 100), (99, 99, 97, 98), (98, 98, 98, 98)])
    r = run_backtest(ir([risk("take_profit", "percent", 2, "short")], entry_side="short"), df,
                     signal_overrides=sig_at(4, 0))
    t = r.trades.iloc[0]
    assert t["side"] == "short" and t["exit_price"] == pytest.approx(98.0)
    assert t["net_pnl"] == pytest.approx(2.0 * 1000)


def test_trailing_stop_ratchets():
    df = bars([(100, 100, 100, 100), (100, 103, 100, 103), (103, 104, 102.5, 103), (103, 103, 101.5, 102)])
    r = run_backtest(ir([risk("trailing_stop", "points", 2, "long")]), df, signal_overrides=sig_at(4, 0))
    t = r.trades.iloc[0]
    assert t["exit_reason"] == "trailing_stop" and t["exit_price"] == pytest.approx(102.0)


def test_square_off_and_no_overnight_entry():
    ses = {"id": "ses", "type": "session",
           "params": {"trade_from": "09:20", "trade_until": "15:00", "square_off": "15:15"}}
    df = bars([(100, 100, 100, 100)] * 6, start="2026-01-05 14:55")   # 14:55 ... 15:20
    r = run_backtest(ir([ses]), df, signal_overrides=sig_at(6, 0))
    t = r.trades.iloc[0]
    assert t["exit_reason"] == "square_off" and t["exit_time"] == pd.Timestamp("2026-01-05 15:15")
    # signal on last bar of day 1 must not carry an entry into day 2
    d1 = bars([(100, 100, 100, 100)] * 2, start="2026-01-05 15:10")
    d2 = bars([(100, 100, 100, 100)] * 2, start="2026-01-06 09:15")
    r2 = run_backtest(ir([ses]), pd.concat([d1, d2]), signal_overrides=sig_at(4, 1))
    assert len(r2.trades) == 0


def test_costs_sidedness_and_cash_reconciles():
    cc = CostConfig()
    buy, sell = charges(1, 100000, cc), charges(-1, 100000, cc)
    assert buy["stt"] == 0 and sell["stt"] == pytest.approx(25.0)
    assert sell["stamp"] == 0 and buy["stamp"] == pytest.approx(3.0)
    df = bars([(100, 100, 100, 100), (100, 100, 100, 100), (102, 102, 102, 102), (102, 102, 102, 102)])
    spec = ir([risk("take_profit", "percent", 2, "long")])
    spec["settings"]["costs"] = {}      # defaults on
    r = run_backtest(spec, df, signal_overrides=sig_at(4, 0))
    t = r.trades.iloc[0]
    assert r.summary["end_equity"] == pytest.approx(100000 + t["net_pnl"])
    assert t["net_pnl"] < t["gross_pnl"] <= t["ideal_pnl"]


def test_validator_flags():
    spec = ir()
    spec["meta"]["symbol"] = ""
    spec["edges"] = []
    codes = {i.code for i in validate(spec)}
    assert {"missing_symbol", "unconnected_input"} <= codes
    cyc = {"version": "1.0", "meta": {"symbol": "T", "interval_minutes": 5}, "nodes": [
        {"id": "a", "type": "not", "params": {}}, {"id": "b", "type": "not", "params": {}},
        {"id": "e", "type": "entry", "params": {"side": "long", "percent": 50, "order": "market"}}],
        "edges": [{"from": "a", "to": "b"}, {"from": "b", "to": "a"}, {"from": "b", "to": "e"}]}
    assert "cycle" in {i.code for i in validate(cyc)}
    with pytest.raises(StrategyError):
        run_backtest(cyc, bars([(1, 1, 1, 1)] * 3))


def test_validator_warnings_and_node_ids():
    issues = validate(ir())
    codes = {i.code for i in issues}
    assert {"no_exit_logic", "full_size_no_stop", "intraday_no_session"} <= codes
    assert all(i.level == "warning" for i in issues)


def test_no_lookahead_in_signals():
    rng = np.random.default_rng(1)
    px = 100 + np.cumsum(rng.normal(0, 0.3, 400))
    df = pd.DataFrame({"open": px, "high": px + 0.2, "low": px - 0.2, "close": px},
                      index=pd.date_range("2026-01-05 09:15", periods=400, freq="5min"))
    spec = json.load(open(ROOT / "examples" / "ema_rsi_macd.json"))
    full = evaluate(spec, df)
    cut = evaluate(spec, df.iloc[:250])
    for k in ("ema1", "rsi1", "macd1", "ses1", "and1"):
        assert (full[k][:250] == cut[k]).all(), k


def test_example_matches_schema_and_has_no_errors():
    spec = json.load(open(ROOT / "examples" / "ema_rsi_macd.json"))
    schema = json.load(open(ROOT / "schema" / "strategy_ir.schema.json"))
    jsonschema.validate(spec, schema)
    assert [i for i in validate(spec) if i.level == "error"] == []
    assert validate(spec) == []        # fully clean as drawn + session + SL/TP
