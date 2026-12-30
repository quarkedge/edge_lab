"""Graph helpers and node evaluation. Condition nodes -> boolean arrays (one value per bar)."""
import numpy as np
import pandas as pd
from . import indicators as ind


class CycleError(Exception):
    pass


BOOL_NODES = {"ema", "rsi", "macd", "session", "and", "or", "not"}


def input_map(ir):
    m = {n["id"]: [] for n in ir["nodes"]}
    for k, e in enumerate(ir["edges"]):
        port = e.get("port")
        m[e["to"]].append((port if port is not None else 10**6, k, e["from"]))
    return {nid: [s for _, _, s in sorted(lst)] for nid, lst in m.items()}


def topo_order(nodes, edges):
    ids = [n["id"] for n in nodes]
    indeg = {i: 0 for i in ids}
    out = {i: [] for i in ids}
    for e in edges:
        out[e["from"]].append(e["to"])
        indeg[e["to"]] += 1
    queue = [i for i in ids if indeg[i] == 0]
    order = []
    while queue:
        cur = queue.pop(0)
        order.append(cur)
        for nxt in out[cur]:
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                queue.append(nxt)
    if len(order) != len(ids):
        raise CycleError("Strategy graph contains a cycle")
    return order


def hm(s: str) -> int:
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def evaluate(ir, df: pd.DataFrame) -> dict:
    inputs = input_map(ir)
    byid = {n["id"]: n for n in ir["nodes"]}
    interval = int(ir["meta"]["interval_minutes"])
    close = df["close"]
    out = {}
    for nid in topo_order(ir["nodes"], ir["edges"]):
        n = byid[nid]
        t, p = n["type"], n.get("params", {})
        if t == "ema":
            f, s = ind.ema(close, p["fast"]), ind.ema(close, p["slow"])
            r = (f > s) if p["direction"] == "above" else (f < s)
        elif t == "rsi":
            v = ind.rsi(close, p["period"])
            r = (v > p["level"]) if p["is"] == "above" else (v < p["level"])
        elif t == "macd":
            m, sg, _ = ind.macd(close, p["fast"], p["slow"], p["signal"])
            if p["cross"] == "bullish":
                r = (m > sg) & (m.shift(1) <= sg.shift(1))
            else:
                r = (m < sg) & (m.shift(1) >= sg.shift(1))
        elif t == "session":
            # Decision time = bar END time (we decide at the bar's close).
            dec = df.index + pd.Timedelta(minutes=interval)
            mod = dec.hour * 60 + dec.minute
            days = p.get("days", [0, 1, 2, 3, 4])
            ok = (mod >= hm(p["trade_from"])) & (mod <= hm(p["trade_until"])) & np.isin(dec.weekday, days)
            out[nid] = np.asarray(ok, dtype=bool)
            continue
        elif t == "and":
            out[nid] = np.logical_and.reduce([out[s] for s in inputs[nid]])
            continue
        elif t == "or":
            out[nid] = np.logical_or.reduce([out[s] for s in inputs[nid]])
            continue
        elif t == "not":
            out[nid] = ~out[inputs[nid][0]]
            continue
        else:
            continue  # entry / exit / risk_exit produce no signal
        out[nid] = np.asarray(r.fillna(False), dtype=bool)
    return out
