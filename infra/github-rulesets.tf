# What may change main and the release tags.

locals {
  # The checks of ci.yml, by job name.
  required_checks = ["Commit message", "Release note", "Types, tests and build", "Database rules", "Format", "Dependency review", "Infrastructure plan"]
}

# `main` changes only through a pull request that passed its checks. No approval is asked for,
# since nobody can approve their own.
resource "github_repository_ruleset" "main" {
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

# Anyone else's pull request needs the owner's approval, as the code owner. The owner may merge without one.
resource "github_repository_ruleset" "review" {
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

# A release tag is what gets deployed: once made it stays where it is.
resource "github_repository_ruleset" "release_tags" {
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
