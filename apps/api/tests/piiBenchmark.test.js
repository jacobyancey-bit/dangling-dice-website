import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detect, findSpans, fnv1aHex } from '../../../evals/pii-benchmark/run_redactor.mjs';
import { redactText } from '../engines/privacy.js';

const at = (text, s) => [...text].slice(s.start, s.end).join('');

describe('PII benchmark: finding the redactor\'s spans (evals/pii-benchmark/run_redactor.mjs)', () => {
  it('PIIB-01: the hash matches the one privacy.js writes in hash mode', () => {
    const { sanitizedText } = redactText({ text: 'mail user@example.com', mode: 'hash', categories: ['email'] });
    assert.equal(sanitizedText, `mail [EMAIL:${fnv1aHex('user@example.com')}]`);
  });

  it('PIIB-02: every type is found with the right label and boundaries', () => {
    const text = 'Email user@example.com, call (555) 010-0199, SSN 123-45-6789, card 4242 4242 4242 4242, '
      + 'host 10.0.0.12, key sk_live_abcdefghijklmnop.';
    const spans = detect(text);
    assert.deepEqual(spans.map((s) => [s.label, at(text, s)]), [
      ['email', 'user@example.com'],
      ['phone', '(555) 010-0199'],
      ['ssn', '123-45-6789'],
      ['credit_card', '4242 4242 4242 4242'],
      ['ipv4', '10.0.0.12'],
      ['api_key', 'sk_live_abcdefghijklmnop'],
    ]);
  });

  it('PIIB-03: repeated values, adjacent values and a value at either end of the text', () => {
    const text = 'a@b.co a@b.co,10.1.1.1 x a@b.co';
    assert.deepEqual(detect(text).map((s) => [s.start, s.end]), [[0, 6], [7, 13], [14, 22], [25, 31]]);
  });

  it('PIIB-04: offsets are code points, like Python\'s and the dataset\'s', () => {
    const text = '😀 émoji 🎲 then user@example.com';
    const [s] = detect(text);
    assert.equal(at(text, s), 'user@example.com');
    assert.equal(s.start, 15);
  });

  it('PIIB-05: text with nothing to redact gives no spans, and a misaligned text throws', () => {
    assert.deepEqual(detect('no personal data here, order 12345'), []);
    assert.throws(() => findSpans('abc', 'abd'));
    assert.throws(() => findSpans('x a@b.co', `x [EMAIL:${fnv1aHex('something else')}]`));
  });
});
