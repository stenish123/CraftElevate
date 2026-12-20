import fs from 'node:fs';
import assert from 'node:assert/strict';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8')) as {
  firestore: Record<string, unknown>;
};

const checks: Array<[string, boolean]> = [
  ['1. Global default-deny safety net present', /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/.test(rules)],
  ['2. Verified user write gate enforced', /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/.test(rules)],
  ['3. Path ID poisoning guard present', rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')")],
  ['4. Identity spoofing blocked in isValidProduct', /function isValidProduct[\s\S]*?data\.ownerId == request\.auth\.uid/.test(rules)],
  ['5. Shadow field injection blocked via hasOnly on create', rules.includes('incoming().keys().hasOnly(')],
  ['6. Shadow updates blocked via affectedKeys().hasOnly', rules.includes('incoming().diff(existing()).affectedKeys().hasOnly(')],
  ['7. Safe imageUrl blocks base64 blobs and javascript: URLs', rules.includes("val.matches('^(https://|/).*')") && rules.includes('val.size() <= 500')],
  ['8. Unbounded tags array capped at 10', rules.includes('tags.size() <= 10')],
  ['9. Temporal integrity enforces request.time on createdAt/updatedAt', rules.includes('incoming().createdAt == request.time') && rules.includes('incoming().updatedAt == request.time')],
  ['10. Orphaned storefront listings blocked via exists/get', rules.includes('exists(/databases/$(database)/documents/products/$(incoming().productId))')],
  ['11. Terminal state locking on closed inquiries', rules.includes("existing().status != 'closed'")],
  ['12. No blanket allow list: if isSignedIn()', !/allow list:\s*if\s*isSignedIn\(\)\s*;/.test(rules)],
  ['13. Every blueprint collection has a matching rule block', Object.keys(blueprint.firestore).every((p) => rules.includes(`match ${p}`)) && Object.keys(blueprint.firestore).length === 6],
];

let passed = 0;
for (const [label, ok] of checks) {
  assert.equal(ok, true, `FAILED: ${label}`);
  passed += 1;
}

console.log(`Passed ${passed}/${checks.length} Firestore rules security contract checks.`);
