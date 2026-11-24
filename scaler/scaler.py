import math
import os

import requests
from fastapi import FastAPI

app = FastAPI()

# ===== Cấu hình (có thể đổi bằng biến môi trường) =====
PROM_URL = os.getenv(
    "PROM_URL",
    "http://prometheus-kube-prometheus-prometheus.monitoring.svc.cluster.local:9090",
)
SERVICE = "frontend"
RATE_WINDOW = os.getenv("RATE_WINDOW", "1m")   # cửa sổ rate, xem ghi chú bên dưới
LOOKBACK = "15s"                               # so sánh với 15 giây trước
RPS_PER_POD = float(os.getenv("RPS_PER_POD", "30"))
SLO_P95 = float(os.getenv("SLO_P95", "0.25"))  # giây
MAX_PODS = int(os.getenv("MAX_PODS", "10"))
HE_SO_DU_BAO = float(os.getenv("HE_SO_DU_BAO", "1.5"))
TIMEOUT = 3


def query_prom(promql: str) -> float:
    r = requests.get(f"{PROM_URL}/api/v1/query", params={"query": promql}, timeout=TIMEOUT)
    r.raise_for_status()
    result = r.json()["data"]["result"]
    if not result:
        return 0.0
    value = float(result[0]["value"][1])
    return 0.0 if math.isnan(value) else value


def rps_query(offset: str = "") -> str:
    off = f" offset {offset}" if offset else ""
    return (
        f'sum(rate(hubble_http_requests_total{{destination_workload="{SERVICE}"}}'
        f"[{RATE_WINDOW}]{off}))"
    )


P95_QUERY = (
    "histogram_quantile(0.95, sum(rate(hubble_http_request_duration_seconds_bucket"
    f'{{destination_workload="{SERVICE}"}}[{RATE_WINDOW}])) by (le))'
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/predict")
def predict():
    rps_now = query_prom(rps_query())
    rps_prev = query_prom(rps_query(LOOKBACK))
    p95 = query_prom(P95_QUERY)

    xu_huong = max(0.0, rps_now - rps_prev)
    rps_du_bao = rps_now + HE_SO_DU_BAO * xu_huong

    pods = math.ceil(rps_du_bao / RPS_PER_POD) if rps_du_bao > 0 else 1
    if p95 > SLO_P95:
        pods += 1
    pods = max(1, min(MAX_PODS, pods))

    return {
        "desired_replicas": pods,
        "rps_now": rps_now,
        "rps_prev": rps_prev,
        "rps_du_bao": round(rps_du_bao, 2),
        "p95": p95,
    }
