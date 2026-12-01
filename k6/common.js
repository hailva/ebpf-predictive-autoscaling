// =====================================================
// common.js - Code dùng chung cho các kịch bản k6
// Mỗi "iteration" của k6 = đúng 1 request HTTP
// => tốc độ iteration/giây chính là RPS gửi vào frontend
// =====================================================
import http from 'k6/http';
import { check } from 'k6';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// [SỬA 1] Mặc định trỏ vào cụm K3s
export const BASE_URL = __ENV.BASE_URL || 'http://100.91.165.114:30080';

// [SỬA 2] MIX=home (mặc định): chỉ gọi trang chủ "/"
//         MIX=full: trộn thêm 30% request vào trang sản phẩm
const MIX = __ENV.MIX || 'home';

// [SỬA 3] Timeout 10 giây (mặc định của k6 là 60 giây)
const REQUEST_TIMEOUT = __ENV.TIMEOUT || '10s';

const PRODUCTS = [
  'OLJCESPC7Z', '66VCHSJNUP', '1YMWWN1N4O',
  'L9ECAV7KIM', '2ZYFJ3GM2N', '0PUK6V6EV0',
  'LS4PSXUNUM', '9SIQT8TOJO', '6E92ZMYYFZ',
];

function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function sendOneRequest() {
  let res;

  if (MIX === 'full' && Math.random() < 0.3) {
    res = http.get(
      `${BASE_URL}/product/${randomItem(PRODUCTS)}`,
      { tags: { name: 'product' }, timeout: REQUEST_TIMEOUT }
    );
  } else {
    res = http.get(
      `${BASE_URL}/`,
      { tags: { name: 'home' }, timeout: REQUEST_TIMEOUT }
    );
  }

  check(res, { 'status 200': (r) => r.status === 200 });
}

// Ngưỡng SLO: p95 < 250ms, lỗi < 1%
export const THRESHOLDS = {
  http_req_duration: ['p(95)<250'],
  http_req_failed: ['rate<0.01'],
};

// [SỬA 4] Tên file: ket_qua_<kịch_bản>_<MODE>_<RUN>.json
//         Lưu ngay thư mục hiện tại, không cần thư mục results/
export function makeSummary(scenarioName) {
  return function (data) {
    const mode = __ENV.MODE || 'test';
    const run = __ENV.RUN || '1';
    const file = `ket_qua_${scenarioName}_${mode}_${run}.json`;

    // Cảnh báo lượt chạy không hợp lệ
    const dropped = data.metrics.dropped_iterations
      ? data.metrics.dropped_iterations.values.count
      : 0;
    let warning = '';
    if (dropped > 0) {
      warning = `\n!!! CẢNH BÁO: dropped_iterations = ${dropped} -> lượt chạy KHÔNG HỢP LỆ, cần chạy lại !!!\n`;
    }

    return {
      stdout: textSummary(data, { indent: ' ', enableColors: false }) + warning,
      [file]: JSON.stringify(data, null, 2),
    };
  };
}
