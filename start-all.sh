#!/bin/bash

# BiteBuddy CRM - Start All Services Script
# This script starts all 4 services (Backend + 3 Frontend apps) sequentially and safely.

echo "🚀 Starting BiteBuddy CRM - All Services"
echo "========================================"
echo ""

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Function to check if port is in use
check_port() {
    lsof -i :$1 > /dev/null 2>&1
    return $?
}

# Function to kill process on port
kill_port() {
    echo -e "${YELLOW}Killing process on port $1...${NC}"
    lsof -ti :$1 | xargs kill -9 2>/dev/null
    sleep 1
}

# Function to check and install dependencies
verify_dependencies() {
    local dir=$1
    echo -e "${BLUE}Verifying dependencies in $dir...${NC}"
    if [ ! -d "$dir/node_modules" ]; then
        echo -e "${YELLOW}⚠️ node_modules not found in $dir. Running npm install...${NC}"
        cd "$dir"
        npm install
        cd "$SCRIPT_DIR"
        echo -e "${GREEN}✓ Dependencies installed in $dir${NC}"
    else
        echo -e "${GREEN}✓ Dependencies already present in $dir${NC}"
    fi
}

# Function to wait for backend to be healthy
wait_for_backend() {
    local url="http://localhost:3000/health"
    local max_attempts=30
    local attempt=1
    
    echo -e "${YELLOW}Waiting for Backend API to be ready...${NC}"
    while [ $attempt -le $max_attempts ]; do
        if curl -s "$url" > /dev/null 2>&1; then
            echo -e "${GREEN}✓ Backend API is ready!${NC}"
            return 0
        fi
        sleep 1
        attempt=$((attempt + 1))
    done
    
    echo -e "${RED}❌ Backend API failed to start in time. Check logs/backend.log${NC}"
    return 1
}

# Clean up any existing processes on target ports
echo -e "${YELLOW}Cleaning up existing processes...${NC}"
if check_port 3000; then kill_port 3000; fi
if check_port 5173; then kill_port 5173; fi
if check_port 5174; then kill_port 5174; fi
if check_port 5175; then kill_port 5175; fi
if check_port 5176; then kill_port 5176; fi

echo ""
echo -e "${GREEN}✓ Port cleanup complete${NC}"
echo ""

# Verify node_modules in all subprojects
verify_dependencies "backend"
verify_dependencies "frontend"
verify_dependencies "chef-dashboard"
verify_dependencies "admin-panel"
verify_dependencies "online-portal"

# Create logs directory
mkdir -p logs

# Start Backend API
echo ""
echo -e "${BLUE}[1/5] Starting Backend API...${NC}"
cd backend
npm run dev > ../logs/backend.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}✓ Backend API started (PID: $BACKEND_PID)${NC}"
echo "   URL: http://localhost:3000"
echo "   Logs: logs/backend.log"
cd "$SCRIPT_DIR"
wait_for_backend

# Start Background Worker
echo ""
echo -e "${BLUE}[1.5] Starting Background Worker...${NC}"
cd backend
npx ts-node src/worker.ts > ../logs/worker.log 2>&1 &
WORKER_PID=$!
echo -e "${GREEN}✓ Background Worker started (PID: $WORKER_PID)${NC}"
echo "   Logs: logs/worker.log"
cd "$SCRIPT_DIR"

# Start Frontend (Guest PWA)
echo ""
echo -e "${BLUE}[2/5] Starting Frontend (Guest PWA)...${NC}"
cd frontend
npm run dev -- --host > ../logs/frontend.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}✓ Frontend started (PID: $FRONTEND_PID)${NC}"
echo "   URL: http://localhost:5173"
echo "   Logs: logs/frontend.log"
cd "$SCRIPT_DIR"
sleep 3

# Start Chef Dashboard
echo ""
echo -e "${BLUE}[3/5] Starting Chef Dashboard...${NC}"
cd chef-dashboard
npm run dev -- --host > ../logs/chef-dashboard.log 2>&1 &
CHEF_PID=$!
echo -e "${GREEN}✓ Chef Dashboard started (PID: $CHEF_PID)${NC}"
echo "   URL: http://localhost:5174"
echo "   Logs: logs/chef-dashboard.log"
cd "$SCRIPT_DIR"
sleep 3

