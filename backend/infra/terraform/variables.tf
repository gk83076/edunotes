variable "project_id" {
  type        = string
  description = "Google Cloud Project ID"
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "GCP Always-Free eligible region (us-central1, us-east1, or us-west1)"
}

variable "service_name" {
  type    = string
  default = "edunotes-api"
}

variable "artifact_repo_name" {
  type    = string
  default = "edunotes"
}

variable "container_image" {
  type        = string
  description = "Full Artifact Registry image URI for Cloud Run"
}

variable "cors_origins" {
  type    = string
  default = "*"
}

variable "database_url" {
  type        = string
  default     = ""
  sensitive   = true
  description = "Optional free-tier Postgres URL (e.g. Neon/Supabase). Leave blank for ephemeral SQLite dev/trial."
}

variable "enable_cloud_sql" {
  type        = bool
  default     = false
  description = "Set true ONLY if using GCP trial credits; Cloud SQL is NOT part of GCP Always Free tier."
}

variable "cloud_sql_db" {
  type    = string
  default = "edunotes"
}

variable "cloud_sql_user" {
  type    = string
  default = "edunotes"
}

variable "cloud_sql_password" {
  type      = string
  default   = ""
  sensitive = true
}

variable "gemini_api_key" {
  type      = string
  default   = ""
  sensitive = true
}

variable "sarvam_api_key" {
  type      = string
  default   = ""
  sensitive = true
}

variable "google_client_id" {
  type    = string
  default = ""
}

variable "auth_secret" {
  type      = string
  sensitive = true
}

variable "telegram_bot_token" {
  type      = string
  default   = ""
  sensitive = true
}

variable "telegram_chat_id" {
  type    = string
  default = ""
}

variable "otel_exporter_otlp_endpoint" {
  type    = string
  default = ""
}

variable "otel_exporter_otlp_headers" {
  type      = string
  default   = ""
  sensitive = true
}
