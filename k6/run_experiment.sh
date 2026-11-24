#!/bin/bash
# =====================================================
# run_experiment.sh - Chạy 1 lượt thí nghiệm
# Cách dùng:  ./run_experiment.sh <mode> <kich_ban> <lan_chay>
#   mode     : static | hpa | keda_rps | predictive
#   kich_ban : 01-rampup | 02-spike | 03-wave
#   lan_chay : 1, 2, 3...
# Ví dụ:      BASE_URL=http://100.x.y.z:30080 ./run_experiment.sh hpa 02-spike 1
# =====================================================

MODE=$1
SCRIPT=$2
RUN=$3

if [ -z "$MODE" ] || [ -z "$SCRIPT" ] || [ -z "$RUN" ]; then
  echo "Cách dùng: $0 <mode> <01-rampup|02-spike|03-wave> <lan_chay>"
  exit 1
fi

if [ -z "$BASE_URL" ]; then
  echo "Chưa đặt BASE_URL. Ví dụ: export BASE_URL=http://100.x.y.z:30080"
  exit 1
fi

mkdir -p results
NAME="${MODE}_${SCRIPT}_run${RUN}"

# --- Ghi số Pod của frontend mỗi 2 giây (chạy nền) ---
# File này dùng để vẽ biểu đồ số Pod và tính thời gian scale
echo "time,ready_replicas" > results/${NAME}_pods.csv
(
  while true; do
    READY=$(kubectl get deploy frontend -n demo -o jsonpath='{.status.readyReplicas}' 2>/dev/null)
    echo "$(date +%s),${READY:-0}" >> results/${NAME}_pods.csv
    sleep 2
  done
) &
WATCHER_PID=$!

# --- Chạy k6 ---
echo ">>> Bắt đầu: $NAME lúc $(date)"
k6 run \
  -e BASE_URL=$BASE_URL -e MODE=$MODE -e RUN=$RUN \
  --out csv=results/${NAME}_timeseries.csv \
  ${SCRIPT}.js

# --- Dừng ghi số Pod ---
kill $WATCHER_PID 2>/dev/null
echo ">>> Xong: $NAME lúc $(date)"
echo ">>> Nghỉ 2 phút cho hệ thống về trạng thái ban đầu..."
sleep 120
