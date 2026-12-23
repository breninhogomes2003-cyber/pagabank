# Security Specification — PagBank WhatsApp Leads & Admin

## 1. Data Invariants
1. **PII Isolation**: Submitted phone numbers (`whatsappLeads/{leadId}`) contain personally identifiable information (PII). Public and non-admin authenticated users MUST NEVER be allowed to `get`, `list`, `update`, or `delete` documents in `whatsappLeads`.
2. **Public Create Integrity**: Any visitor may submit a new lead via `create` on `whatsappLeads/{leadId}` ONLY when:
   - `leadId` matches `^[a-zA-Z0-9_-]+$` and is `<= 128` characters.
   - Exact required/allowed keys match `['phoneFormatted', 'phoneDigits', 'channel', 'status', 'createdAt']`.
   - `channel` is strictly `'whatsapp'`.
   - `status` starts strictly as `'pendente'`.
   - `phoneFormatted` matches `^\([0-9]{2}\) [0-9]{4,5}-[0-9]{4}$` (`14..15` chars).
   - `phoneDigits` matches `^[0-9]{10,11}$` (`10..11` chars).
   - `createdAt == request.time`.
3. **Admin Authorization**: Admin access requires BOTH `request.auth != null` AND `request.auth.token.email_verified == true` AND either:
   - `request.auth.token.email == 'brennogomes2003@gmail.com'`, OR
   - `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`.
4. **Immutable Fields on Update**: When an admin updates a lead's `status`, `phoneFormatted`, `phoneDigits`, `channel`, and `createdAt` must remain unchanged, `affectedKeys()` must be strictly `['status', 'updatedAt']`, and `updatedAt == request.time`.
5. **No Self-Assigned Admin Roles**: `/admins/{adminId}` denies all client writes (`allow write: if false`).

## 2. Dirty Dozen Malicious Payloads (All Must Be Denied)
1. **Unauthenticated list scrape**: `LIST /whatsappLeads` without auth → `PERMISSION_DENIED`.
2. **Unauthenticated get read**: `GET /whatsappLeads/lead_123` without auth → `PERMISSION_DENIED`.
3. **Non-admin authenticated read**: `LIST /whatsappLeads` signed in as `attacker@gmail.com` → `PERMISSION_DENIED`.
4. **Email spoof without verification**: `LIST /whatsappLeads` with `email: 'brennogomes2003@gmail.com'`, `email_verified: false` → `PERMISSION_DENIED`.
5. **Shadow field on create**: `CREATE /whatsappLeads/abc` with extra field `isAdmin: true` → `PERMISSION_DENIED`.
6. **Status shortcut on create**: `CREATE /whatsappLeads/abc` with `status: 'concluido'` → `PERMISSION_DENIED`.
7. **Forged client timestamp on create**: `CREATE /whatsappLeads/abc` with `createdAt: '2020-01-01T00:00:00Z'` → `PERMISSION_DENIED`.
8. **Invalid phone format / 1MB string poisoning**: `CREATE /whatsappLeads/abc` with oversized `phoneFormatted` → `PERMISSION_DENIED`.
9. **ID poisoning**: `CREATE /whatsappLeads/<1.5KB string>` → `PERMISSION_DENIED`.
10. **Public update**: `UPDATE /whatsappLeads/abc` without admin auth → `PERMISSION_DENIED`.
11. **Admin update tampering immutable field**: Admin updates `phoneDigits` alongside `status` → `PERMISSION_DENIED`.
12. **Self-assign admin role**: Signed-in user executes `CREATE /admins/<uid>` → `PERMISSION_DENIED`.
