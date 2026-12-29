#!/usr/bin/env bash
set -euo pipefail

# One-time setup script to prepare your Google Cloud Project for free-tier GitHub Actions deployment.
# Requires: gcloud CLI authenticated (`gcloud auth login`)

PROJECT_ID="${1:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${2:-us-central1}"

if [[ -z "$PROJECT_ID" ]]; then
  echo "Usage: ./infra/bootstrap.sh <GCP_PROJECT_ID> [REGION]"
  exit 1
fi

echo "==> Configuring project: $PROJECT_ID (region: $REGION)"
gcloud config set project "$PROJECT_ID"

echo "==> Enabling required free-tier APIs..."
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com \
  iam.googleapis.com \
  cloudresourcemanager.googleapis.com

STATE_BUCKET="${PROJECT_ID}-edunotes-tfstate"
if ! gcloud storage buckets describe "gs://${STATE_BUCKET}" >/dev/null 2>&1; then
  echo "==> Creating Terraform state bucket gs://${STATE_BUCKET} (Always Free region ${REGION})..."
  gcloud storage buckets create "gs://${STATE_BUCKET}" --location="$REGION" --uniform-bucket-level-access
fi

SA_NAME="edunotes-deployer"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
if ! gcloud iam service-accounts describe "$SA_EMAIL" >/dev/null 2>&1; then
  echo "==> Creating GitHub Actions deployer service account..."
  gcloud iam service-accounts create "$SA_NAME" --display-name="EduNotes GitHub Deployer"
fi

for ROLE in \
  roles/run.admin \
  roles/artifactregistry.admin \
  roles/storage.admin \
  roles/iam.serviceAccountAdmin \
  roles/iam.serviceAccountUser \
  roles/resourcemanager.projectIamAdmin \
  roles/serviceusage.serviceUsageAdmin
do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="$ROLE" >/dev/null
done

KEY_FILE="gcp-deployer-key.json"
gcloud iam service-accounts keys create "$KEY_FILE" --iam-account="$SA_EMAIL"

echo ""
echo "================================================================="
echo "Bootstrap complete! Add these GitHub Actions Secrets to your repo:"
echo "  GCP_PROJECT_ID       = $PROJECT_ID"
echo "  GCP_SA_KEY           = (contents of $KEY_FILE — delete local file after copying)"
echo "  GEMINI_API_KEY       = <your Gemini API key>"
echo "  SARVAM_API_KEY       = <your Sarvam AI key>"
echo "  GOOGLE_CLIENT_ID     = <your Google OAuth Client ID (optional)>"
echo "  AUTH_SECRET          = <any long random string>"
echo "  TELEGRAM_BOT_TOKEN   = <your Telegram bot token (optional)>"
echo "  TELEGRAM_CHAT_ID     = <your Telegram chat ID (optional)>"
echo "  DATABASE_URL         = <optional free Neon/Supabase Postgres URI>"
echo "================================================================="
