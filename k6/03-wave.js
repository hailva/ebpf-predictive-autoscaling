// =====================================================
// KỊCH BẢN 3: WAVE (tải dao động lên xuống như sóng)
// Mục đích: kiểm tra hệ thống có bị "flapping" (tăng giảm Pod liên tục)
// và có lãng phí tài nguyên khi tải dao động không.
// 3 chu kỳ, mỗi chu kỳ 100 giây. Tổng thời gian: ~5 phút
// Chạy: k6 run -e BASE_URL=http://100.x.y.z:30080 -e MODE=static -e RUN=1 03-wave.js
// =====================================================
import { sendOneRequest, THRESHOLDS, makeSummary } from './common.js';

const LOW = Number(__ENV.LOW_RPS || 20);   // đáy sóng
const HIGH = Number(__ENV.HIGH_RPS || 120); // đỉnh sóng
const CYCLES = 3;                           // số chu kỳ sóng

// Tạo danh sách các giai đoạn (stages) bằng vòng lặp
// Mỗi chu kỳ: 40s đi lên -> 10s giữ đỉnh -> 40s đi xuống -> 10s giữ đáy
function buildWaveStages() {
  const stages = [];
  for (let i = 0; i < CYCLES; i++) {
    stages.push({ duration: '40s', target: HIGH }); // đi lên
    stages.push({ duration: '10s', target: HIGH }); // giữ đỉnh
    stages.push({ duration: '40s', target: LOW });  // đi xuống
    stages.push({ duration: '10s', target: LOW });  // giữ đáy
  }
  return stages;
}

export const options = {
  scenarios: {
    wave: {
      executor: 'ramping-arrival-rate',
      startRate: LOW,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 1000,
      stages: buildWaveStages(),
    },
  },
  thresholds: THRESHOLDS,
};

export default function () {
  sendOneRequest();
}

export const handleSummary = makeSummary('wave');
