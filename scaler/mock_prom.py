import time

from fastapi import FastAPI

app = FastAPI()
STATE = {"now": 5.0, "prev": 5.0, "p95": 0.05}


@app.get("/set")
def set_state(now: float, prev: float, p95: float):
    STATE.update(now=now, prev=prev, p95=p95)
    return STATE


@app.get("/api/v1/query")
def query(query: str):
    if "histogram_quantile" in query:
        val = STATE["p95"]
    elif "offset" in query:
        val = STATE["prev"]
    else:
        val = STATE["now"]
    return {
        "status": "success",
        "data": {
            "resultType": "vector",
            "result": [{"metric": {}, "value": [time.time(), str(val)]}],
        },
    }
