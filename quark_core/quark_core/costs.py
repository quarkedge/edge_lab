"""Indian intraday-equity cost model. All *_pct fields are in PERCENT (0.025 means 0.025%).

DEFAULTS MUST BE VERIFIED against your broker's current charge sheet before
showing results to users; statutory rates change.
"""
from dataclasses import dataclass, fields


@dataclass
class CostConfig:
    brokerage_flat: float = 20.0      # INR per order cap
    brokerage_pct: float = 0.03       # brokerage = min(flat, pct * turnover)
    stt_sell_pct: float = 0.025       # sell side only (intraday equity)
    exchange_txn_pct: float = 0.00297 # NSE transaction charge, both sides
    sebi_pct: float = 0.0001          # INR 10 per crore
    stamp_buy_pct: float = 0.003      # buy side only
    gst_pct: float = 18.0             # on brokerage + exchange txn + SEBI
    slippage_pct: float = 0.02        # per side, adverse

    @classmethod
    def from_dict(cls, d):
        d = d or {}
        known = {f.name for f in fields(cls)}
        bad = set(d) - known
        if bad:
            raise ValueError(f"Unknown cost settings: {sorted(bad)}")
        return cls(**d)


def charges(order_side: int, turnover: float, c: CostConfig) -> dict:
    """order_side: +1 buy, -1 sell. Returns itemised INR charges for one order."""
    brokerage = min(c.brokerage_flat, turnover * c.brokerage_pct / 100.0)
    stt = turnover * c.stt_sell_pct / 100.0 if order_side == -1 else 0.0
    txn = turnover * c.exchange_txn_pct / 100.0
    sebi = turnover * c.sebi_pct / 100.0
    stamp = turnover * c.stamp_buy_pct / 100.0 if order_side == 1 else 0.0
    gst = (brokerage + txn + sebi) * c.gst_pct / 100.0
    total = brokerage + stt + txn + sebi + stamp + gst
    return {"brokerage": brokerage, "stt": stt, "exchange": txn, "sebi": sebi,
            "stamp": stamp, "gst": gst, "total": total}
