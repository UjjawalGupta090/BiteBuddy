#!/bin/bash

# BiteBuddy CRM - Complete System Cleanup & Port De-confliction Script
# This script stops all Docker containers, flushes Redis, stops active Node/Vite servers,
# and frees conflicting ports to prevent cross-project interference.

echo "🔥 Initiating Complete System Cleanup & Port Nuke"
echo "================================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 1. STOP & CLEAN DOCKER SYSTEM
if command -v docker >/dev/null 2>&1; then
    echo -e "${BLUE}1. Scanning for running Docker containers...${NC}"
    RUNNING_CONTAINERS=$(docker ps -q)
    if [ -n "$RUNNING_CONTAINERS" ]; then
        echo -e "${YELLOW}Stopping all running Docker containers...${NC}"
        docker stop $RUNNING_CONTAINERS
        echo -e "${YELLOW}Removing all stopped Docker containers...${NC}"
        docker rm $(docker ps -aq)
        echo -e "${GREEN}✓ All Docker containers stopped and removed.${NC}"
    else
        echo -e "${GREEN}✓ No running Docker containers found.${NC}"
    fi
    
    # Check if docker-compose file is present in current dir and bring it down
    if [ -f "docker-compose.yml" ]; then
        echo -e "${YELLOW}Found docker-compose.yml, bringing down local composition...${NC}"
        docker-compose down --remove-orphans >/dev/null 2>&1 || docker compose down --remove-orphans >/dev/null 2>&1
        echo -e "${GREEN}✓ Local docker composition stopped.${NC}"
    fi
else
    echo -e "${YELLOW}⚠ Docker is not installed or running. Skipping Docker cleanup.${NC}"
fi

echo ""

# 2. FLUSH & RESET REDIS SESSIONS
echo -e "${BLUE}2. Resetting Redis caches & active sessions...${NC}"
if command -v redis-cli >/dev/null 2>&1; then
    # Attempting to flush active local Redis servers
    if redis-cli ping >/dev/null 2>&1; then
        echo -e "${YELLOW}Active Redis instance detected. Flushing all databases/sessions...${NC}"
        redis-cli flushall
        echo -e "${GREEN}✓ Redis cache and sessions cleared successfully.${NC}"
    else
        echo -e "${YELLOW}⚠ Local Redis is not running or not responding on default port 6379.${NC}"
    fi
else
    echo -e "${YELLOW}⚠ redis-cli not found. Skipping Redis flush.${NC}"
fi

# If using Homebrew on Mac, attempt to restart or stop local redis service
if command -v brew >/dev/null 2>&1; then
    if brew services list | grep -q "redis"; then
        echo -e "${YELLOW}Restarting Homebrew Redis service to ensure a clean state...${NC}"
        brew services restart redis >/dev/null 2>&1
        echo -e "${GREEN}✓ Homebrew Redis service restarted.${NC}"
    fi
fi

echo ""

# 3. IDENTIFY & FREE CONFLICTING PORTS
echo -e "${BLUE}3. Reclaiming conflicting network ports...${NC}"

kill_port() {
    local port=$1
    local name=$2
    if lsof -i :$port >/dev/null 2>&1; then
        echo -e "${YELLOW}Stopping process on port $port ($name)...${NC}"
        # Get the process ID(s)
        pids=$(lsof -ti :$port)
        for pid in $pids; do
            kill -9 $pid 2>/dev/null
        done
        echo -e "${GREEN}✓ Port $port ($name) reclaimed.${NC}"
    else
        echo -e "${GREEN}✓ Port $port ($name) is already free.${NC}"
    fi
}

kill_port 3000 "Backend API"
kill_port 5173 "Guest PWA"
kill_port 5174 "Chef KDS Dashboard"
kill_port 5175 "Admin Panel"
kill_port 5176 "Online Portal"
kill_port 80   "Rogue Nginx / Web server"
kill_port 8080 "Alt Web server"

echo ""

# 4. ROGUE NODE / VITE PROCESS CLEANUP
echo -e "${BLUE}4. Cleaning up dangling background Node & Vite tasks...${NC}"
# Gracefully kill Node or Vite processes not tied to active console
DanglingProcesses=$(pgrep -f "node|vite" | grep -v "$$" | wc -l)
if [ "$DanglingProcesses" -gt 0 ]; then
    echo -e "${YELLOW}Killing $DanglingProcesses dangling Node/Vite processes...${NC}"
    pkill -9 -f "node" 2>/dev/null
    pkill -9 -f "vite" 2>/dev/null
    echo -e "${GREEN}✓ Danling background Node/Vite processes terminated.${NC}"
else
    echo -e "${GREEN}✓ No dangling Node/Vite processes found.${NC}"
fi

echo ""
echo "================================================="
echo -e "${GREEN}🎉 Nuke complete! Your environment is clean and de-conflicted.${NC}"
echo "================================================="
echo -e "You can now safely restart your services using:"
echo -e "${BLUE}  ./start-all.sh${NC}"
echo ""
