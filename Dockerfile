FROM python:3.12-slim

WORKDIR /app

# 安裝相依套件 (FastAPI & Uvicorn)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 複製後端與前端靜態資源
COPY backend/ ./backend/
COPY frontend/ ./frontend/
COPY main.py .

# 預先建立資料庫持久化目錄
RUN mkdir -p /app/data

# 環境變數：預設將資料庫放在 /app/data/aikuma.db 方便 NAS 掛載保存
ENV DB_PATH=/app/data/aikuma.db
ENV PYTHONUNBUFFERED=1

EXPOSE 8000

# 啟動伺服器 (正式環境關閉 reload 以節省記憶體與 CPU)
CMD ["uvicorn", "backend.app:app", "--host", "0.0.0.0", "--port", "8000"]
