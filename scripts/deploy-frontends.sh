#!/bin/bash
# ==============================================================================
# BiteBuddy CRM - AWS S3 Frontend Deployment Automation Script
# ==============================================================================

set -e

# Default configurations
BACKEND_URL=""
LOBBY_BUCKET=""
ADMIN_BUCKET=""
CHEF_BUCKET=""
PORTAL_BUCKET=""

# Usage description
usage() {
    echo "Usage: $0 -u <backend-api-url> [-b <lobby-bucket>] [-a <admin-bucket>] [-c <chef-bucket>] [-p <portal-bucket>]"
    echo "  -u : Backend API public base URL (e.g., https://api.bitebuddy.domain.com)"
    echo "  -b : AWS S3 Bucket Name for Lobby & Dine-in Frontend"
    echo "  -a : AWS S3 Bucket Name for Admin Panel Frontend"
    echo "  -c : AWS S3 Bucket Name for Chef KDS Frontend"
    echo "  -p : AWS S3 Bucket Name for Online Customer Portal Frontend"
    exit 1
}

# Parse parameters
while getopts "u:b:a:c:p:h" opt; do
    case "$opt" in
        u) BACKEND_URL="$OPTARG" ;;
        b) LOBBY_BUCKET="$OPTARG" ;;
        a) ADMIN_BUCKET="$OPTARG" ;;
        c) CHEF_BUCKET="$OPTARG" ;;
        p) PORTAL_BUCKET="$OPTARG" ;;
        h|*) usage ;;
    esac
done

# Check if Backend URL is provided
if [ -z "$BACKEND_URL" ]; then
    echo "❌ Error: Backend API URL (-u) is required."
    usage
fi

# Check if at least one bucket is provided
if [ -z "$LOBBY_BUCKET" ] && [ -z "$ADMIN_BUCKET" ] && [ -z "$CHEF_BUCKET" ] && [ -z "$PORTAL_BUCKET" ]; then
    echo "❌ Error: At least one S3 bucket must be specified."
    usage
fi

# Print configurations
echo "🚀 Initialising BiteBuddy Frontend Compilation & AWS S3 Sync"
echo "============================================================"
echo "• Backend API URL   : $BACKEND_URL"
[ -n "$LOBBY_BUCKET" ]  && echo "• Lobby PWA Bucket  : s3://$LOBBY_BUCKET"
[ -n "$ADMIN_BUCKET" ]  && echo "• Admin Panel Bucket: s3://$ADMIN_BUCKET"
[ -n "$CHEF_BUCKET" ]   && echo "• Chef KDS Bucket   : s3://$CHEF_BUCKET"
[ -n "$PORTAL_BUCKET" ] && echo "• Online Portal Bk. : s3://$PORTAL_BUCKET"
echo "============================================================"
echo ""

# Get the script folder directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
ROOT_DIR="$( cd "$SCRIPT_DIR/.." && pwd )"
cd "$ROOT_DIR"

# 1. Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed or not in PATH. Please install it first."
    exit 1
fi

# Helper function to build and sync a frontend service
deploy_frontend() {
    local service_dir=$1
    local bucket_name=$2
    local friendly_name=$3

    echo "------------------------------------------------------------"
    echo "⚙️ Compiling and deploying: $friendly_name..."
    echo "------------------------------------------------------------"

    # Navigate to subdirectory
    cd "$ROOT_DIR/$service_dir"

    # Install dependencies if node_modules is missing
    if [ ! -d "node_modules" ]; then
        echo "📦 Installing npm dependencies..."
        npm ci
    fi

    # Compile the frontend assets with custom VITE_API_URL env variable
    echo "🔨 Building production bundle..."
    VITE_API_URL="$BACKEND_URL" npm run build

    # Sync built folder to target S3 bucket
    echo "📤 Syncing bundle (dist/) to s3://$bucket_name..."
    aws s3 sync dist/ "s3://$bucket_name" --delete

    echo "✅ Successfully deployed $friendly_name to s3://$bucket_name"
    echo ""
}

# Deploy specified frontends
[ -n "$LOBBY_BUCKET" ]  && deploy_frontend "frontend" "$LOBBY_BUCKET" "Lobby & Dine-In Frontend"
[ -n "$ADMIN_BUCKET" ]  && deploy_frontend "admin-panel" "$ADMIN_BUCKET" "Admin Panel Frontend"
[ -n "$CHEF_BUCKET" ]   && deploy_frontend "chef-dashboard" "$CHEF_BUCKET" "Chef/KDS Frontend"
[ -n "$PORTAL_BUCKET" ] && deploy_frontend "online-portal" "$PORTAL_BUCKET" "Online Customer Portal"

cd "$ROOT_DIR"

echo "============================================================"
echo "🎉 Frontend Deployment Completed Successfully!"
echo "============================================================"
echo ""
echo "📢 NOTE: Remember to configure or update your AWS CloudFront"
echo "   cache invalidation requests if updating a live site:"
echo "   aws cloudfront create-invalidation --distribution-id <id> --paths '/*'"
echo ""
