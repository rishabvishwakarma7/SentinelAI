# SentinelAI Security Rules Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Organization Isolation**: Every alert, incident, sensor, PCAP job, and audit log must belong to a valid `orgId` and reference an existing `/organizations/{orgId}` parent document.
2. **Membership & RBAC Integrity**: Only verified authenticated users who have a membership document in `/organizations/{orgId}/members/{uid}` (or are the organization owner / bootstrapped platform admin) may read or write org-scoped resources. Viewers are read-only; analysts can triage alerts, manage incidents, register sensors, and create PCAP jobs; only org owners or platform admins can manage member roles.
3. **PII Isolation**: User email addresses are isolated in `/users/{userId}/private/info` and are readable/writable strictly by the owning UID or verified platform admin.
4. **Immutable Audit Logs**: Entries in `/organizations/{orgId}/auditLogs/{logId}` are append-only (`update` and `delete` are unconditionally denied).
5. **Terminal State Locking**: Alerts with `status == 'resolved'` and Incidents with `status == 'closed'` cannot be mutated by non-admin members.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Alert Read**: Unauthenticated read on `/organizations/org-1/alerts/alert-1`.
2. **Cross-Tenant Org Leak**: Authenticated member of `org-a` attempting to `get` or `list` `/organizations/org-b/alerts`.
3. **Self-Assigned Admin Role Escalation**: User creating `/organizations/org-1/members/{uid}` with `role: "admin"` when they are not the org owner.
4. **Shadow Field Injection**: Creating an alert with an extra undeclared field `isVerified: true` or `bypassFirewall: true`.
5. **ID Poisoning**: Creating a document with a 300-character ID or invalid characters (`../admin`).
6. **Author UID Spoofing**: Creating an alert where `createdByUid` does not equal `request.auth.uid`.
7. **Timestamp Forgery**: Creating or updating an incident with a client-forged `createdAt` instead of `request.time`.
8. **Audit Log Tampering**: Attempting to `update` or `delete` an entry in `/organizations/org-1/auditLogs/log-1`.
9. **Terminal State Bypass**: Non-admin analyst attempting to reopen or modify an alert whose existing `status` is `'resolved'`.
10. **Viewer Privilege Escalation**: Member with `role: "viewer"` attempting to acknowledge an alert or create an incident.
11. **PII Scraping**: Authenticated user A reading `/users/{userB}/private/info`.
12. **Unbounded Array Exhaustion**: Creating an incident with 15 `linkedAlertIds` (exceeds bounded `<= 10` limit).
