# OpenTofu; the version is pinned in mise.toml.
terraform {
  required_version = ">= 1.7"
  required_providers {
    google      = { source = "hashicorp/google", version = "~> 7.0" }
    google-beta = { source = "hashicorp/google-beta", version = "~> 7.0" }
    github      = { source = "integrations/github", version = "~> 6.0" }
  }
  # State stays on the machine that applies, outside git: a remote bucket would need billing.
}

# Signed in with `gcloud auth application-default login`.
provider "google" {
  project               = var.project_id
  billing_project       = var.project_id
  user_project_override = true
}

provider "google-beta" {
  project               = var.project_id
  billing_project       = var.project_id
  user_project_override = true
}

# Signed in with `gh auth login`.
provider "github" {
  owner = var.github_owner
}
