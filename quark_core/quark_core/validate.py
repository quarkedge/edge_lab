"""Live-validation rules. Every Issue carries node_id so the UI can pan to and highlight the node."""
from dataclasses import dataclass, asdict
from .graph import topo_order, CycleError, hm, BOOL_NODES

# (min_inputs, max_inputs)
INPUTS = {"ema": (0, 0), "rsi": (0, 0), "macd": (0, 0), "session": (0, 0),
          "and": (2, 8), "or": (2, 8), "not": (1, 1),
          "entry": (1, 1), "exit": (1, 1), "risk_exit": (0, 0)}


@dataclass
class Issue:
    level: str          # "error" blocks the run, "warning" does not
    code: str
    message: str
    node_id: str | None = None

    def to_dict(self):
        return asdict(self)


class StrategyError(Exception):
    def __init__(self, issues):
        self.issues = issues
        super().__init__("; ".join(i.message for i in issues))


def _is_hhmm(s):
    try:
        h, m = str(s).split(":")
        return 0 <= int(h) < 24 and 0 <= int(m) < 60
    except Exception:
        return False


def validate(ir) -> list:
    issues: list[Issue] = []
    err = lambda code, msg, nid=None: issues.append(Issue("error", code, msg, nid))
    warn = lambda code, msg, nid=None: issues.append(Issue("warning", code, msg, nid))

    meta = ir.get("meta", {})
    nodes, edges = ir.get("nodes", []), ir.get("edges", [])

    if not str(meta.get("symbol", "")).strip():
        err("missing_symbol", "Symbol is empty.")
    im = meta.get("interval_minutes")
    if not isinstance(im, int) or im < 1:
        err("bad_interval", "interval_minutes must be a positive integer.")
        im = None

    ids = [n.get("id") for n in nodes]
    if len(set(ids)) != len(ids):
        err("duplicate_id", "Node ids must be unique.")
    byid = {n["id"]: n for n in nodes if "id" in n}

    for n in nodes:
        if n.get("type") not in INPUTS:
            err("unknown_type", f"Unknown node type '{n.get('type')}'.", n.get("id"))
    if any(i.code in ("unknown_type", "duplicate_id") for i in issues):
        return _sorted(issues)

    bad_edge = False
    indeg = {i: 0 for i in byid}
    outdeg = {i: 0 for i in byid}
    for e in edges:
        a, b = e.get("from"), e.get("to")
        if a not in byid or b not in byid:
            err("bad_edge", f"Edge {a}->{b} references a missing node.")
            bad_edge = True
            continue
        if byid[a]["type"] not in BOOL_NODES:
            err("bad_edge", f"Node '{a}' ({byid[a]['type']}) has no output to connect.", a)
            bad_edge = True
            continue
        indeg[b] += 1
        outdeg[a] += 1
    if bad_edge:
        return _sorted(issues)

    for nid, n in byid.items():
        lo, hi = INPUTS[n["type"]]
        if indeg[nid] < lo:
            err("unconnected_input", f"{n['type'].upper()} node '{nid}' needs {lo} input(s), has {indeg[nid]}.", nid)
        elif indeg[nid] > hi:
            err("too_many_inputs", f"{n['type'].upper()} node '{nid}' accepts at most {hi} input(s).", nid)

    try:
        topo_order(nodes, edges)
    except CycleError:
        err("cycle", "The graph contains a cycle.")

    _check_params(byid, err, warn)

    entries = [n for n in nodes if n["type"] == "entry"]
    exits = [n for n in nodes if n["type"] == "exit"]
    risks = [n for n in nodes if n["type"] == "risk_exit"]
    sessions = [n for n in nodes if n["type"] == "session"]
    has_sq = any(s.get("params", {}).get("square_off") for s in sessions)

    if not entries:
        err("no_entry", "Add at least one Entry (Buy) node.")
    if len(sessions) > 1:
        warn("multiple_session", "Only the first Session node's square-off time is used.", sessions[1]["id"])
    if im is not None and im < 1440 and not sessions:
        warn("intraday_no_session", "Intraday interval with no Session node: positions can be carried overnight.")

    def covers(r, side):
        return r["params"].get("applies_to") in (side, "both")

    for side in sorted({e["params"].get("side") for e in entries if "params" in e}):
        if not (any(x["params"].get("side") == side for x in exits) or any(covers(r, side) for r in risks) or has_sq):
            warn("no_exit_logic", f"No exit logic for {side} positions (no Exit node, Risk Exit or square-off).")
    if any(float(e["params"].get("percent", 0)) >= 100 for e in entries) and not any(
            r["params"].get("kind") in ("stop_loss", "trailing_stop") for r in risks):
        warn("full_size_no_stop", "Position size is 100% with no stop loss.")

    for nid, n in byid.items():
        if n["type"] in BOOL_NODES and n["type"] != "session" and outdeg[nid] == 0:
            warn("unused_node", f"{n['type'].upper()} node '{nid}' is not connected to anything.", nid)
    return _sorted(issues)


