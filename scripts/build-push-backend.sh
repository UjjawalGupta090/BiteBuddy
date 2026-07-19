#!/bin/bash
# ==============================================================================
# BiteBuddy CRM - AWS ECR Docker Build and Push Automation Script
# ==============================================================================

set -e

# Default configurations
REPO_NAME="bitebuddy-backend"
TAG="latest"
REGION=""
ACCOUNT_ID=""

# Usage description
usage() {
    echo "Usage: $0 -a <aws-account-id> -r <aws-region> [-n <repo-name>] [-t <image-tag>]"
    echo "  -a : AWS Account ID (12-digit number)"
    echo "  -r : AWS Region (e.g., us-east-1)"
    echo "  -n : AWS ECR Repository Name (default: 'bitebuddy-backend')"
    echo "  -t : Docker Image Tag (default: 'latest')"
    exit 1
}

# Parse parameters
while getopts "a:r:n:t:h" opt; do
    case "$opt" in
        a) ACCOUNT_ID="$OPTARG" ;;
        r) REGION="$OPTARG" ;;
        n) REPO_NAME="$OPTARG" ;;
        t) TAG="$OPTARG" ;;
        h|*) usage ;;
    esac
done

# Validation of mandatory fields
if [ -z "$ACCOUNT_ID" ] || [ -z "$REGION" ]; then
    echo "❌ Error: AWS Account ID (-a) and Region (-r) are required."
    usage
fi

# Print configurations
echo "🚀 Initialising Docker Build and Push to AWS ECR"
echo "=================================================="
echo "• AWS Account ID : $ACCOUNT_ID"
echo "• AWS Region     : $REGION"
echo "• Repository Name: $REPO_NAME"
echo "• Image Tag      : $TAG"
echo "=================================================="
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

# 2. Check if Docker is running
if ! docker info &> /dev/null; then
    echo "❌ Docker daemon is not running. Please start Docker."
    exit 1
fi

# 3. Build backend container locally
echo "⚙️ Building Docker container for backend..."
docker build -t "$REPO_NAME" ./backend

# 4. Authenticate Docker client to ECR registry
echo "🔑 Logging in to AWS ECR..."
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"

# 5. Check if repository exists in ECR; if not, create it
echo "🔍 Checking if ECR repository '$REPO_NAME' exists..."
if ! aws ecr describe-repositories --repository-names "$REPO_NAME" --region "$REGION" &>/dev/null; then
    echo "➕ ECR repository not found. Creating repository '$REPO_NAME'..."
    aws ecr create-repository --repository-name "$REPO_NAME" --region "$REGION"
fi

# 6. Tag image for ECR
ECR_URI="$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/$REPO_NAME:$TAG"
echo "🏷️ Tagging container image as: $ECR_URI"
docker tag "$REPO_NAME:latest" "$ECR_URI"

# 7. Push image to registry
echo "📤 Pushing image to AWS ECR (this may take a few minutes)..."
docker push "$ECR_URI"

echo ""
echo "=================================================="
echo "✅ Build & Push Completed Successfully!"
echo "• Image URI: $ECR_URI"
echo "=================================================="
echo ""