# Start Admin Panel
echo ""
echo -e "${BLUE}[4/5] Starting Admin Panel...${NC}"
cd admin-panel
npm run dev -- --host > ../logs/admin-panel.log 2>&1 &
ADMIN_PID=$!
echo -e "${GREEN}✓ Admin Panel started (PID: $ADMIN_PID)${NC}"
echo "   URL: http://localhost:5175"
echo "   Logs: logs/admin-panel.log"
cd "$SCRIPT_DIR"
sleep 3

# Start Online Portal (Order, Table & Banquet Reservations)
echo ""
echo -e "${BLUE}[5/5] Starting Online Portal...${NC}"
cd online-portal
npm run dev -- --host > ../logs/online-portal.log 2>&1 &
ONLINE_PORTAL_PID=$!
echo -e "${GREEN}✓ Online Portal started (PID: $ONLINE_PORTAL_PID)${NC}"
echo "   URL: http://localhost:5176"
echo "   Logs: logs/online-portal.log"
cd "$SCRIPT_DIR"

# Save PIDs to file for stop script
echo "$BACKEND_PID" > .pids
echo "$WORKER_PID" >> .pids
echo "$FRONTEND_PID" >> .pids
echo "$CHEF_PID" >> .pids
echo "$ADMIN_PID" >> .pids
echo "$ONLINE_PORTAL_PID" >> .pids

# Wait for services to start
echo ""
echo -e "${YELLOW}Waiting for services to initialize...${NC}"
sleep 5

# Health checks
echo ""
echo "🔍 Checking service health..."
echo "========================================"

# Check Backend
if curl -s http://localhost:3000/health > /dev/null 2>&1 || curl -s http://localhost:3000/api/v1/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Backend API: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Backend API: Starting... (check logs/backend.log)${NC}"
fi

# Check Background Worker
if ps -p "$WORKER_PID" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Background Worker: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Background Worker: Stopped (check logs/worker.log)${NC}"
fi

# Check Frontend
if curl -s http://localhost:5173 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Frontend: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Frontend: Starting... (check logs/frontend.log)${NC}"
fi

# Check Chef Dashboard
if curl -s http://localhost:5174 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Chef Dashboard: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Chef Dashboard: Starting... (check logs/chef-dashboard.log)${NC}"
fi

# Check Admin Panel
if curl -s http://localhost:5175 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Admin Panel: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Admin Panel: Starting... (check logs/admin-panel.log)${NC}"
fi

# Check Online Portal
if curl -s http://localhost:5176 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Online Portal: Running${NC}"
else
    echo -e "${YELLOW}⚠️ Online Portal: Starting... (check logs/online-portal.log)${NC}"
fi

echo ""
echo "========================================"
echo -e "${GREEN}🎉 All services started successfully!${NC}"
echo "========================================"
echo ""
echo "📱 Access your applications:"
LOCAL_IP=$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || echo "")
if [ -n "$LOCAL_IP" ]; then
  echo "   • Guest PWA (Customers):  http://localhost:5173  (Mobile: http://$LOCAL_IP:5173)"
  echo "   • Chef Dashboard:         http://localhost:5174  (Mobile: http://$LOCAL_IP:5174)"
  echo "   • Admin Panel:            http://localhost:5175  (Mobile: http://$LOCAL_IP:5175)"
  echo "   • Online Portal:          http://localhost:5176  (Mobile: http://$LOCAL_IP:5176)"
  echo "   • Backend API:            http://localhost:3000  (Mobile: http://$LOCAL_IP:3000)"
else
  echo "   • Guest PWA (Customers):  http://localhost:5173"
  echo "   • Chef Dashboard:         http://localhost:5174"
  echo "   • Admin Panel:            http://localhost:5175"
  echo "   • Online Portal:          http://localhost:5176"
  echo "   • Backend API:            http://localhost:3000"
fi
echo ""
echo "👥 Quick Entry Routes:"
echo "   • Customer Entrance Lobby: http://localhost:5173/lobby"
echo "   • Dine-in Table 01 Scan:  http://localhost:5173/scan/1"
echo ""
echo "🛑 To stop all services, run:"
echo "   ./stop-all.sh"
echo ""
if [ -t 1 ]; then
  tail -f logs/*.log
fi
exit 0
