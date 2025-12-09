#!/bin/bash
# Video Pipeline - Start Script

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}Starting Video Pipeline...${NC}\n"

# Check dependencies
command -v ffmpeg >/dev/null 2>&1 || { echo -e "${RED}FFmpeg not found. Install with: brew install ffmpeg${NC}"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo -e "${RED}Python3 not found${NC}"; exit 1; }
command -v node >/dev/null 2>&1 || { echo -e "${RED}Node.js not found${NC}"; exit 1; }

# Get script directory
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# Create storage directories
mkdir -p storage/{uploads,temp,outputs}

# Setup and start backend
echo -e "${GREEN}Setting up backend...${NC}"
cd backend

if [ ! -d "venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv venv
fi

source venv/bin/activate
pip install -r requirements.txt -q

echo -e "${GREEN}Starting FastAPI backend...${NC}"
uvicorn app.main:app --reload --port 8000 &
BACKEND_PID=$!
cd ..

# Setup and start frontend
echo -e "${GREEN}Setting up frontend...${NC}"
cd frontend

if [ ! -d "node_modules" ]; then
    echo "Installing npm dependencies..."
    npm install
fi

echo -e "${GREEN}Starting Vite frontend...${NC}"
npm run dev &
FRONTEND_PID=$!
cd ..

# Wait for services to start
sleep 3

echo -e "\n${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ Frontend:${NC}  http://localhost:5173"
echo -e "${GREEN}✓ Backend:${NC}   http://localhost:8000"
echo -e "${GREEN}✓ API Docs:${NC}  http://localhost:8000/docs"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "\nPress Ctrl+C to stop all services\n"

# Cleanup on exit
cleanup() {
    echo -e "\n${BLUE}Stopping services...${NC}"
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Wait for processes
wait
