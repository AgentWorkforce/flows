import assert from 'node:assert/strict';

export function assertSharedReview(review) {
  const id = value => assert.ok(typeof value === 'string' && value.trim(), 'Expected a non-empty receipt ID');
  id(review?.messageId);
  assert.equal(review.viewers?.length, 2);
  assert.deepEqual(review.viewers.map(viewer => viewer.name).sort(), ['uc2-presenter', 'uc2-teammate']);
  for (const viewer of review.viewers) {
    id(viewer.observed); id(viewer.reply);
    assert.equal(viewer.observed, review.messageId);
  }
  assert.equal(new Set([review.messageId, ...review.viewers.map(viewer => viewer.reply)]).size, 3,
    'Viewer reply receipts must be distinct from each other and the review post');
}
