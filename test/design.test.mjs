import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buttonStates,
  fieldStates,
  palettes,
  copy,
  parsePreferences,
  resolveDark,
  savePreference,
  caption,
  buttonTone,
  invalidEmail,
} from '../packages/design/src/index.ts';

test('preference input is validated and system follows OS changes', () => {
  assert.deepEqual(parsePreferences('midnight', 'fr'), { theme: 'system', locale: 'en' });
  assert.deepEqual(parsePreferences('dark', 'th'), { theme: 'dark', locale: 'th' });
  for (const system of [false, true]) {
    assert.equal(resolveDark('system', system), system);
    assert.equal(resolveDark('light', system), false);
    assert.equal(resolveDark('dark', system), true);
  }
});

test('storage errors do not break in-memory preferences', async () => {
  const entries = [];
  await savePreference((k, v) => entries.push([k, v]), 'theme', 'system');
  assert.deepEqual(entries, [['muse.theme', 'system']]);
  await savePreference(
    () => {
      throw new Error('blocked');
    },
    'locale',
    'th',
  );
  await savePreference(() => Promise.reject(new Error('quota')), 'theme', 'dark');
});

test('V2.1 has two equivalent semantic palettes and nine matching button states', () => {
  assert.equal(Object.keys(palettes.light).length, 17);
  assert.deepEqual(Object.keys(palettes.dark), Object.keys(palettes.light));
  assert.deepEqual(buttonStates, [
    'default',
    'hover',
    'pressed',
    'focus',
    'disabled',
    'loading',
    'saved',
    'error',
    'success',
  ]);
  assert.deepEqual(fieldStates, ['default', 'focus', 'error', 'disabled']);
  assert.equal(palettes.light[buttonTone('hover')], '#CC001F');
  assert.equal(palettes.dark[buttonTone('pressed')], '#FF8193');
  assert.equal(buttonTone('saved'), 'selected');
});

test('both languages cover captions and controls', () => {
  assert.deepEqual(Object.keys(copy.th).sort(), Object.keys(copy.en).sort());
  for (const language of [copy.en, copy.th]) {
    for (const state of buttonStates) {
      assert.ok(language[state]);
      assert.ok(caption(state, language));
    }
  }
  assert.equal(caption('error', copy.en), 'Try again');
  assert.equal(caption('success', copy.th), 'เสร็จสิ้น');
});

test('email gallery validation responds to corrections', () => {
  for (const value of ['', '@', 'abc@', 'a@b.', 'a b@c.co'])
    assert.equal(invalidEmail(value), true);
  assert.equal(invalidEmail('user+idea@example.test'), false);
});
