# Where a workflow is given an identity: which branch may, who has to approve, and what it reads.

# Settings this provider cannot express are in github-settings.json.
# The secret RELEASE_APP_PRIVATE_KEY is set by hand, so the key never reaches the state file.
data "github_user" "owner" {
  username = var.github_owner
}

# A release is deployed only after the owner presses Approve on the run.
resource "github_repository_environment" "production" {
  repository  = github_repository.this.name
  environment = "application"
  reviewers {
    users = [data.github_user.owner.id]
  }
  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "main" {
  repository     = github_repository.this.name
  environment    = github_repository_environment.production.environment
  branch_pattern = "main"
}

locals {
  site_url = "https://${var.custom_domain != "" ? var.custom_domain : "${var.project_id}.web.app"}"

  # What the deploy workflow reads. None of it is secret: the web configuration ships with the app.
  production_variables = merge({
    VITE_FIREBASE_API_KEY          = data.google_firebase_web_app_config.this.api_key
    VITE_FIREBASE_APP_ID           = google_firebase_web_app.this.app_id
    VITE_FIREBASE_AUTH_DOMAIN      = var.auth_domain != "" ? var.auth_domain : "${var.project_id}.firebaseapp.com"
    VITE_FIREBASE_PROJECT_ID       = var.project_id
    GCP_WORKLOAD_IDENTITY_PROVIDER = google_iam_workload_identity_pool_provider.actions.name
    GCP_SERVICE_ACCOUNT            = google_service_account.deploy.email
    SITE_URL                       = local.site_url
  }, var.custom_domain == "" ? {} : { VITE_CUSTOM_DOMAIN = var.custom_domain })
}

resource "github_actions_environment_variable" "production" {
  for_each      = local.production_variables
  repository    = github_repository.this.name
  environment   = github_repository_environment.production.environment
  variable_name = each.key
  value         = each.value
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
    TF_RELEASE_APP_CLIENT_ID       = var.release_app_client_id
  } : name => value if value != "" }
  repository    = github_repository.this.name
  environment   = github_repository_environment.infrastructure.environment
  variable_name = each.key
  value         = each.value
}

# What another person's infrastructure plan waits for before it is given any sign-in (infra-plan.yml).
resource "github_repository_environment" "plan_approval" {
  repository  = github_repository.this.name
  environment = "plan-approval"
  reviewers {
    users = [data.github_user.owner.id]
  }
}

# Where the nightly backup runs (backup.yml): from main alone, and without waiting for anyone.
resource "github_repository_environment" "backup" {
  repository  = github_repository.this.name
  environment = "backup"
  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "backup_main" {
  repository     = github_repository.this.name
  environment    = github_repository_environment.backup.environment
  branch_pattern = "main"
}

# The passphrase that encrypts the backups, BACKUP_PASSPHRASE, is set here by hand.
resource "github_actions_environment_variable" "backup" {
  for_each = {
    GCP_WORKLOAD_IDENTITY_PROVIDER = google_iam_workload_identity_pool_provider.actions.name
    GCP_SERVICE_ACCOUNT            = google_service_account.backup.email
    BACKUP_PROJECT_ID              = var.project_id
  }
  repository    = github_repository.this.name
  environment   = github_repository_environment.backup.environment
  variable_name = each.key
  value         = each.value
}
