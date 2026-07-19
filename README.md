# 🍽️ BiteBuddy CRM & Enterprise Restaurant Operations Platform

[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.0%2B-61dafb.svg)](https://react.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-6.0%2B-2d3748.svg)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ed.svg)](https://www.docker.com/)

BiteBuddy is an end-to-end, multi-tenant enterprise restaurant management system and CRM platform. Built with a modern micro-services-style architecture, BiteBuddy seamless connects dine-in diners, online ordering customers, kitchen staff, and management personnel into a synchronized real-time ecosystem.

---

## 🌟 Key Sub-Applications

| Application | Technology | Default Port | Description |
| :--- | :--- | :--- | :--- |
| **Backend API Server & Worker** | Node.js, Express, TypeScript, Prisma, WebSockets | `3000` | Core REST API, real-time Socket.io server, and background transaction worker. |
| **Guest Dine-in PWA** | React 19, Vite, TailwindCSS, Zustand | `5173` | Mobile-first tableside guest PWA for QR code scanning, collaborative group cart ordering, and lobby check-in. |
| **Chef Dashboard (KDS)** | React 19, Vite, TailwindCSS, Socket.io | `5174` | Real-time Kitchen Display System displaying active tickets, custom chef notes, and pulsing allergy warnings. |
| **Admin Operations Panel** | React 19, Vite, TailwindCSS, Recharts | `5175` | Management command center featuring CRM analytics, 100k customer segmentation, floorplan management, order discounts, and complaint tracking. |
| **Online Customer Portal** | React 19, Vite, TailwindCSS | `5176` | Web portal for remote delivery, takeaway orders, table reservations, and banquet event bookings. |

---

## 🏗️ System Architecture

```mermaid
graph TD
    subgraph Clients ["Client Layer"]
        GuestPWA["📱 Guest PWA (5173)<br/>Dine-in & Lobby Check-in"]
        OnlinePortal["🌐 Online Portal (5176)<br/>Delivery & Reservations"]
        ChefKDS["👨‍🍳 Chef Dashboard (5174)<br/>Kitchen Ticket KDS"]
        AdminCRM["📊 Admin Panel (5175)<br/>CRM & Operations Command"]
    end

    subgraph Proxy ["Gateway Layer"]
        Nginx["🛡️ Nginx Reverse Proxy (Port 80/443)"]
    end

    subgraph Core ["Application Core"]
        API["⚙️ Express REST API (3000)"]
        WS["⚡ Socket.io WebSocket Server"]
        Worker["🔄 Background Cron Worker"]
    end

    subgraph Data ["Data Persistence Layer"]
        Prisma["🔷 Prisma ORM"]
        Postgres[(🐘 PostgreSQL Database)]
    end

    GuestPWA -->|HTTP / WS| Nginx
    OnlinePortal -->|HTTP| Nginx
    ChefKDS -->|HTTP / WS| Nginx
    AdminCRM -->|HTTP / WS| Nginx

    Nginx --> API
    Nginx --> WS

    API --> Prisma
    Worker --> Prisma
    Prisma --> Postgres
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- **PostgreSQL**: v14.0 or higher (or Docker)

### Option 1: Native Local Launch (Recommended for Development)

Execute the interactive orchestration script to start all 5 services sequentially with health verification:

```bash
# 1. Clone the repository and enter directory
cd CRM_App_Progress

# 2. Configure environment variables (if needed)
cp .env.example backend/.env

# 3. Start all services
./start-all.sh
```

The script automatically verifies `node_modules` across all sub-apps, cleans stale ports, launches services in the background, logs metrics to `./logs/`, and streams real-time logs.

#### Quick Access URLs:
- **Guest Dine-In PWA**: `http://localhost:5173`
  - Lobby Entrance: `http://localhost:5173/lobby`
  - Table 01 QR Scan: `http://localhost:5173/scan/1`
- **Chef KDS Dashboard**: `http://localhost:5174`
- **Admin Panel**: `http://localhost:5175`
- **Online Customer Portal**: `http://localhost:5176`
- **Backend API**: `http://localhost:3000` (`http://localhost:3000/health`)

#### Stopping Services:
```bash
./stop-all.sh
```

#### Full Reset & Nuke:
To wipe all running background processes, clear build logs, and reset PID locks:
```bash
./nuke-all.sh
```

---

### Option 2: Docker Compose (Production / Isolated Setup)

Launch the entire stack (PostgreSQL, Backend, 4 Frontends, Nginx) inside isolated Docker containers:

```bash
docker-compose up --build -d
```

---

## 🗄️ Database & Migration Engine

The PostgreSQL database is defined via **Prisma ORM** (`backend/prisma/schema.prisma`) and raw DDL scripts in `database/schema.sql`.

### Syncing Database Schema
```bash
cd backend
npx prisma db push
```

### Running 100,000 Customer Legacy Data Migration
BiteBuddy includes a production-tested ETL migration script (`scripts/migrate_legacy_data.py`) capable of ingesting, cleaning, deduplicating, and tier-classifying 100,000 legacy customer records from Excel/CSV datasets:

```bash
# Install Python ETL dependencies
pip3 install pandas openpyxl psycopg2-binary

# Execute migration
export DB_HOST="localhost"
export DB_NAME="bitebuddy_crm"
export DB_USER="postgres"
export DB_PASSWORD="1234"
export DB_PORT="5432"

python3 scripts/migrate_legacy_data.py
```

---

## 📡 Primary API Endpoints

### 🔐 Authentication & Staff
- `POST /api/v1/staff/login` — Staff login (Admin, Manager, Chef, Waiter)
- `GET /api/v1/staff/me` — Current logged-in user profile

### 🪑 Tables & Digital Group Sessions
- `GET /api/v1/tables` — List active restaurant tables and floorplan statuses
- `POST /api/v1/sessions/start` — Start a new scannable QR table session
- `POST /api/v1/sessions/join` — Join an active collaborative group cart session
- `POST /api/v1/queue/join` — Add guest entry to virtual lobby waiting list

### 🍽️ Menu & Dishes
- `GET /api/v1/menu/categories` — Menu taxonomy list
- `GET /api/v1/menu/items` — Active menu items with dietary filters (`is_veg`, `is_vegan`, allergens)

### 🛒 Orders & Kitchen Operations
- `POST /api/v1/orders` — Submit table/delivery order ticket with chef notes & customisations
- `GET /api/v1/orders/kitchen` — Fetch active kitchen tickets for Chef KDS
- `PATCH /api/v1/orders/:id/status` — Update order progress (`received` ➔ `preparing` ➔ `ready` ➔ `served`)
- `PATCH /api/v1/orders/:id/discount` — Apply manager complimentary percentage discount

### 👥 CRM & Customer Management
- `GET /api/v1/crm/customers` — Paginated customer list with tier filters (`Platinum`, `Gold`, `Silver`, `Standard`)
- `POST /api/v1/crm/customers/merge` — Deduplicate and merge customer profiles

---

## 📚 Technical Documentation

- 📖 [Database Schema & Entity Documentation](file:///Users/mac/Desktop/Projects/CRM_App_Progress/DATABASE_DOCUMENTATION.md)
- ☁️ [AWS Enterprise Cloud Deployment Guide](file:///Users/mac/Desktop/Projects/CRM_App_Progress/aws_deployment_guide.md)

---

## 📄 License
This project is proprietary and confidential property of BiteBuddy Restaurant CRM.
