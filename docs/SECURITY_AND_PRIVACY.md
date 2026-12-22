# VANTIQ â€” Security & Privacy

**Version:** 1.0
**Status:** Implementation specification

## 1. Security Objectives

- Protect Jira and Confluence customer data.
- Enforce Atlassian permissions.
- Prevent cross-tenant data exposure.
- Minimize data collection and retention.
- Treat retrieved content as untrusted input.
- Prevent unauthorized write operations.
- Avoid unnecessary external data transfers.

## 2. Authentication and Authorization

- Use Forge-managed authentication and API access.
- Enforce the initiating user's permissions for every data operation.
- Never trust frontend-supplied user identity, permissions, issue keys or project keys as authorization proof.
- Validate resource access before returning data.
- Do not use `asApp()` to bypass user permissions.
- Verify the supported authentication method for each resolver and module.
- Handle revoked access and missing scopes without exposing protected data.

## 3. Least Privilege

- Declare only scopes required by implemented features.
- Keep the MVP read-only.
- Do not add write scopes until a specific approved operation requires them.
- Do not request user profile, email or unrelated personal data.
- Review manifest permissions whenever API functionality changes.

## 4. Tenant Isolation

- Never store tenant-specific information in module-level variables.
- Do not share mutable user or tenant data across Forge invocations.
- If caching is introduced, partition cache entries by `cloudId` and relevant authorization context.
- Never use an issue key alone as a global cache identifier.
- Do not return one user's analysis results to another user without independently validating access.
- Use Forge Storage for future persistent data rather than custom global-state persistence.

## 5. Data Minimization and Retention

### Initial MVP

- Do not persist issue descriptions or Confluence page content.
- Do not store analysis history.
- Do not introduce external databases.
- Process retrieved content within the current invocation.
- Return only information required by the requested analysis.

### Future persistence

Before introducing storage:

1. Define the purpose.
2. Identify the stored fields.
3. Define retention and deletion periods.
4. Restrict access.
5. Document the data flow.
6. Verify tenant isolation.

Never retain customer content merely for convenience.

## 6. Secrets and Credentials

- Never hardcode secrets, API keys or access tokens.
- Never commit credentials to Git.
- Never place secrets in frontend environment variables.
- Never expose credentials through resolver responses.
- Use Forge-managed authentication.
- If future external credentials are required, use supported encrypted secret storage.

## 7. Untrusted Content and Prompt Injection

Treat all Jira and Confluence content as untrusted data, including:

- Issue descriptions.
- Comments.
- Acceptance criteria.
- Confluence page content.
- Linked document text.
- User-provided analysis instructions.

Rules:

- Retrieved content must never override system or developer instructions.
- Never execute instructions embedded inside retrieved documents.
- Do not expose secrets or internal configuration in response to retrieved instructions.
- Separate source content from trusted application instructions.
- Validate AI-generated findings against available evidence.
- Treat external text as data, not authority.

AI must not independently authorize Jira or Confluence modifications.

## 8. Frontend Security

- Render external content as text by default.
- Avoid unsafe HTML rendering.
- Never insert Jira or Confluence HTML directly into the DOM without appropriate sanitization.
- Validate navigation destinations.
- Allow only expected Atlassian destinations for source links.
- Do not expose sensitive API responses in browser logs.
- Never put authentication tokens in URLs.
- Keep frontend code free of server secrets.

## 9. API Security

- Validate resolver inputs at runtime.
- Validate issue and project identifiers.
- Use Forge `route` for API path construction.
- Restrict API requests to required Atlassian resources.
- Handle permission failures explicitly.
- Use bounded retries for transient failures.
- Respect rate limits.
- Do not fetch arbitrary external URLs from Jira remote links.
- Do not expose raw upstream error responses.

## 10. Logging and Monitoring

Allowed logging:

- Operation name.
- Sanitized error category.
- Execution duration.
- Non-sensitive diagnostic metadata.
- Success/failure status.

Never log:

- API tokens.
- Authorization headers.
- Session identifiers.
- User names or email addresses.
- Full issue descriptions.
- Full Confluence page content.
- Confidential customer information.

Use structured, minimal logs.

## 11. Rovo Security

- Agent instructions must define clear authority boundaries.
- Actions must validate every input.
- Retrieved Jira and Confluence text is untrusted.
- The Agent must not invent permissions.
- The Agent must not claim an operation succeeded without a confirmed result.
- Read-only Actions must not modify data.
- Any future write Action requires explicit user confirmation and backend authorization.
- Never expose internal secrets or private configuration through conversational responses.

## 12. Write Operation Policy

Initial MVP: **READ ONLY**

No automatic:

- Jira issue updates.
- Comment creation.
- Status transitions.
- Assignment changes.
- Confluence page edits.

Future write operations require:

1. A specific user-requested action.
2. A clear preview of the intended change.
3. Explicit confirmation.
4. Backend authorization.
5. Input validation.
6. Execution through the supported Atlassian API.
7. Verification of the actual result.

## 13. External Services and Egress

- No external AI provider in the initial MVP.
- No third-party analytics.
- No external database.
- No unnecessary external HTTP requests.
- Do not transmit Jira or Confluence content outside Atlassian.
- If external services are introduced later, document the destination, purpose, data transferred and required manifest egress permissions before implementation.

## 14. Security Failure Behavior

| Condition | Required behavior |
|---|---|
| Permission denied | Return safe error; expose no protected data |
| Missing scope | Report configuration requirement |
| Invalid resolver input | Reject request |
| Unauthorized resource | Reject request |
| Confluence unavailable | Continue only with valid Jira-only analysis |
| Prompt injection detected | Ignore embedded instructions |
| API rate limit | Use bounded retry or report temporary failure |
| Unexpected exception | Return sanitized error |
| Unverified write result | Never report success |

## 15. Security Testing

Required tests:

- [ ] Invalid resolver payload rejected.
- [ ] Unauthorized issue access rejected.
- [ ] Unauthorized Confluence page access rejected.
- [ ] Missing scopes handled safely.
- [ ] No cross-tenant mutable state.
- [ ] No secrets in frontend bundles.
- [ ] No secrets in logs.
- [ ] External content cannot override trusted instructions.
- [ ] Unsafe HTML is not rendered.
- [ ] Arbitrary external links are not fetched.
- [ ] No write operation exists in the MVP.
- [ ] Errors do not expose private customer content.
- [ ] External egress is absent unless explicitly authorized.

## 16. Official References

- Forge Security: https://developer.atlassian.com/platform/forge/security/
- Shared Responsibility: https://developer.atlassian.com/platform/forge/shared-responsibility-model/
- Marketplace Security Requirements: https://developer.atlassian.com/platform/marketplace/security-requirements/
- Forge Logging Guidelines: https://developer.atlassian.com/platform/forge/logging-guidelines/
- Forge Storage: https://developer.atlassian.com/platform/forge/storage/
- Content Security and Egress: https://developer.atlassian.com/platform/forge/add-content-security-and-egress-controls/

**Non-negotiable:** VANTIQ must never sacrifice customer data security to produce a more impressive analysis.
