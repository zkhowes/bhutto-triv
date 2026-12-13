import type { ReviewablePayload } from "./ai";
import { reviewFields } from "./draft-review";

// A short-lived tab handoff for the selected draft. Submission always validates
// the signature, user, content and expiry on the server.
const storageKey = "bhutto:draft-review:v1";
export function rememberDraftReview(question: ReviewablePayload, receipt: string) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ draft: reviewFields(question), receipt }));
  } catch { /* Storage may be unavailable in a private browsing session. */ }
}
export function matchingReviewReceipt(question: ReviewablePayload): string | undefined {
  try {
    const item = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (item && JSON.stringify(item.draft) === JSON.stringify(reviewFields(question))) return item.receipt;
  } catch { /* The normal submit-time review is still available. */ }
}
