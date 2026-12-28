# What GitHub only offers free to a public repository is switched on by the first apply that finds it
# public. Settings this provider cannot express are in github-settings.json.
# The secret RELEASE_APP_PRIVATE_KEY is set by hand, so the key never reaches the state file.

data "github_user" "owner" {
  username = var.github_owner
}

data "github_repository" "current" {
  name = var.github_repository
}

locals {
  public = data.github_repository.current.visibility == "public"

  # Everyone with access besides the owner, as username = "pull", "triage", "push", "maintain" or "admin".
  # The list is complete: an apply removes whoever was added by hand.
  collaborators = {}

  # Only these may run in a workflow, besides GitHub's own.
  third_party_actions = [
    "borchero/terraform-plan-comment@*",
    "google-github-actions/auth@*",
    "googleapis/release-please-action@*",
    "jdx/mise-action@*",
  ]

  # The checks of ci.yml, by job name.
  required_checks = ["Commit message", "Types, tests and build", "Database rules", "Format", "Infrastructure plan"]
}

resource "github_repository" "this" {
  name                        = var.github_repository
  description                 = var.repository_description
  homepage_url                = "" # the site is for invited travellers, so it is not advertised
  topics                      = var.repository_topics
  visibility                  = "public"
  has_issues                  = true
  has_projects                = false
  has_wiki                    = false
  has_discussions             = false
  allow_auto_merge            = false
  allow_squash_merge          = true
  allow_merge_commit          = false
  allow_rebase_merge          = false
  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"
  delete_branch_on_merge      = true
  archive_on_destroy          = true
  dynamic "security_and_analysis" {
    for_each = local.public ? [1] : []
    content {
      secret_scanning {
        status = "enabled"
      }
      secret_scanning_push_protection {
        status = "enabled"
      }
    }
  }
  lifecycle {
    prevent_destroy = true
  }
}

resource "github_repository_vulnerability_alerts" "this" {
  repository = github_repository.this.name
  enabled    = true
}

resource "github_repository_dependabot_security_updates" "this" {
  repository = github_repository.this.name
  enabled    = true
  depends_on = [github_repository_vulnerability_alerts.this]
}

resource "github_repository_collaborators" "this" {
  repository = github_repository.this.name
  dynamic "user" {
    for_each = local.collaborators
    content {
      username   = user.key
      permission = user.value
    }
  }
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

# `main` changes only through a pull request that passed its checks. No approval is asked for,
# since nobody can approve their own.
resource "github_repository_ruleset" "main" {
  count       = local.public ? 1 : 0
  repository  = github_repository.this.name
  name        = "main"
  target      = "branch"
  enforcement = "active"
  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }
  rules {
    deletion                = true
    non_fast_forward        = true
    required_linear_history = true
    pull_request {
      required_approving_review_count = 0
    }
    required_status_checks {
      dynamic "required_check" {
        for_each = local.required_checks
        content {
          context = required_check.value
        }
      }
    }
  }
}

# A release tag is what gets deployed: once made it stays where it is.
resource "github_repository_ruleset" "release_tags" {
  count       = local.public ? 1 : 0
  repository  = github_repository.this.name
  name        = "release tags"
  target      = "tag"
  enforcement = "active"
  conditions {
    ref_name {
      include = ["refs/tags/v*"]
      exclude = []
    }
  }
  rules {
    deletion         = true
    non_fast_forward = true
    update           = true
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

# Anyone else's pull request needs the owner's approval, as the code owner. The owner may merge without one.
resource "github_repository_ruleset" "review" {
  count       = local.public ? 1 : 0
  repository  = github_repository.this.name
  name        = "owner review"
  target      = "branch"
  enforcement = "active"
  bypass_actors {
    actor_id    = 5 # the admin role, which only the owner has
    actor_type  = "RepositoryRole"
    bypass_mode = "pull_request"
  }
  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }
  rules {
    pull_request {
      required_approving_review_count = 1
      require_code_owner_review       = true
    }
  }
}

# What another person's infrastructure plan waits for before it is given any sign-in (infra-plan.yml).
resource "github_repository_environment" "plan_approval" {
  count       = local.public ? 1 : 0
  repository  = github_repository.this.name
  environment = "plan-approval"
  reviewers {
    users = [data.github_user.owner.id]
  }
}
