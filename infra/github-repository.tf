# The repository itself and who has access to it. Settings this provider cannot express are in
# github-settings.json, and the labels in github-labels.json.

resource "github_repository" "this" {
  name                        = var.github_repository
  description                 = var.repository_description
  homepage_url                = "" # the site is for invited travellers, so it is not advertised
  topics                      = var.repository_topics
  visibility                  = "public"
  has_issues                  = true
  has_projects                = false
  has_wiki                    = true # its first page can only be made on the site
  has_discussions             = false
  allow_auto_merge            = false
  allow_squash_merge          = true
  allow_merge_commit          = false
  allow_rebase_merge          = false
  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"
  delete_branch_on_merge      = true
  archive_on_destroy          = true
  security_and_analysis {
    secret_scanning {
      status = "enabled"
    }
    secret_scanning_push_protection {
      status = "enabled"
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

locals {
  # Everyone with access besides the owner, as username = "pull", "triage", "push", "maintain" or "admin".
  # The list is complete: an apply removes whoever was added by hand.
  collaborators = {}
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
