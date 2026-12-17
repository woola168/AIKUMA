import uvicorn
import os
import sys

# 將目前專案路徑加入 sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

if sys.platform == "win32":
    import io
    if hasattr(sys.stdout, 'buffer'):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    if hasattr(sys.stderr, 'buffer'):
        sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

if __name__ == "__main__":
    print("=" * 55)
    print("🐾 正在啟動「AI 振源幫幫我」待辦事項系統...")
    print("🐾 本地訪問網址: http://localhost:8000")
    print("🐾 區網訪問網址: http://0.0.0.0:8000")
    print("=" * 55)
    uvicorn.run("backend.app:app", host="0.0.0.0", port=8000, reload=True)
