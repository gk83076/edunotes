terraform {
  required_version = ">= 1.6.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

locals {
  base_apis = [
    "run.googleapis.com",
    "artifactregistry.googleapis.com",
    "storage.googleapis.com",
    "iam.googleapis.com",
  ]
  enabled_apis = var.enable_cloud_sql ? concat(local.base_apis, ["sqladmin.googleapis.com"]) : local.base_apis
  asset_bucket = "${var.project_id}-edunotes-assets"
  db_url = var.enable_cloud_sql ? (
    "postgresql+asyncpg://${var.cloud_sql_user}:${var.cloud_sql_password}@/${var.cloud_sql_db}?host=/cloudsql/${google_sql_database_instance.postgres[0].connection_name}"
  ) : var.database_url
}

resource "google_project_service" "apis" {
  for_each           = toset(local.enabled_apis)
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# Cloud Artifact Registry (Always Free <= 0.5 GB/month; cleanup keeps latest 2 images)
resource "google_artifact_registry_repository" "docker" {
  location      = var.region
  repository_id = var.artifact_repo_name
  description   = "EduNotes backend container images (capped at 2 recent versions for free tier)"
  format        = "DOCKER"

  cleanup_policy_dry_run = false
  cleanup_policies {
    id     = "keep-latest-2"
    action = "KEEP"
    most_recent_versions {
      keep_count = 2
    }
  }

  depends_on = [google_project_service.apis]
}

# Google Cloud Storage Bucket (Always Free <= 5 GB Standard storage in us-central1/us-east1/us-west1)
resource "google_storage_bucket" "assets" {
  name                        = local.asset_bucket
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  force_destroy               = false

  lifecycle_rule {
    condition {
      age = 60
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_service_account" "runtime" {
  account_id   = "edunotes-runtime"
  display_name = "EduNotes Cloud Run Runtime Service Account"
}

resource "google_storage_bucket_iam_member" "runtime_assets_admin" {
  bucket = google_storage_bucket.assets.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_cloudsql_client" {
  count   = var.enable_cloud_sql ? 1 : 0
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

# Optional Cloud SQL PostgreSQL (disabled by default: Cloud SQL has NO Always Free tier on GCP)
resource "google_sql_database_instance" "postgres" {
  count               = var.enable_cloud_sql ? 1 : 0
  name                = "edunotes-pg"
  database_version    = "POSTGRES_16"
  region              = var.region
  deletion_protection = false

  settings {
    tier              = "db-f1-micro"
    availability_type = "ZONAL"
    disk_size         = 10
    disk_autoresize   = false
  }

  depends_on = [google_project_service.apis]
}

resource "google_sql_database" "edunotes" {
  count    = var.enable_cloud_sql ? 1 : 0
  name     = var.cloud_sql_db
  instance = google_sql_database_instance.postgres[0].name
}

resource "google_sql_user" "edunotes" {
  count    = var.enable_cloud_sql ? 1 : 0
  name     = var.cloud_sql_user
  instance = google_sql_database_instance.postgres[0].name
  password = var.cloud_sql_password
}

# Cloud Run v2 Service (Always Free: scales to zero min_instance_count = 0)
resource "google_cloud_run_v2_service" "api" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.runtime.email

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }

    dynamic "volumes" {
      for_each = var.enable_cloud_sql ? [1] : []
      content {
        name = "cloudsql"
        cloud_sql_instance {
          instances = [google_sql_database_instance.postgres[0].connection_name]
        }
      }
    }

    containers {
      image = var.container_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      dynamic "volume_mounts" {
        for_each = var.enable_cloud_sql ? [1] : []
        content {
          name       = "cloudsql"
          mount_path = "/cloudsql"
        }
      }

      env {
        name  = "APP_ENV"
        value = "production"
      }
      env {
        name  = "GCS_BUCKET_NAME"
        value = google_storage_bucket.assets.name
      }
      env {
        name  = "CORS_ORIGINS"
        value = var.cors_origins
      }
      env {
        name  = "GEMINI_API_KEY"
        value = var.gemini_api_key
      }
      env {
        name  = "SARVAM_API_KEY"
        value = var.sarvam_api_key
      }
      env {
        name  = "GOOGLE_CLIENT_ID"
        value = var.google_client_id
      }
      env {
        name  = "AUTH_SECRET"
        value = var.auth_secret
      }
      env {
        name  = "TELEGRAM_BOT_TOKEN"
        value = var.telegram_bot_token
      }
      env {
        name  = "TELEGRAM_CHAT_ID"
        value = var.telegram_chat_id
      }
      env {
        name  = "DATABASE_URL"
        value = local.db_url
      }
      env {
        name  = "OTEL_EXPORTER_OTLP_ENDPOINT"
        value = var.otel_exporter_otlp_endpoint
      }
      env {
        name  = "OTEL_EXPORTER_OTLP_HEADERS"
        value = var.otel_exporter_otlp_headers
      }
      env {
        name  = "OTEL_SERVICE_NAME"
        value = var.service_name
      }
    }
  }

  depends_on = [
    google_project_service.apis,
    google_storage_bucket_iam_member.runtime_assets_admin,
  ]
}

resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  name     = google_cloud_run_v2_service.api.name
  location = google_cloud_run_v2_service.api.location
  role     = "roles/run.invoker"
  member   = "allUsers"
}
