#!/bin/bash

# BiteBuddy CRM - Stop All Services Script
# This script gracefully and precisely stops all 4 active services using saved PIDs and port listeners.

echo "🛑 Stopping BiteBuddy CRM - All Services"
echo "========================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color
 
# Function to kill process on a specific port
kill_port() {
    if lsof -i :$1 > /dev/null 2>&1; then
        echo -e "${YELLOW}Releasing port $1...${NC}"
        lsof -ti :$1 | xargs kill -9 2>/dev/null
        echo -e "${GREEN}✓ Port $1 freed${NC}"
    else
        echo -e "${GREEN}✓ Port $1 is already free${NC}"
    fi
}

# 1. Terminate using saved PIDs if available
if [ -f .pids ]; then
    echo -e "${YELLOW}Reading saved process IDs...${NC}"
    while read -r pid; do
        if ps -p "$pid" > /dev/null 2>&1; then
            echo -e "${YELLOW}Stopping process $pid...${NC}"
            kill -9 "$pid" 2>/dev/null
        fi
    done < .pids
    rm -f .pids
    echo -e "${GREEN}✓ Process IDs cleaned up${NC}"
    echo ""
fi

# 2. Release ports explicitly to guarantee shutdown success
echo -e "${YELLOW}Ensuring all target ports are fully freed...${NC}"
kill_port 3000  # Backend API
kill_port 5173  # Guest PWA Frontend
kill_port 5174  # Chef Dashboard
kill_port 5175  # Admin Panel
kill_port 5176  # Online Portal Frontend

echo ""
echo "========================================"
echo -e "${GREEN}✓ All services stopped successfully!${NC}"
echo "========================================"
echo ""
echo "📋 Summary of Freed Resources:"
echo "   • Backend API      (Port 3000) - Offline"
echo "   • Guest PWA        (Port 5173) - Offline"
echo "   • Chef KDS         (Port 5174) - Offline"
echo "   • Admin Dashboard  (Port 5175) - Offline"
echo "   • Online Portal    (Port 5176) - Offline"
echo ""
echo "🚀 To restart all services, run:"
echo "   ./start-all.sh"
echo ""
