# BiteBuddy CRM: Enterprise AWS Deployment Guide

This comprehensive guide details the step-by-step production setup and deployment procedures for the entire BiteBuddy CRM ecosystem on AWS.

## Architecture Topology

```mermaid
graph TD
    User([Staff & Diners]) -->|HTTPS| CF[AWS CloudFront CDN]
    CF -->|Lobby PWA| S3_Lobby[S3: bitebuddy-lobby]
    CF -->|Admin Panel| S3_Admin[S3: bitebuddy-admin]
    CF -->|Chef Dashboard| S3_Chef[S3: bitebuddy-chef]
    CF -->|Online Portal| S3_Portal[S3: bitebuddy-portal]
    
    User -->|API & WebSockets| ALB[Application Load Balancer]
    ALB -->|Target Group Sticky Sessions| ECS[AWS ECS Fargate Task Fleet]
    ECS -->|Internal Access| RDS[(AWS RDS PostgreSQL)]
    Developer[Developer Workstation] -->|Migration script| RDS
```

### System Services Mapping

| Sub-system | Path / Domain Name | Host Type | Port |
| :--- | :--- | :--- | :--- |
| **Backend API & WebSockets** | `api.bitebuddy.domain.com` | AWS ECS Fargate | `3000` |
| **Lobby & Dine-In PWA** | `lobby.bitebuddy.domain.com` | AWS S3 + CloudFront | `80` |
| **Admin Panel** | `admin.bitebuddy.domain.com` | AWS S3 + CloudFront | `80` |
| **Chef / KDS Dashboard** | `chef.bitebuddy.domain.com` | AWS S3 + CloudFront | `80` |
| **Online Customer Portal** | `portal.bitebuddy.domain.com` | AWS S3 + CloudFront | `80` |
| **PostgreSQL Database** | Internal RDS Host | AWS RDS PostgreSQL | `5432` |

---

## Step 1: AWS RDS PostgreSQL Provisioning & Setup

1. **Create Subnet Group**:
   - In AWS Console, go to **RDS** -> **Subnet Groups**.
   - Create a DB subnet group containing at least two availability zones (e.g., `us-east-1a`, `us-east-1b`).

2. **Provision Database Instance**:
   - Launch an **RDS PostgreSQL** database (PostgreSQL version `15` or `16`).
   - Choose **Production** or **Dev/Test** template.
   - **DB instance identifier**: `bitebuddy-crm-prod`
   - **Master username**: `postgres`
   - **Master password**: `1234` *(kept standard to align with database config constraints)*
   - **Connectivity**:
     - **VPC**: Select your target VPC.
     - **Publicly Accessible**: Select **Yes** (temporary setting during migration phase).
     - **VPC Security Group**: Create a new security group named `bitebuddy-rds-sg`.
   - **Database Port**: `5432`
   - **Initial database name**: `bitebuddy_crm`
   - Click **Create database** and wait for status to become **Available**.

3. **Temporary Security Group Inbound Rule**:
   - Go to EC2 -> Security Groups -> Select `bitebuddy-rds-sg`.
   - Add an **Inbound Rule**:
     - **Type**: PostgreSQL (Port 5432)
     - **Source**: **My IP** (your local development workstation public IP).
     - **Description**: "Temporary access for local data migration"

---

## Step 2: Database Schema Synchronization

Set up the database tables using the local Prisma client pointing to the RDS endpoint:

1. **Establish RDS Connection String**:
   - Get the endpoint address of your RDS database (e.g., `bitebuddy-crm-prod.xxxxxx.us-east-1.rds.amazonaws.com`).
   - Construct the connection URL:
     ```env
     DATABASE_URL="postgresql://postgres:1234@<your-rds-endpoint>:5432/bitebuddy_crm?schema=public"
     ```

2. **Execute Prisma Client Sync**:
   - Open a terminal on your developer workstation, navigate to the `backend/` folder, and run:
     ```bash
     cd backend
     DATABASE_URL="postgresql://postgres:1234@<your-rds-endpoint>:5432/bitebuddy_crm?schema=public" npx prisma db push
     ```
   - This builds the entire tables schema, foreign keys, indexes, and metadata definitions in the RDS database without needing manual SQL DDL commands.

---

## Step 3: Run the 100k Customer Data Migration

Load the `Restaurant_CRM_Migration_Dataset_100000.xlsx` legacy file into the AWS RDS instance:

1. **Install Dependencies**:
   Ensure python libraries are installed on your developer workstation:
   ```bash
   pip3 install pandas openpyxl psycopg2-binary
   ```

2. **Execute the Migration Script**:
   Configure script environment variables and run it from the root folder:
   ```bash
   export DB_HOST="<your-rds-endpoint>"
   export DB_NAME="bitebuddy_crm"
   export DB_USER="postgres"
   export DB_PASSWORD="1234"
   export DB_PORT="5432"

   python3 scripts/migrate_legacy_data.py
   ```
3. **Audit Verification**:
   Ensure the script finishes with a printed report showing `100,000` rows processed and migrated/deduplicated.

---

## Step 4: Dockerize the Backend API & Push to AWS ECR

