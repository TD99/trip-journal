# What workflows may run and do, and the variables every one of them reads.
# The secret RELEASE_APP_PRIVATE_KEY is set by hand, so the key never reaches the state file.

locals {
  # Only these may run in a workflow, besides GitHub's own.
  third_party_actions = [
    "borchero/terraform-plan-comment@*",
    "google-github-actions/auth@*",
    "googleapis/release-please-action@*",
    "jdx/mise-action@*",
  ]
}

resource "github_actions_repository_permissions" "this" {
  repository      = github_repository.this.name
  enabled         = true
  allowed_actions = "selected"
  allowed_actions_config {
    github_owned_allowed = true
    verified_allowed     = false
    patterns_allowed     = local.third_party_actions
  }
}

# Lets the release workflow open its pull request.
resource "github_workflow_repository_permissions" "this" {
  repository                       = github_repository.this.name
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = true
}

resource "github_actions_variable" "release_app" {
  count         = var.release_app_client_id == "" ? 0 : 1
  repository    = github_repository.this.name
  variable_name = "RELEASE_APP_CLIENT_ID"
  value         = var.release_app_client_id
}

# A repository variable, so the workflow can stay quiet until the app exists.
resource "github_actions_variable" "infra_app" {
  count         = var.infra_app_client_id == "" ? 0 : 1
  repository    = github_repository.this.name
  variable_name = "INFRA_APP_CLIENT_ID"
  value         = var.infra_app_client_id
}
