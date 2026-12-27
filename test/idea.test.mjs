import assert from 'node:assert/strict';
import test from 'node:test';
import { blankIdea, validIdeaInput } from '@muse/contracts';

test('idea mutations accept bounded owner-editable fields and a matching revision shape', () => {
  const draft = { ...blankIdea, id: null, version: 0, title: 'Draft' };
  assert.ok(validIdeaInput('save', draft));
  for (const override of [
    { title: ' ' },
    { id: null, version: 2 },
    { credit: 'x'.repeat(161) },
    { title: 'a\0b' },
    { description: 'x'.repeat(701) },
    { original: 'true' },
    { review: 'approved' },
  ]) {
    assert.equal(validIdeaInput('save', { ...draft, ...override }), false);
  }
  const ref = { id: '33333333-3333-4333-8333-333333333333', version: 1 };
  for (const op of ['submit', 'remove-image']) {
    assert.ok(validIdeaInput(op, ref));
    assert.equal(validIdeaInput(op, { ...ref, original: true }), false);
    assert.equal(validIdeaInput(op, { ...ref, version: 0 }), false);
  }
  assert.equal(validIdeaInput('read', { owner: 'other' }), false);
});
