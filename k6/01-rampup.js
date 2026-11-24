// =====================================================
// KỊCH BẢN 1: RAMP-UP (tải tăng dần đều)
// Mục đích: kiểm tra hệ thống co giãn khi tải tăng ĐỀU.
// Đây là kịch bản "dễ" nhất, HPA thường xử lý được.
// Tổng thời gian: ~7 phút
// Chạy: k6 run -e BASE_URL=http://100.x.y.z:30080 -e MODE=hpa -e RUN=1 01-rampup.js
// =====================================================
import { sendOneRequest, THRESHOLDS, makeSummary } from './common.js';

// Đỉnh tải (RPS), có thể đổi bằng -e PEAK=150
const PEAK = Number(__ENV.PEAK || 100);

export const options = {
  scenarios: {
    rampup: {
      executor: 'ramping-arrival-rate', // điều khiển trực tiếp số request/giây
      startRate: 5,                     // bắt đầu 5 RPS
      timeUnit: '1s',
      preAllocatedVUs: 50,              // số user ảo cấp sẵn
      maxVUs: 1000,                     // tối đa nếu server chậm
      stages: [
        { duration: '1m', target: Math.round(PEAK * 0.2) }, // khởi động
        { duration: '1m', target: Math.round(PEAK * 0.5) }, // tăng lên 50%
        { duration: '1m', target: PEAK },                   // tăng lên đỉnh
        { duration: '2m', target: PEAK },                   // giữ ở đỉnh
        { duration: '1m', target: Math.round(PEAK * 0.2) }, // giảm tải
        { duration: '1m', target: 5 },                      // về mức nền (xem scale-in)
      ],
    },
  },
  thresholds: THRESHOLDS,
};

export default function () {
  sendOneRequest();
}

export const handleSummary = makeSummary('rampup');
