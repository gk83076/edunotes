param(
    [Parameter(Mandatory = $false)]
    [string]$ProjectId = (gcloud config get-value project 2>$null),
    [string]$Region = "us-central1"
)

$ErrorActionPreference = "Stop"

if (-not $ProjectId) {
    Write-Error "Usage: .\infra\bootstrap.ps1 -ProjectId <GCP_PROJECT_ID> [-Region us-central1]"
    exit 1
}

Write-Host "==> Configuring project: $ProjectId (region: $Region)"
gcloud config set project $ProjectId

Write-Host "==> Enabling required free-tier APIs..."
gcloud services enable `
    run.googleapis.com `
    artifactregistry.googleapis.com `
    storage.googleapis.com `
    iam.googleapis.com `
    cloudresourcemanager.googleapis.com

$StateBucket = "$ProjectId-edunotes-tfstate"
$null = gcloud storage buckets describe "gs://$StateBucket" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "==> Creating Terraform state bucket gs://$StateBucket..."
    gcloud storage buckets create "gs://$StateBucket" --location=$Region --uniform-bucket-level-access
}

$SaName = "edunotes-deployer"
$SaEmail = "$SaName@$ProjectId.iam.gserviceaccount.com"
$null = gcloud iam service-accounts describe $SaEmail 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "==> Creating GitHub Actions deployer service account..."
    gcloud iam service-accounts create $SaName --display-name="EduNotes GitHub Deployer"
}

$Roles = @(
    "roles/run.admin",
    "roles/artifactregistry.admin",
    "roles/storage.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/resourcemanager.projectIamAdmin",
    "roles/serviceusage.serviceUsageAdmin"
)
foreach ($Role in $Roles) {
    gcloud projects add-iam-policy-binding $ProjectId --member="serviceAccount:$SaEmail" --role=$Role | Out-Null
}

$KeyFile = "gcp-deployer-key.json"
gcloud iam service-accounts keys create $KeyFile --iam-account=$SaEmail

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "Bootstrap complete! Add these GitHub Actions Secrets to your repo:"
Write-Host "  GCP_PROJECT_ID       = $ProjectId"
Write-Host "  GCP_SA_KEY           = (contents of $KeyFile - delete local file after copying)"
Write-Host "  GEMINI_API_KEY       = <your Gemini API key>"
Write-Host "  SARVAM_API_KEY       = <your Sarvam AI key>"
Write-Host "  GOOGLE_CLIENT_ID     = <your Google OAuth Client ID (optional)>"
Write-Host "  AUTH_SECRET          = <any long random string>"
Write-Host "  TELEGRAM_BOT_TOKEN   = <your Telegram bot token (optional)>"
Write-Host "  TELEGRAM_CHAT_ID     = <your Telegram chat ID (optional)>"
Write-Host "  DATABASE_URL         = <optional free Neon/Supabase Postgres URI>"
Write-Host "=================================================================" -ForegroundColor Green
