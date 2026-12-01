import argparse
import csv
import json
import re
from collections import defaultdict
from pathlib import Path


# Tên kịch bản trong common.js và run_experiment.sh khác nhau:
# common.js: rampup, spike, wave
# run_experiment.sh: 01-rampup, 02-spike, 03-wave

SCENARIO_PREFIX = {
    "rampup": "01-rampup",
    "spike": "02-spike",
    "wave": "03-wave",
}

SUMMARY_PATTERN = re.compile(
    r"(?P<mode>.+)_(?P<scenario>rampup|spike|wave)_run(?P<run>\d+)\.json$"
)


def get_metric(data, metric_name, value_name):
    """Lấy một giá trị từ cấu trúc metrics của k6."""
    try:
        return data["metrics"][metric_name]["values"].get(value_name)
    except (KeyError, TypeError, AttributeError):
        return None


def read_summary(path):
    """Đọc file JSON summary của k6."""
    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)

    return {
        "requests": get_metric(data, "http_reqs", "count"),
        "request_rate": get_metric(data, "http_reqs", "rate"),
        "avg_latency_ms": get_metric(data, "http_req_duration", "avg"),
        "p95_latency_ms": get_metric(data, "http_req_duration", "p(95)"),
        "p99_latency_ms": get_metric(data, "http_req_duration", "p(99)"),
        "max_latency_ms": get_metric(data, "http_req_duration", "max"),
        "failed_rate": get_metric(data, "http_req_failed", "rate"),
    }


def read_pods(path):
    """Đọc số lượng Pod Ready được ghi lại trong file CSV."""
    samples = []

    if not path.exists():
        return samples

    with path.open("r", encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)

        for row in reader:
            try:
                timestamp = float(row["time"])
                replicas = int(row["ready_replicas"] or 0)

                samples.append({
                    "time": timestamp,
                    "replicas": replicas,
                })
            except (KeyError, ValueError, TypeError):
                continue

    return samples


def analyze_pods(samples):
    """Tính các thông số cơ bản về quá trình thay đổi số Pod."""
    if not samples:
        return {
            "initial_pods": None,
            "min_pods": None,
            "max_pods": None,
            "avg_pods": None,
            "scale_up_delay_sec": None,
            "scale_down_delay_sec": None,
            "pod_samples": 0,
        }

    samples.sort(key=lambda item: item["time"])

    initial = samples[0]["replicas"]
    min_pods = min(item["replicas"] for item in samples)
    max_pods = max(item["replicas"] for item in samples)

    avg_pods = sum(item["replicas"] for item in samples) / len(samples)

    scale_up_delay = None
    scale_down_delay = None

    # Thời điểm đầu tiên số Pod Ready tăng cao hơn mức ban đầu
    for item in samples:
        if item["replicas"] > initial:
            scale_up_delay = item["time"] - samples[0]["time"]
            break

    # Thời điểm số Pod quay về mức ban đầu sau khi đã đạt đỉnh
    peak_index = max(
        range(len(samples)),
        key=lambda index: samples[index]["replicas"]
    )

    if max_pods > initial:
        for item in samples[peak_index + 1:]:
            if item["replicas"] <= initial:
                scale_down_delay = item["time"] - samples[peak_index]["time"]
                break

    return {
        "initial_pods": initial,
        "min_pods": min_pods,
        "max_pods": max_pods,
        "avg_pods": round(avg_pods, 2),
        "scale_up_delay_sec": (
            round(scale_up_delay, 2)
            if scale_up_delay is not None else None
        ),
        "scale_down_delay_sec": (
            round(scale_down_delay, 2)
            if scale_down_delay is not None else None
        ),
        "pod_samples": len(samples),
    }


def find_pod_file(results_dir, mode, scenario, run):
    """Tìm file CSV Pod tương ứng với file summary JSON."""
    prefix = SCENARIO_PREFIX[scenario]
    filename = f"{mode}_{prefix}_run{run}_pods.csv"

    return results_dir / filename


def analyze_run(summary_path, results_dir):
    """Phân tích một lần chạy thí nghiệm."""
    match = SUMMARY_PATTERN.match(summary_path.name)

    if not match:
        return None

    mode = match.group("mode")
    scenario = match.group("scenario")
    run = match.group("run")

    metrics = read_summary(summary_path)

    pod_path = find_pod_file(
        results_dir,
        mode,
        scenario,
        run
    )

    pod_metrics = analyze_pods(read_pods(pod_path))

    return {
        "mode": mode,
        "scenario": scenario,
        "run": int(run),
        **metrics,
        **pod_metrics,
    }


def write_csv(path, rows):
    """Ghi danh sách kết quả thành file CSV."""
    if not rows:
        print(f"[WARNING] Không có dữ liệu để ghi: {path}")
        return

    fieldnames = list(rows[0].keys())

    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def aggregate_results(rows):
    """Tính giá trị trung bình theo mode và scenario."""
    groups = defaultdict(list)

    for row in rows:
        groups[(row["mode"], row["scenario"])].append(row)

    aggregated = []

    numeric_fields = [
        "requests",
        "request_rate",
        "avg_latency_ms",
        "p95_latency_ms",
        "p99_latency_ms",
        "max_latency_ms",
        "failed_rate",
        "avg_pods",
        "max_pods",
        "scale_up_delay_sec",
        "scale_down_delay_sec",
    ]

    for (mode, scenario), items in sorted(groups.items()):
        result = {
            "mode": mode,
            "scenario": scenario,
            "number_of_runs": len(items),
        }

        for field in numeric_fields:
            values = [
                item[field]
                for item in items
                if isinstance(item.get(field), (int, float))
            ]

            result[f"avg_{field}"] = (
                round(sum(values) / len(values), 4)
                if values else None
            )

        aggregated.append(result)

    return aggregated


def main():
    parser = argparse.ArgumentParser(
        description="Tổng hợp kết quả thí nghiệm autoscaling."
    )

    parser.add_argument(
        "--results-dir",
        default="k6/results",
        help="Thư mục chứa kết quả k6. Mặc định: k6/results"
    )

    args = parser.parse_args()

    results_dir = Path(args.results_dir)

    if not results_dir.exists():
        print(f"[ERROR] Không tìm thấy thư mục: {results_dir}")
        return

    summary_files = sorted(results_dir.glob("*.json"))

    if not summary_files:
        print("[ERROR] Không tìm thấy file JSON kết quả.")
        return

    rows = []

    for summary_path in summary_files:
        result = analyze_run(summary_path, results_dir)

        if result is None:
            continue

        rows.append(result)

        print(
            f"[OK] {result['mode']} - "
            f"{result['scenario']} - "
            f"Run {result['run']}"
        )

    if not rows:
        print("[ERROR] Không tìm thấy file JSON có tên hợp lệ.")
        return

    summary_path = results_dir / "summary.csv"
    aggregate_path = results_dir / "aggregate.csv"

    write_csv(summary_path, rows)

    aggregated = aggregate_results(rows)
    write_csv(aggregate_path, aggregated)

    print("\n========== HOÀN TẤT ==========")
    print(f"Số lần chạy được phân tích: {len(rows)}")
    print(f"Kết quả chi tiết: {summary_path}")
    print(f"Kết quả trung bình: {aggregate_path}")


if __name__ == "__main__":
    main()
