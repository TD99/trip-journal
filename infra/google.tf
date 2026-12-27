# Sign-in (Authentication > Google) is not here: managing it from code needs the Blaze plan.

resource "google_project_service" "this" {
  for_each = toset([
    "cloudresourcemanager.googleapis.com",
    "firebase.googleapis.com",
    "firebasehosting.googleapis.com",
    "firebaserules.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "serviceusage.googleapis.com",
    "sts.googleapis.com",
  ])
  service            = each.key
  disable_on_destroy = false
}

resource "google_firebase_project" "this" {
  provider   = google-beta
  project    = var.project_id
  depends_on = [google_project_service.this]
}

resource "google_firebase_web_app" "this" {
  provider     = google-beta
  display_name = var.web_app_name
  depends_on   = [google_firebase_project.this]
  lifecycle {
    ignore_changes = [display_name]
  }
}

data "google_firebase_web_app_config" "this" {
  provider   = google-beta
  web_app_id = google_firebase_web_app.this.app_id
}

# Rules and indexes are deployed with the app (firebase.json), not from here.
resource "google_firestore_database" "this" {
  name        = "(default)"
  location_id = var.location
  type        = "FIRESTORE_NATIVE"
  depends_on  = [google_project_service.this]
  lifecycle {
    prevent_destroy = true
  }
}

resource "google_firebase_hosting_site" "this" {
  provider   = google-beta
  site_id    = var.project_id
  depends_on = [google_firebase_project.this]
  lifecycle {
    ignore_changes  = [app_id]
    prevent_destroy = true
  }
}

resource "google_firebase_hosting_custom_domain" "this" {
  provider              = google-beta
  for_each              = toset(compact(concat([var.custom_domain], [for d in split(",", var.former_domains) : trimspace(d)])))
  site_id               = google_firebase_hosting_site.this.site_id
  custom_domain         = each.key
  redirect_target       = each.key != var.custom_domain && var.redirect_former_domains == "true" ? var.custom_domain : null
  wait_dns_verification = false
  lifecycle {
    ignore_changes  = [cert_preference]
    prevent_destroy = true
  }
}
