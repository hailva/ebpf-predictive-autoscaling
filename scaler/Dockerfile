FROM python:3.11-slim

WORKDIR /app

# Không tạo file bytecode và hiển thị log ngay lập tức
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Cài đặt thư viện
COPY requirements.txt .

RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Chỉ đưa scaler.py vào image triển khai
COPY scaler.py .

# FastAPI sử dụng cổng 8000
EXPOSE 8000

# Khởi chạy ứng dụng
CMD ["uvicorn", "scaler:app", "--host", "0.0.0.0", "--port", "8000"]
