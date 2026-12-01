// 04-steady.js - tải không đổi
// Chạy: k6 run -e MODE=hpa -e RUN=1 04-steady.js
import { sendOneRequest, THRESHOLDS, makeSummary } from './common.js';

const RPS = Number(__ENV.RPS || 60);           // số request mỗi giây
const DURATION = __ENV.DURATION || '10m';      // thời lượng

export const options = {
  scenarios: {
    steady: {
      executor: 'constant-arrival-rate', // giữ đúng RPS cố định
      rate: RPS,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 50,
      maxVUs: 1000,
    },
  },
  thresholds: THRESHOLDS,
};

export default function () {
  sendOneRequest();
}

export const handleSummary = makeSummary('steady');
