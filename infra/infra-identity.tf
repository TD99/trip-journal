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

resource "github_repository_environment" "infrastructure" {
  repository  = github_repository.this.name
  environment = "infrastructure"
  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "infrastructure_main" {
  repository     = github_repository.this.name
  environment    = github_repository_environment.infrastructure.environment
  branch_pattern = "main"
}

# What the infrastructure workflow needs to run this folder. Its secrets (state passphrase, app key,
# state server and Cloudflare sign-ins) are set by hand so that none of them reaches the state.
resource "github_actions_environment_variable" "infrastructure" {
  for_each = { for name, value in {
    GCP_WORKLOAD_IDENTITY_PROVIDER = google_iam_workload_identity_pool_provider.actions.name
    GCP_SERVICE_ACCOUNT            = google_service_account.infra.email
    TF_PROJECT_ID                  = var.project_id
    TF_CUSTOM_DOMAIN               = var.custom_domain
    TF_AUTH_DOMAIN                 = var.auth_domain
    TF_FORMER_DOMAINS              = var.former_domains
    TF_REDIRECT_FORMER_DOMAINS     = var.redirect_former_domains
    TF_RELEASE_APP_CLIENT_ID       = var.release_app_client_id
    TERRASTATE_ADDRESS             = var.terrastate_address
  } : name => value if value != "" }
  repository    = github_repository.this.name
  environment   = github_repository_environment.infrastructure.environment
  variable_name = each.key
  value         = each.value
}

# A repository variable, so the workflow can stay quiet until the app exists.
resource "github_actions_variable" "infra_app" {
  count         = var.infra_app_client_id == "" ? 0 : 1
  repository    = github_repository.this.name
  variable_name = "INFRA_APP_CLIENT_ID"
  value         = var.infra_app_client_id
}
