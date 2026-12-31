# Lets GitHub Actions sign in to Google without any stored key (Workload Identity Federation). Only this
# repository may use the pool, and each service account only from its own environment.

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub"
  depends_on                = [google_project_service.this]
}

resource "google_iam_workload_identity_pool_provider" "actions" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "actions"
  attribute_mapping = {
    "google.subject"     = "assertion.sub"
    "attribute.repo_env" = "assertion.repository+'/'+assertion.environment"
  }
  attribute_condition = "assertion.repository=='${var.github_owner}/${var.github_repository}'"
  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "deploy" {
  account_id   = "github-production"
  display_name = "GitHub production deploy"
  depends_on   = [google_project_service.this]
}

resource "google_project_iam_member" "deploy" {
  for_each = toset([
    "roles/datastore.indexAdmin",
    "roles/firebasehosting.admin",
    "roles/firebaserules.admin",
    "roles/serviceusage.apiKeysViewer",
    "roles/serviceusage.serviceUsageConsumer",
  ])
  project = var.project_id
  role    = each.key
  member  = google_service_account.deploy.member
}

resource "google_service_account_iam_member" "deploy_from_github" {
  service_account_id = google_service_account.deploy.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repo_env/${var.github_owner}/${var.github_repository}/${github_repository_environment.production.environment}"
}

# The identity GitHub uses to apply this folder. It can change access grants, so it can in effect do
# anything in the project: only the `infrastructure` environment, which runs from main alone, may use it.
resource "google_service_account" "infra" {
  account_id   = "github-infra"
  display_name = "GitHub infrastructure"
  depends_on   = [google_project_service.this]
}

resource "google_project_iam_member" "infra" {
  for_each = toset([
    "roles/datastore.owner",
    "roles/firebase.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.workloadIdentityPoolAdmin",
    "roles/resourcemanager.projectIamAdmin",
    "roles/serviceusage.serviceUsageAdmin",
    "roles/serviceusage.serviceUsageConsumer",
  ])
  project = var.project_id
  role    = each.key
  member  = google_service_account.infra.member
}

resource "google_service_account_iam_member" "infra_from_github" {
  service_account_id = google_service_account.infra.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repo_env/${var.github_owner}/${var.github_repository}/${github_repository_environment.infrastructure.environment}"
}

# May read the database and nothing else: all the nightly backup needs.
resource "google_service_account" "backup" {
  account_id   = "github-backup"
  display_name = "GitHub database backup"
  depends_on   = [google_project_service.this]
}

resource "google_project_iam_member" "backup" {
  project = var.project_id
  role    = "roles/datastore.viewer"
  member  = google_service_account.backup.member
}

resource "google_service_account_iam_member" "backup_from_github" {
  service_account_id = google_service_account.backup.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repo_env/${var.github_owner}/${var.github_repository}/${github_repository_environment.backup.environment}"
}
