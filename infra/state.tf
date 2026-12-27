# The state is encrypted by OpenTofu and kept on the `tfstate` branch, so that this machine and GitHub
# share one. scripts/infra.mjs fetches it before a plan and sends it back after an apply.
terraform {
  backend "local" {
    path = "../.tfstate/terraform.tfstate"
  }

  encryption {
    key_provider "pbkdf2" "main" {
      passphrase = var.state_passphrase
    }
    method "aes_gcm" "main" {
      keys = key_provider.pbkdf2.main
    }
    method "unencrypted" "migrate" {}
    state {
      method = method.aes_gcm.main
      # Only for reading the state from before it was encrypted.
      fallback {
        method = method.unencrypted.migrate
      }
    }
    plan {
      method = method.aes_gcm.main
    }
  }
}

variable "state_passphrase" {
  description = "Encrypts the state and saved plans. Set as TF_VAR_state_passphrase."
  type        = string
  sensitive   = true
}
