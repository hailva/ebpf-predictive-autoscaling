// =====================================================
// common.js - Code dùng chung cho 3 kịch bản k6
// Mỗi "iteration" của k6 = đúng 1 request HTTP
// => tốc độ iteration/giây chính là RPS gửi vào frontend
// =====================================================
import http from 'k6/http';
import { check } from 'k6';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// Địa chỉ frontend: IP Tailscale của Máy A + NodePort 30080
// Chạy: k6 run -e BASE_URL=http://100.x.y.z:30080 02-spike.js
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:30080';

// Các mã sản phẩm có sẵn trong Google Online Boutique
const PRODUCTS = [
  'OLJCESPC7Z', '66VCHSJNUP', '1YMWWN1N4O',
  'L9ECAV7KIM', '2ZYFJ3GM2N', '0PUK6V6EV0',
  'LS4PSXUNUM', '9SIQT8TOJO', '6E92ZMYYFZ',
];

// Chọn ngẫu nhiên 1 phần tử trong mảng
function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Gửi 1 request giả lập hành vi người dùng:
//   50% xem trang chủ, 35% xem sản phẩm, 10% xem giỏ hàng, 5% thêm vào giỏ
export function sendOneRequest() {
  const dice = Math.random();
  let res;

  if (dice < 0.5) {
    res = http.get(`${BASE_URL}/`, { tags: { name: 'home' } });
  } else if (dice < 0.85) {
    res = http.get(`${BASE_URL}/product/${randomItem(PRODUCTS)}`, { tags: { name: 'product' } });
  } else if (dice < 0.95) {
    res = http.get(`${BASE_URL}/cart`, { tags: { name: 'cart_view' } });
  } else {
    res = http.post(
      `${BASE_URL}/cart`,
      { product_id: randomItem(PRODUCTS), quantity: '1' },
      { tags: { name: 'cart_add' } }
    );
  }

  // Coi là thành công nếu mã trả về < 400
  check(res, { 'status < 400': (r) => r.status < 400 });
}

// Ngưỡng SLO của đồ án: p95 < 250ms, lỗi < 1%
// Nếu vi phạm, k6 vẫn chạy hết kịch bản (không dừng giữa chừng)
export const THRESHOLDS = {
  http_req_duration: ['p(95)<250', 'p(99)<1000'],
  http_req_failed: ['rate<0.01'],
};

// Sau khi chạy xong, lưu kết quả ra file JSON để Python gom lại
// Tên file: results/<MODE>_<SCENARIO>_run<RUN>.json
export function makeSummary(scenarioName) {
  return function (data) {
    const mode = __ENV.MODE || 'test';
    const run = __ENV.RUN || '1';
    const file = `results/${mode}_${scenarioName}_run${run}.json`;
    return {
      stdout: textSummary(data, { indent: ' ', enableColors: false }),
      [file]: JSON.stringify(data, null, 2),
    };
  };
}
