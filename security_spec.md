# Security Specification - OmniPass VMS

## 1. Data Invariants
- A Visit must have a `pnr` generated at creation.
- A Visit `status` can only be updated by specific roles (Host can approve/reject, Security can check-in/out).
- Visitors can only access their own visit records.
- User roles are immutable by the user themselves; only Admins or system processes can change them.
- All timestamps must be server-generated.

## 2. The Dirty Dozen Payloads (Rejection Tests)
1. **Self-Promotion**: Visitor tries to update their own `role` to 'admin'.
2. **Identity Spoofing**: User A tries to create a Visit with `visitorId` of User B.
3. **Ghost Field Injection**: User tries to add `isVIP: true` to a Visit document.
4. **Invalid State Transition**: Visitor tries to update `status` from 'pending' to 'approved'.
5. **Unauthorized Host Action**: User A (not the assigned host) tries to approve Visit for User B.
6. **Planner Overreach**: Planner tries to delete a Visit record.
7. **Security Bypass**: Security guard tries to update `hostEmail`.
8. **Malicious ID**: Using a 2KB string as a `visitId`.
9. **PII Leak**: Authenticated user tries to list all `users` profiles.
10. **Timestamp Fraud**: Visitor provides a client-side `createdAt` date from 2020.
11. **Asset Injection**: Visitor tries to add assets to their own visit before arriving.
12. **Orphaned Logistics**: Creating a TravelPlan for a non-existent `visitId`.

## 3. Test Runner
(I will implement a test suite in the next step to verify these)
