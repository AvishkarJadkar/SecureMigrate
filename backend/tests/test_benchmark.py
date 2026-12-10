"""Benchmark service: percentile stats and configurable message size."""

import pytest

from app.services import benchmark_service
from app.services.benchmark_service import _percentile


def test_percentile_nearest_rank():
    values = [float(v) for v in range(1, 101)]
    assert _percentile(values, 95) == 95.0
    assert _percentile(values, 50) == 50.0
    assert _percentile([3.0], 95) == 3.0


def test_run_benchmark_reports_p95_and_message_size():
    result = benchmark_service.run_benchmark(iterations=3, message_size=1024)
    assert result["iterations"] == 3
    assert result["message_size"] == 1024
    for algo in ("ecdsa", "mldsa"):
        data = result[algo]
        assert data["correctness_ok"] is True
        assert len(data["sign_times"]) == 3
        for op in ("keygen", "sign", "verify"):
            assert data[f"{op}_p95_ms"] >= data[f"{op}_median_ms"] >= 0
    assert result["mldsa"]["signature_size_bytes"] == 3309


def test_run_benchmark_rejects_bad_message_size():
    with pytest.raises(ValueError):
        benchmark_service.run_benchmark(iterations=1, message_size=0)


def test_summary_never_says_fractional_faster():
    import re

    result = benchmark_service.run_benchmark(iterations=2, message_size=32)
    summary = result["comparison"]["summary"]
    for value, word in re.findall(r"(\d+\.\d+)x (slower|faster)", summary):
        assert float(value) >= 1.0, summary
