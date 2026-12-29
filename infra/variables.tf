variable "project_id" {
  description = "Firebase project id."
  type        = string
}

variable "location" {
  description = "Firestore location. It cannot be changed once the database exists."
  type        = string
  default     = "europe-west6"
}

variable "github_owner" {
  type = string
}

variable "github_repository" {
  type = string
}

variable "repository_description" {
  type    = string
  default = "A neat web-based planner for group holidays"
}

variable "repository_topics" {
  type    = list(string)
  default = ["travel", "trip-planner", "group-travel", "react", "typescript", "pwa", "firebase"]
}

variable "web_app_name" {
  type    = string
  default = "Trip Journal"
}

variable "custom_domain" {
  description = "Extra address for the site, or empty. Its DNS records are set up by hand."
  type        = string
  default     = ""
}

variable "auth_domain" {
  description = "Domain the sign-in pages are served from. Empty means <project>.firebaseapp.com."
  type        = string
  default     = ""
}

variable "release_app_client_id" {
  description = "Client ID of the release GitHub App, or empty. The app and its private key are set up by hand."
  type        = string
  default     = ""
}

variable "adopt" {
  description = "Set for a project that already exists, to take its resources over instead of creating them."
  type = object({
    web_app_id               = string
    deployment_policy_id     = number
    infrastructure_policy_id = number
  })
  default = null
}

variable "infra_app_client_id" {
  description = "Client ID of the GitHub App that lets the infrastructure workflow change repository settings, or empty."
  type        = string
  default     = ""
}
