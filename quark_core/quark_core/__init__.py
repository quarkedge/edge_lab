"""Quark core: strategy IR, validation, and the shared backtest execution engine."""
from .validate import validate, Issue, StrategyError
from .engine import run_backtest, BacktestResult
from .costs import CostConfig, charges

__all__ = ["validate", "Issue", "StrategyError", "run_backtest", "BacktestResult", "CostConfig", "charges"]
