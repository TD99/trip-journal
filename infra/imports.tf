# Takes over what was first set up by hand. Does nothing unless `adopt` is set.

import {
  for_each = local.adopt
  to       = google_firebase_project.this
  id       = "projects/${var.project_id}"
}

import {
  for_each = local.adopt
  to       = google_firebase_web_app.this
  id       = "projects/${var.project_id}/webApps/${each.value.web_app_id}"
}

import {
  for_each = local.adopt
  to       = google_firestore_database.this
  id       = "projects/${var.project_id}/databases/(default)"
}

import {
  for_each = local.adopt
  to       = google_firebase_hosting_site.this
  id       = "projects/${var.project_id}/sites/${var.project_id}"
}

import {
  for_each = var.custom_domain == "" ? {} : local.adopt
  to       = google_firebase_hosting_custom_domain.this[var.custom_domain]
  id       = "projects/${var.project_id}/sites/${var.project_id}/customDomains/${var.custom_domain}"
}

import {
  for_each = local.adopt
  to       = google_iam_workload_identity_pool.github
  id       = "projects/${var.project_id}/locations/global/workloadIdentityPools/github"
}

import {
  for_each = local.adopt
  to       = google_iam_workload_identity_pool_provider.actions
  id       = "projects/${var.project_id}/locations/global/workloadIdentityPools/github/providers/actions"
}

import {
  for_each = local.adopt
  to       = google_service_account.deploy
  id       = "projects/${var.project_id}/serviceAccounts/github-production@${var.project_id}.iam.gserviceaccount.com"
}

import {
  for_each = local.adopt
  to       = github_repository.this
  id       = var.github_repository
}

import {
  for_each = local.adopt
  to       = github_workflow_repository_permissions.this
  id       = var.github_repository
}

import {
  for_each = local.adopt
  to       = github_repository_environment.production
  id       = "${var.github_repository}:application"
}

import {
  for_each = local.adopt
  to       = github_repository_environment_deployment_policy.main
  id       = "${var.github_repository}:application:${each.value.deployment_policy_id}"
}

import {
  for_each = var.release_app_client_id == "" ? {} : local.adopt
  to       = github_actions_variable.release_app[0]
  id       = "${var.github_repository}:RELEASE_APP_CLIENT_ID"
}

locals {
  adopt = var.adopt == null ? {} : { this = var.adopt }

  adopted_variables = var.adopt == null ? [] : concat(
    ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_APP_ID", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "GCP_WORKLOAD_IDENTITY_PROVIDER", "GCP_SERVICE_ACCOUNT", "SITE_URL"],
    var.custom_domain == "" ? [] : ["VITE_CUSTOM_DOMAIN"],
  )
}

import {
  for_each = toset(local.adopted_variables)
  to       = github_actions_environment_variable.production[each.value]
  id       = "${var.github_repository}:application:${each.value}"
}

import {
  for_each = local.adopt
  to       = google_service_account.infra
  id       = "projects/${var.project_id}/serviceAccounts/github-infra@${var.project_id}.iam.gserviceaccount.com"
}

import {
  for_each = local.adopt
  to       = github_repository_environment.infrastructure
  id       = "${var.github_repository}:infrastructure"
}

import {
  for_each = local.adopt
  to       = github_repository_environment_deployment_policy.infrastructure_main
  id       = "${var.github_repository}:infrastructure:${each.value.infrastructure_policy_id}"
}

import {
  for_each = var.infra_app_client_id == "" ? {} : local.adopt
  to       = github_actions_variable.infra_app[0]
  id       = "${var.github_repository}:INFRA_APP_CLIENT_ID"
}

locals {
  adopted_infrastructure_variables = var.adopt == null ? [] : concat(
    ["GCP_WORKLOAD_IDENTITY_PROVIDER", "GCP_SERVICE_ACCOUNT", "TF_PROJECT_ID", "TERRASTATE_ADDRESS"],
    [for name, value in { TF_CUSTOM_DOMAIN = var.custom_domain, TF_AUTH_DOMAIN = var.auth_domain, TF_RELEASE_APP_CLIENT_ID = var.release_app_client_id } : name if value != ""],
  )
}

import {
  for_each = toset(local.adopted_infrastructure_variables)
  to       = github_actions_environment_variable.infrastructure[each.value]
  id       = "${var.github_repository}:infrastructure:${each.value}"
}
