# The state lives on a Terrastate server behind Cloudflare Access, encrypted by OpenTofu before it
# leaves. The address and sign-in come from the environment (scripts/infra.mjs), so none of it is here.
terraform {
  backend "http" {
    headers = {
      "CF-Access-Client-Id"     = var.cf_access_client_id
      "CF-Access-Client-Secret" = var.cf_access_client_secret
    }
  }

  encryption {
    key_provider "pbkdf2" "main" {
      passphrase = var.state_passphrase
    }
    method "aes_gcm" "main" {
      keys = key_provider.pbkdf2.main
    }
    state {
      method   = method.aes_gcm.main
      enforced = true
    }
    plan {
      method   = method.aes_gcm.main
      enforced = true
    }
  }
}

variable "state_passphrase" {
  description = "Encrypts the state and saved plans. Set as TF_VAR_state_passphrase."
  type        = string
  sensitive   = true
}

variable "cf_access_client_id" {
  description = "Cloudflare Access service token in front of the state server."
  type        = string
}

variable "cf_access_client_secret" {
  type = string
}
