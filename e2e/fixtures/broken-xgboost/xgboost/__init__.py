"""
End-to-end test stub, put first on PYTHONPATH of the *degraded* backend only.

It makes ``import xgboost`` fail the same way a missing or blocked native
XGBoost library does, so the real API runs with XGBoost unavailable while all
other models load normally.
"""

raise ImportError("simulated for the degraded e2e scenario: XGBoost unavailable")
