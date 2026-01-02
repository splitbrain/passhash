import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { bumpSiteTag, generateHashWord, extractSiteTag } from '../src/passhash.js';

describe('Legacy PassHash compatibility', () => {
  it('generates the classic 8-character hash with all requirements enabled', async () => {
    const result = await generateHashWord(
      'example.com',
      'correct horse battery staple',
      8,
      true,
      true,
      true,
      false,
      false,
    );
    assert.equal(result, 'CipQnU0%');
    assert.match(result, /[0-9]/, 'includes a digit');
    assert.match(result, /[A-Z]/, 'includes uppercase');
    assert.match(result, /[a-z]/, 'includes lowercase');
    assert.match(result, /[^A-Za-z0-9]/, 'includes punctuation');
  });

  it('strips punctuation when restricted but still enforces other requirements', async () => {
    const result = await generateHashWord(
      'example.com',
      'correct horse battery staple',
      12,
      true,
      true,
      true,
      true,
      false,
    );
    assert.equal(result, 'Ci8QnUrqzvvB');
    assert.match(result, /^[A-Za-z0-9]+$/, 'no punctuation present');
    assert.match(result, /[0-9]/, 'includes a digit');
    assert.match(result, /[A-Z]/, 'includes uppercase');
    assert.match(result, /[a-z]/, 'includes lowercase');
  });

  it('restricts to digits only when requested', async () => {
    const result = await generateHashWord(
      'example.com',
      'correct horse battery staple',
      10,
      true,
      true,
      true,
      false,
      true,
    );
    assert.equal(result, '3187610984');
    assert.match(result, /^[0-9]+$/);
  });

  it('honors custom sizes and optional requirements', async () => {
    const result = await generateHashWord('bank', 'hunter2', 6, false, false, false, false, false);
    assert.equal(result, 'TV25cc');
    assert.equal(result.length, 6);
    assert.match(result, /^[A-Za-z0-9/+=]+$/); // raw base64 characters
  });

  it('handles longer outputs with punctuation and mixed case', async () => {
    const result = await generateHashWord(
      'sub.domain.org',
      'm@ster',
      16,
      true,
      true,
      true,
      false,
      false,
    );
    assert.equal(result, 'AD+zN6OjbbCoF9vl');
    assert.equal(result.length, 16);
    assert.match(result, /[0-9]/);
    assert.match(result, /[A-Z]/);
    assert.match(result, /[a-z]/);
    assert.match(result, /[^A-Za-z0-9]/);
  });
});

describe('Site tag bumping', () => {
  it('increments numeric suffixes or appends when missing', () => {
    assert.equal(bumpSiteTag('example'), 'example:1');
    assert.equal(bumpSiteTag('example:1'), 'example:2');
    assert.equal(bumpSiteTag('example:9'), 'example:10');
    assert.equal(bumpSiteTag('site:99'), 'site:100');
    assert.equal(bumpSiteTag(' spaced '), 'spaced :1');
  });
});

describe('Site tag extraction', () => {
  it('extracts domain with co.uk handling', () => {
    assert.equal(extractSiteTag('https://sub.example.co.uk/path'), 'example');
  });

  it('extracts standard domain', () => {
    assert.equal(extractSiteTag('https://www.example.com/abc'), 'example');
  });

  it('falls back to input when not a URL', () => {
    assert.equal(extractSiteTag('manual-tag'), 'manual-tag');
    assert.equal(extractSiteTag(''), null);
  });

  it('handles URLs without protocol', () => {
    assert.equal(extractSiteTag('sub.domain.com/path'), 'domain');
  });
});
