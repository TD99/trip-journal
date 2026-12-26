#!/usr/bin/env bash
# Lets GitHub Actions deploy without any stored key (Workload Identity Federation).
# Run once, in Google Cloud Shell (https://shell.cloud.google.com), as an owner of the project:
#   bash setup-deploy-identity.sh <firebase-project-id> <github-owner/repo>
# It prints the values to put on the two GitHub environments. Safe to run again.
set -euo pipefail

PROJECT="${1:?Firebase project id}"
REPO="${2:?GitHub owner/repo}"
NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
POOL=github
PROVIDER=actions

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com firebasehosting.googleapis.com firebaserules.googleapis.com serviceusage.googleapis.com --project "$PROJECT"

gcloud iam workload-identity-pools describe "$POOL" --location=global --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub" --project "$PROJECT"

# Only this repository may use the pool, and each account only from its own environment.
gcloud iam workload-identity-pools providers describe "$PROVIDER" --workload-identity-pool="$POOL" --location=global --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --workload-identity-pool="$POOL" --location=global --project "$PROJECT" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repo_env=assertion.repository+'/'+assertion.environment" \
    --attribute-condition="assertion.repository=='$REPO'"

# A new service account takes a while to be known everywhere, and binding it too soon fails.
retry() {
  local attempt
  for attempt in 1 2 3 4 5 6; do
    "$@" >/dev/null && return
    echo "Not ready yet, trying again in 10 seconds..." >&2
    sleep 10
  done
  "$@" >/dev/null
}

account() { # name, environment, roles...
  local name="$1" environment="$2"; shift 2
  local email="$name@$PROJECT.iam.gserviceaccount.com"
  gcloud iam service-accounts describe "$email" --project "$PROJECT" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$name" --display-name="GitHub $environment deploy" --project "$PROJECT"
  for role in "$@"; do
    retry gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$email" --role="$role" --condition=None
  done
  retry gcloud iam service-accounts add-iam-policy-binding "$email" --project "$PROJECT" --role=roles/iam.workloadIdentityUser \
    --member="principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repo_env/$REPO/$environment"
}

account github-production production roles/firebasehosting.admin roles/firebaserules.admin roles/datastore.indexAdmin roles/serviceusage.serviceUsageConsumer roles/serviceusage.apiKeysViewer
# Previews publish a site and add its address to sign-in; they cannot touch the database or its rules.
account github-preview preview roles/firebasehosting.admin roles/firebaseauth.admin roles/serviceusage.serviceUsageConsumer roles/serviceusage.apiKeysViewer

echo
echo "GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
echo "production: GCP_SERVICE_ACCOUNT=github-production@$PROJECT.iam.gserviceaccount.com"
echo "preview:    GCP_SERVICE_ACCOUNT=github-preview@$PROJECT.iam.gserviceaccount.com"
