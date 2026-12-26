# Security

Report a problem privately to the repository owner, not in an issue.

Access is decided by `firestore.rules`, which deny everything they do not allow. Deployment uses short-lived credentials from GitHub's OIDC token; no key is stored in the repository or in GitHub.
