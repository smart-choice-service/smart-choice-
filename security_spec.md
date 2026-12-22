# Security Specification: `/bookings/{bookingId}`, `/partners/{partnerId}`, `/service_orders/{orderId}`, `/users/{userId}` & Delivery Collections

## 1. Data Invariants
1. Every `/bookings/{bookingId}` document must have an ID matching `^[a-zA-Z0-9_\-]+$` (<= 128 chars) strictly equal to `data.bookingId`.
2. On `create` in `/bookings/{bookingId}`, `customerId` must strictly equal `request.auth.uid`, `status` must equal `'pending'`, and `createdAt == request.time && updatedAt == request.time`.
3. `bookingId`, `customerId`, and `createdAt` are immutable for the lifetime of `/bookings/{bookingId}`.
4. On `/bookings/{bookingId}`, once `status` reaches `'completed'` or `'cancelled'`, non-admin clients cannot mutate the document (Terminal State Locking).
5. Only `isAdmin()`, the booking customer (`customerId == request.auth.uid`), the assigned partner (`partnerId == request.auth.uid || partnerUid == request.auth.uid`), or an `isRegisteredPartner()` listening/claiming `status == 'pending'` bookings can `get`, `list`, or perform allowlisted `update` transitions on `/bookings/{bookingId}`.
6. Every `/partners/{partnerId}` document must have `id == partnerId` matching `^[a-zA-Z0-9_\-]+$`, `partnerUid == request.auth.uid` on create, and must NOT store private PII (`phone`, `email`, `idNumber`, `homeAddress`).
7. On `/partners/{partnerId}`, `allow list` is restricted to verified users querying approved partner records or their own partner entry (`resource.data.approvalStatus == 'approved' || resource.data.partnerUid == request.auth.uid || isAdmin()`).
8. Every `/service_orders/{orderId}` document preserves strict `customerUid == request.auth.uid`, immutable timestamps, terminal state locking, and non-PII storage.
9. Hidden commission rates (`delivery_settings/commission`) are readable and writable strictly by `isAdmin()`. Public delivery rate calculation (`delivery_settings/global`) allows `get` only by verified users.
10. Delivery Boy collections (`delivery_riders`, `delivery_wallets`, `delivery_cash_ledger`, `delivery_deposit_receipts`, `delivery_shift_logs`, `delivery_fraud_alerts`) restrict reads/list queries strictly to `riderUid == request.auth.uid` or `isAdmin()`. Only `isAdmin()` can approve/reject deposit receipts or clear company due at the office, and riders can never reduce `totalPenalties`.
11. Emergency `/delivery_sos_alerts/{alertId}` can only be created with `riderUid == request.auth.uid` and `status == 'Pending'`, and only `isAdmin()` can resolve (`status: 'Resolved'`) or delete alerts.
12. Accident reports `/delivery_accident_reports/{reportId}` enforce `photos.size() <= 4`, `riderUid == request.auth.uid`, `status == 'Pending'`, and `insuranceClaimAmount == 0` on create; only `isAdmin()` can update `status`, `insuranceClaimAmount`, or `adminNotes`.
13. Verified customers can update only `['averageRating', 'ratingCount', 'updatedAtIso', 'updatedAt']` on `/delivery_riders/{riderId}` within bounds `[1..5]` without modifying `riderUid`, `approvalStatus`, or `isAutoBlocked`.
14. Batch deliveries `/delivery_batches/{batchId}` enforce `riderUid == request.auth.uid || isAdmin()` on reads/list/create, validate `orderIds.size() <= 10` and numeric route/earning bounds, lock terminal states (`'completed'`, `'cancelled'`), and permit non-admin updates strictly on progress/route fields for the owning `riderUid`.
15. `/users/{userId}` stores registered customer (`role: 'customer'`) and partner (`role: 'partner'` or `'driver'`) profiles including `name`/`fullName`, `mobileNumber`/`phoneNumber`, and `role`; non-admin clients can only write their own UID (`isOwner(userId)`) with `role in ['customer', 'partner', 'driver']` and `status in ['pending', 'approved']` (cannot self-escalate to `'admin'` or unblock `'blocked'`/`'rejected'` accounts), and only `isAdmin()` can `list` all users.
16. `/orders/{orderId}` stores cross-device orders, service requests, and withdrawal requests (`orderId == orderId`, `userUid == request.auth.uid` on create, initial `status in ['pending', 'Pending']` for non-admin, `createdAt == request.time && updatedAt == request.time`), locks terminal states (`completed`, `cancelled`, `Paid`, `Paid to Bank`, `Rejected`), and restricts `get`/`list` strictly to `userUid == request.auth.uid || partnerUid == request.auth.uid || isAdmin()`, plus `status == 'pending' && orderType in ['order', 'request']` for `isRegisteredPartner()` (withdrawals remain strictly private).

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated `create` on `/bookings/{bookingId}` or `/orders/{orderId}` (`request.auth == null`) -> PERMISSION_DENIED
2. Unverified email user `create` on `/bookings/{bookingId}` (`email_verified == false`) -> PERMISSION_DENIED
3. Identity spoofing `create` on `/bookings/{bookingId}` or `/orders/{orderId}` (`customerId != request.auth.uid` / `userUid != request.auth.uid`) -> PERMISSION_DENIED
4. State shortcutting `create` on `/bookings/{bookingId}` or `/orders/{orderId}` (`status: 'accepted'` or `'Paid'` by non-admin) -> PERMISSION_DENIED
5. Ghost/shadow field injection on `create` (`isVerified: true` or `adminOverride: true`) -> PERMISSION_DENIED
6. Resource poisoning ID (`bookingId` / `orderId` > 128 chars or containing `/`) -> PERMISSION_DENIED
7. Timestamp spoofing on `create` (`createdAt` != `request.time`) -> PERMISSION_DENIED
8. Shadow field update by customer/partner (`affectedKeys` includes `'amount'` or `'payment'`) -> PERMISSION_DENIED
9. Mutating `customerId`, `bookingId`, `userUid`, `orderId`, or `createdAt` on `update` -> PERMISSION_DENIED
10. Post-terminal state mutation (`existing.status == 'completed'` -> `'pending'` or `existing.status == 'Paid'` -> `'Pending'`) -> PERMISSION_DENIED
11. Unbounded `list` scraping on `/bookings`, `/orders`, `/delivery_wallets`, or `/delivery_deposit_receipts` by non-owner/non-admin -> PERMISSION_DENIED
12. Privilege escalation on `/users/{userId}` (`role: 'admin'`) or rider self-approving `/delivery_deposit_receipts/{receiptId}` (`status: 'Approved'`) -> PERMISSION_DENIED
