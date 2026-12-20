# CraftElevate Firestore Security Specification

## Data Invariants
1. Default-deny catch-all blocks every unlisted collection path.
2. All writes require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
3. Private PII (`users/{userId}` including `whatsappNumber`, `inquiries/{inquiryId}` including `buyerContact`) is readable only by its owner (or buyer/seller for inquiries).
4. `storefrontListings` allows public `get`/`list` strictly when `status == 'published'` and contains no private PII.
5. `storefrontListings` creation requires the referenced `products/{productId}` to exist and belong to `request.auth.uid`.
6. `inquiries` creation requires the referenced `storefrontListings/{listingId}` to exist, be `published`, and match `sellerId`.
7. Closed inquiries (`existing().status == 'closed'`) are terminally locked against further updates; client deletes are forbidden.
8. Every create enforces `keys().hasAll(...) && keys().hasOnly(...)` and server timestamps (`request.time`); every update enforces `isValid[Entity]`, immutable identity/createdAt fields, and `affectedKeys().hasOnly(...)`.

## Dirty Dozen Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated write to `/products/p1`.
2. Spoofed `ownerId` (`"victim-uid"`) on `/products/p1` create.
3. Shadow field injection (`isAdmin: true`) on `/users/{uid}` create.
4. Shadow update injecting `isPublishedToStorefront: true` during a normal product edit.
5. Base64 data URL or `javascript:` URL in `imageUrl`.
6. Oversized `tags` array (`11` elements) in `/products/p1`.
7. Document ID containing invalid characters (`"../../bad$id"`).
8. Backdated client timestamp in `createdAt` or `updatedAt`.
9. Orphaned `/storefrontListings/s1` pointing to a nonexistent `productId`.
10. Cross-user `get` of `/users/{otherUid}` or `list` of `/products` without `ownerId == request.auth.uid`.
11. Updating an inquiry after its status is already `'closed'`.
12. Deleting an inquiry document as buyer or seller.
