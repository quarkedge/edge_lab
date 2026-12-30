# quark_core — Phase 1 backend core

One strategy contract (IR) + one execution engine, shared by builder, backtest, paper and (later) live.

## Layout
- `schema/strategy_ir.schema.json` — JSON Schema for the IR (frontend serialises to this; backend validates).
- `quark_core/validate.py` — live validation. Errors block a run; warnings don't. Each issue has `node_id` for pan/highlight.
- `quark_core/engine.py` — bar-by-bar execution (rules documented in the module docstring).
- `quark_core/costs.py` — Indian intraday-equity charges + slippage. **Verify default rates against your broker's current charge sheet.**
- `quark_core/metrics.py` — return, CAGR, Sharpe, max drawdown, win rate, profit factor, ideal→slippage→charges→net breakdown.
- `examples/ema_rsi_macd.json` — the strategy from the builder screenshot, plus Session, Stop Loss, Take Profit.
- `tests/test_core.py`, `demo.py` — run `pip install pytest jsonschema pandas numpy && pytest && python demo.py`.

## UI -> IR mapping
| UI node | IR type | Notes |
|---|---|---|
| EMA (direction, fast, slow) | `ema` | state: fast above/below slow |
| RSI (is, period, level) | `rsi` | state |
| MACD (cross, fast, slow, signal) | `macd` | event: true on the crossing bar only |
| AND | `and` | also `or`, `not` |
| Buy (Enter long / Enter short) | `entry` | `side`, `percent`, `order` |
| Sell (Exit long / Exit short) | `exit` | `side`, `percent`, `order` |
| new: Session | `session` | gates entries via AND; `square_off` closes positions |
| new: Risk Exit | `risk_exit` | no ports; applies to open positions of `applies_to` |

## Not in this version (by design)
Limit/SL orders, partial exits, reversals in one bar, multi-symbol, options/F&O, parameter optimisation, walk-forward.
Frontend work (validation strip, new node UIs, costs panel) binds to these contracts and is not included.
