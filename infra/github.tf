# Visibility, who may open pull requests, and branch protection are set by hand on GitHub.
# The secret RELEASE_APP_PRIVATE_KEY is set by hand, so the key never reaches the state file.

resource "github_repository" "this" {
  name                        = var.github_repository
  description                 = var.repository_description
  visibility                  = "private"
  has_issues                  = true
  has_projects                = false
  has_wiki                    = false
  allow_squash_merge          = true
  allow_merge_commit          = false
  allow_rebase_merge          = false
  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"
  delete_branch_on_merge      = true
  archive_on_destroy          = true
  lifecycle {
    prevent_destroy = true
    ignore_changes  = [visibility] # publishing is decided by hand, and an apply must not undo it
  }
}

# Lets the release workflow open its pull request.
resource "github_workflow_repository_permissions" "this" {
  repository                       = github_repository.this.name
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = true
}

resource "github_repository_environment" "production" {
  repository  = github_repository.this.name
  environment = "application"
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

resource "github_actions_variable" "release_app" {
  count         = var.release_app_client_id == "" ? 0 : 1
  repository    = github_repository.this.name
  variable_name = "RELEASE_APP_CLIENT_ID"
  value         = var.release_app_client_id
}
