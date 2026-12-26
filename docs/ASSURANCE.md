# Limitrum security evidence for independent review

Candidate 0.2.0-rc.1. This is an internal readiness record. No independent audit, certification, customer approval or regulator endorsement is claimed.

## Recommended scope

Use [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) Level 2 as a proposed technical verification target for the public API and its operational environment. The assessor should pin the standard version and agree which requirements apply, then map evidence and exceptions to each requirement. No ASVS level has been awarded. If customers require organizational certification, scope [ISO/IEC 27001](https://www.iso.org/standard/27001) separately with the service operator and an accredited certification body. A SOC 2 report is another distinct engagement and would need an independent practitioner.

| Review area | Available evidence | Open work |
| --- | --- | --- |
| Supply chain | Frozen lock, registry audits, four real consumer installations as one dependency graph, CycloneDX inventory and Microsoft notices | Independent review of bundled code, publisher identity, signed provenance and retained immutable build evidence |
| Model boundary | Schema and allowlist tests, trusted cost and target selection, two local Qwen3 cases | Account-specific hosted model validation and data-processing agreements |
| Credentials and identity | Per-tenant random keys and digest lookup, conflicting credentials rejected, exact agent binding, Microsoft capability checks | Customer onboarding, human administrator MFA, secret rotation exercise and offboarding records |
| Tenant separation | Distinct local SQLite files, HTTP and MCP session checks, process failover, persistent per-tenant quota | Independent tenant boundary review, workload separation and external identity provider review |
| Budget integrity | Concurrent requests, transaction-scoped policy reads and journal writes, restart checks | External action reconciliation, multi-host consistency, backup restoration and disaster recovery objectives |
| Transport | Loopback HTTPS, certificate verification, rate and connection limits, non-root containers, private gateway network | Trusted public certificate, DNS and external perimeter review, DDoS protection and renewal monitoring |
| Evidence integrity | Per-agent audit linkage, local AgentMesh audit verification | Protected external audit retention, independent anchoring, access controls, alert review and deletion policy |
| Privacy | Synthetic test data and disabled ingress access logging | Data inventory, minimization, processing regions, retention, deletion and consent rules for real customer data |
| Operations | Runbook, credential revocation sequence and a disposable failover exercise | Named operators, patch deadlines, incident exercises, continuous monitoring, independent review and retest |

## Evidence collection

Reproduce [the release checks](RELEASE_OPERATIONS.md) in a disposable environment using no production secrets. Record the full Git revision, source checksum, runtime versions, package checksums, build workflow identity, test outputs, failed checks and remediation history. Preserve per-run hashes and timestamps privately. Exclude API keys, credentials, real customer prompts and unredacted personal information.

The two-process test issues 28 concurrent requests across three synthetic tenants. Five 10-dollar approvals and two 25-dollar approvals reach separate 50-dollar limits. A third tenant permits four one-dollar requests and rejects six at admission. Three subsequent checks confirm persistence after worker loss and replacement. Twenty-four decisions reach the journal. A quota rejection stops before that journal. The test checks linkage and accepted totals. The separate HTTPS test runs two containers on the same machine and checks each replica in isolation after failover. No availability percentage, distributed consensus, multi-region resilience or statistical security guarantee follows from these tests.

## Deliverables to request from an assessor

- Legal identity, independence statement, named reviewer, dates, authorized staging environment and written scope.
- Requirements matrix with applicability, tested build and configurations, evidence identifiers, residual risks, owners and remediation deadlines.
- Confidential findings report and independent verification of corrections.
- Public summary stating the exact system, scope, limitations, date and any validity period. Confirm publication rights before quoting a report.

Do not process customer data or announce certification on the strength of these internal checks. Track unresolved control ownership and the assessor's decision separately from code publication.