def _sorted(issues):
    return sorted(issues, key=lambda i: 0 if i.level == "error" else 1)


def _check_params(byid, err, warn):
    def num(n, key, lo=None, hi=None, integer=False, lo_open=False):
        v = n.get("params", {}).get(key)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            err("bad_param", f"'{key}' must be a number.", n["id"]); return None
        if integer and int(v) != v:
            err("bad_param", f"'{key}' must be a whole number.", n["id"]); return None
        if lo is not None and (v <= lo if lo_open else v < lo):
            err("bad_param", f"'{key}' must be {'>' if lo_open else '>='} {lo}.", n["id"]); return None
        if hi is not None and v > hi:
            err("bad_param", f"'{key}' must be <= {hi}.", n["id"]); return None
        return v

    def choice(n, key, opts):
        if n.get("params", {}).get(key) not in opts:
            err("bad_param", f"'{key}' must be one of {sorted(opts)}.", n["id"]); return False
        return True

    for nid, n in byid.items():
        t = n["type"]
        if t == "ema":
            choice(n, "direction", {"above", "below"})
            f, s = num(n, "fast", 1, integer=True), num(n, "slow", 1, integer=True)
            if f is not None and s is not None and f >= s:
                warn("ema_fast_ge_slow", "EMA fast period is not smaller than slow.", nid)
        elif t == "rsi":
            choice(n, "is", {"above", "below"})
            num(n, "period", 2, integer=True); num(n, "level", 0, 100)
        elif t == "macd":
            choice(n, "cross", {"bullish", "bearish"})
            f, s = num(n, "fast", 1, integer=True), num(n, "slow", 1, integer=True)
            num(n, "signal", 1, integer=True)
            if f is not None and s is not None and f >= s:
                err("bad_param", "MACD fast must be smaller than slow.", nid)
        elif t == "session":
            p = n.get("params", {})
            ok = _is_hhmm(p.get("trade_from")) and _is_hhmm(p.get("trade_until"))
            if not ok:
                err("bad_param", "trade_from / trade_until must be HH:MM.", nid)
            elif hm(p["trade_from"]) >= hm(p["trade_until"]):
                err("bad_param", "trade_from must be before trade_until.", nid)
            sq = p.get("square_off")
            if sq:
                if not _is_hhmm(sq):
                    err("bad_param", "square_off must be HH:MM.", nid)
                elif ok and hm(sq) < hm(p["trade_until"]):
                    err("bad_param", "square_off must not be before trade_until.", nid)
        elif t in ("entry", "exit"):
            choice(n, "side", {"long", "short"})
            pct = num(n, "percent", 0, 100, lo_open=True)
            if n.get("params", {}).get("order") != "market":
                err("unsupported_order", "Only Market orders are supported in this version.", nid)
            if t == "exit" and pct is not None and pct < 100:
                warn("partial_exit", "Partial exits are not supported yet; treated as 100%.", nid)
        elif t == "risk_exit":
            choice(n, "kind", {"stop_loss", "take_profit", "trailing_stop"})
            choice(n, "basis", {"percent", "atr", "points"})
            choice(n, "applies_to", {"long", "short", "both"})
            num(n, "value", 0, lo_open=True)
            if "atr_period" in n.get("params", {}):
                num(n, "atr_period", 1, integer=True)
