#!/usr/bin/env bash
set -e

echo "========================================="
echo "  Gridlock 2.0 — Parking Intelligence"
echo "========================================="

# Backend
echo ""
echo "[1/2] Starting FastAPI backend on http://localhost:8000 ..."
echo "      (First run: loading ~298k records + running ML pipeline, ~30s)"
cd backend
pip install -r requirements.txt -q
uvicorn main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
cd ..

# Wait for backend to be ready
echo "      Waiting for backend to start..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:8000/health > /dev/null 2>&1; then
    echo "      Backend ready!"
    break
  fi
  sleep 2
done

# Frontend
echo ""
echo "[2/2] Starting React frontend on http://localhost:5173 ..."
cd frontend
npm install -q
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "========================================="
echo "  App running at: http://localhost:5173"
echo "  API running at: http://localhost:8000"
echo "  API docs at:    http://localhost:8000/docs"
echo "========================================="
echo ""
echo "Press Ctrl+C to stop both servers"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