1. **AWS CLI Authorization**:
   Authorize Docker with AWS Elastic Container Registry (ECR):
   ```bash
   aws ecr get-login-password --region <your-region> | docker login --username AWS --password-stdin <your-aws-account-id>.dkr.ecr.<your-region>.amazonaws.com
   ```

2. **Create ECR Repository**:
   ```bash
   aws ecr create-repository --repository-name bitebuddy-backend --region <your-region>
   ```

3. **Build, Tag, and Push Backend Image**:
   Use the provided automation script:
   ```bash
   chmod +x scripts/build-push-backend.sh
   ./scripts/build-push-backend.sh -r <your-region> -a <your-aws-account-id>
   ```

---

## Step 5: Provision Backend Infrastructure on ECS Fargate

Because BiteBuddy CRM uses WebSockets (Socket.io) for real-time chef/waiter communications and staff notifications, we deploy on ECS Fargate with sticky session routing.

### 1. Application Load Balancer (ALB) Setup
- Navigate to **EC2** -> **Load Balancers** -> **Create Load Balancer** -> **Application Load Balancer**.
- Configure listeners:
  - **HTTP (Port 80)**: Redirects to HTTPS.
  - **HTTPS (Port 443)**: Routes to target group.
- Create Target Group `bitebuddy-api-tg`:
  - **Target type**: IP addresses.
  - **Protocol**: HTTP, **Port**: `3000`.
  - **Health check path**: `/health` (or `/api/v1/health`).
  - **Attributes -> Stickiness**:
    - Enable **Target group stickiness** (Load balancer-generated cookie).
    - Set duration to `3600 seconds` (1 hour) or custom values depending on typical dining session lengths. This ensures WebSockets handshakes remain pinned to the same container task.

### 2. ECS Cluster & Service Task Creation
- Go to **ECS** -> **Create Cluster** (Fargate serverless cluster). Name it `bitebuddy-crm-cluster`.
- Define ECS **Task Definition** `bitebuddy-backend-task`:
  - **Network Mode**: `awsvpc` (default).
  - **Task memory**: `1 GB` (or `2 GB`), **Task CPU**: `0.5 vCPU` (or `1 vCPU`).
  - Container Details:
    - **Image**: `<your-aws-account-id>.dkr.ecr.<your-region>.amazonaws.com/bitebuddy-backend:latest`
    - **Port mapping**: Container port `3000` (TCP).
    - **Environment variables**:
      - `NODE_ENV` = `production`
      - `PORT` = `3000`
      - `DATABASE_URL` = `postgresql://postgres:1234@<your-rds-endpoint>:5432/bitebuddy_crm?schema=public`
      - `JWT_SECRET` = `<generate-a-secure-random-32-char-jwt-secret>`
      - `CORS_ORIGIN` = `https://lobby.bitebuddy.domain.com,https://admin.bitebuddy.domain.com,https://chef.bitebuddy.domain.com,https://portal.bitebuddy.domain.com`
- Create **ECS Service**:
  - Select Launch type: **Fargate**.
  - Number of tasks: `2` (recommending multiple tasks for high availability and failover protection).
  - Load balancing: Select Application Load Balancer, choose Target Group `bitebuddy-api-tg`, and select container port `3000`.

---

## Step 6: Deploy Frontend Applications to AWS S3 & CloudFront

For optimal cost efficiency and serverless scaling, the 4 React/Vite frontends are served statically via S3 buckets distributed by CloudFront CDNs.

### 1. Build and Push Frontends
Configure backend API endpoint URL and build all frontends. Use the provided deploy script:
```bash
chmod +x scripts/deploy-frontends.sh

# Run script to build all and upload to respective S3 buckets:
./scripts/deploy-frontends.sh -u "https://api.bitebuddy.domain.com" \
  -b "bitebuddy-lobby-bucket" \
  -a "bitebuddy-admin-bucket" \
  -c "bitebuddy-chef-bucket" \
  -p "bitebuddy-portal-bucket"
```

### 2. Setup AWS CloudFront Distributions
For each of the 4 S3 buckets, create a CloudFront distribution:
- **Origin domain**: Select your S3 bucket.
- **Origin Access Control (OAC)**: Enable and configure OAC so the S3 bucket is only accessible through CloudFront (keep S3 bucket private).
- **Viewer Protocol Policy**: Redirect HTTP to HTTPS.
- **Default root object**: `index.html`.
- **Custom Error Response (Crucial for React Router SPAs)**:
  - Add an Error Rule:
    - **HTTP error code**: `404: Not Found`
    - **Customize error response**: **Yes**
    - **Response page path**: `/index.html`
    - **HTTP Response code**: `200: OK`
  - *This ensures direct page requests or page refreshes are handled gracefully by React Router rather than returning a blank 404 screen.*

---

## Step 7: Restrict Database Inbound Traffic (Security Hardening)

Once backend services are confirmed healthy:
1. Open the EC2 Security Groups console and find the database security group `bitebuddy-rds-sg`.
2. Edit Inbound Rules:
   - **Delete** the rule that allowed traffic from your developer workstation IP address.
   - **Add** a rule:
     - **Type**: PostgreSQL (Port 5432)
     - **Source**: Select the security group of your ECS Fargate Task (so only containers running in your ECS cluster can contact RDS).
3. Update RDS instance Configuration:
   - Change **Publicly Accessible** back to **No**.
