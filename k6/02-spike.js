// =====================================================
// KỊCH BẢN 2: SPIKE (tải tăng vọt - giống Flash Sale)
// Mục đích: đây là kịch bản QUAN TRỌNG NHẤT của đồ án.
// Tải nhảy từ 10 lên 200 RPS (gấp 20 lần) chỉ trong 5 giây.
// HPA sẽ phản ứng chậm (cold start), Predictive Scaler kỳ vọng nhanh hơn.
// Tổng thời gian: ~9 phút
// Chạy: k6 run -e BASE_URL=http://100.x.y.z:30080 -e MODE=predictive -e RUN=1 02-spike.js
// =====================================================
import { sendOneRequest, THRESHOLDS, makeSummary } from './common.js';

const BASE = Number(__ENV.BASE_RPS || 10);   // tải nền
const SPIKE = Number(__ENV.SPIKE_RPS || 200); // tải đỉnh

export const options = {
  scenarios: {
    spike: {
      executor: 'ramping-arrival-rate',
      startRate: BASE,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 1500, // khi server chậm, cần nhiều VU hơn để giữ đúng RPS
      stages: [
        { duration: '1m', target: BASE },    // 1. Tải nền ổn định (để hệ thống "nguội")
        { duration: '5s', target: SPIKE },   // 2. SPIKE: tăng vọt trong 5 giây
        { duration: '2m', target: SPIKE },   // 3. Giữ tải đỉnh
        { duration: '5s', target: BASE },    // 4. Tải rớt đột ngột
        { duration: '6m', target: BASE },    // 5. Quan sát scale-in (giảm Pod)
      ],
    },
  },
  thresholds: THRESHOLDS,
};

export default function () {
  sendOneRequest();
}

export const handleSummary = makeSummary('spike');
