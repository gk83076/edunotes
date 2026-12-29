output "cloud_run_url" {
  description = "Public HTTPS URL for the EduNotes Cloud Run API"
  value       = google_cloud_run_v2_service.api.uri
}

output "metrics_url" {
  description = "Prometheus scrape endpoint URL"
  value       = "${google_cloud_run_v2_service.api.uri}/metrics"
}

output "artifact_registry_repo" {
  description = "Docker image repository URI"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.docker.repository_id}"
}

output "assets_bucket_name" {
  description = "Always-Free Google Cloud Storage bucket for cached WAV audio"
  value       = google_storage_bucket.assets.name
}
