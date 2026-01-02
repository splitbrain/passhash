// Modern ES module containing the legacy PassHash algorithm.

/**
 * Resolve a SubtleCrypto implementation in browser or Node.
 * @returns {Promise<SubtleCrypto>}
 */
async function getSubtle() {
  if (globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  try {
    const { webcrypto } = await import('node:crypto');
    return webcrypto.subtle;
  } catch (err) {
    throw new Error(`SubtleCrypto not available: ${err}`);
  }
}

/**
 * Encode a Uint8Array into base64 without introducing padding differences.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  throw new Error('No base64 encoder available');
}

/**
 * Ensure a character class is present by injecting into the string head.
 * @param {string} sInput
 * @param {number} offset
 * @param {number} reserved
 * @param {number} seed
 * @param {number} lenOut
 * @param {number} cStart
 * @param {number} cNum
 * @returns {string}
 */
function injectSpecialCharacter(sInput, offset, reserved, seed, lenOut, cStart, cNum) {
  const pos0 = seed % lenOut;
  const pos = (pos0 + offset) % lenOut;

  for (let i = 0; i < lenOut - reserved; i += 1) {
    const i2 = (pos0 + reserved + i) % lenOut;
    const c = sInput.charCodeAt(i2);
    if (c >= cStart && c < cStart + cNum) {
      return sInput;
    }
  }

  const sHead = pos > 0 ? sInput.substring(0, pos) : '';
  const injectedChar = String.fromCharCode(((seed + sInput.charCodeAt(pos)) % cNum) + cStart);
  const sTail = pos + 1 < sInput.length ? sInput.substring(pos + 1, sInput.length) : '';
  return sHead + injectedChar + sTail;
}

/**
 * Replace punctuation/special characters with alphabetic characters.
 * @param {string} sInput
 * @param {number} seed
 * @param {number} lenOut
 * @returns {string}
 */
function removeSpecialCharacters(sInput, seed, lenOut) {
  let s = '';
  let i = 0;
  while (i < lenOut) {
    const j = sInput.substring(i).search(/[^a-z0-9]/i);
    if (j < 0) {
      break;
    }
    if (j > 0) {
      s += sInput.substring(i, i + j);
    }
    const charCode = ((seed + i) % 26) + 65;
    s += String.fromCharCode(charCode);
    i += j + 1;
  }
  if (i < sInput.length) {
    s += sInput.substring(i);
  }
  return s;
}

/**
 * Convert a string to digits only.
 * @param {string} sInput
 * @param {number} seed
 * @param {number} lenOut
 * @returns {string}
 */
function convertToDigits(sInput, seed, lenOut) {
  let s = '';
  let i = 0;
  while (i < lenOut) {
    const j = sInput.substring(i).search(/[^0-9]/i);
    if (j < 0) {
      break;
    }
    if (j > 0) {
      s += sInput.substring(i, i + j);
    }
    const digitCode = ((seed + sInput.charCodeAt(i)) % 10) + 48;
    s += String.fromCharCode(digitCode);
    i += j + 1;
  }
  if (i < sInput.length) {
    s += sInput.substring(i);
  }
  return s;
}

/**
 * Compute base64-encoded HMAC-SHA1 using WebCrypto.
 * @param {string} key
 * @param {string} data
 * @returns {Promise<string>} base64 string without padding
 */
export async function b64HmacSha1(key, data) {
  const subtle = await getSubtle();
  const encoder = new TextEncoder();
  const cryptoKey = await subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: { name: 'SHA-1' } },
    false,
    ['sign'],
  );
  const signature = await subtle.sign('HMAC', cryptoKey, encoder.encode(data));
  const base64 = bytesToBase64(new Uint8Array(signature));
  return base64.replace(/=+$/, ''); // match legacy behavior with empty padding
}

/**
 * Generate a hash word with the legacy PassHash rules.
 * @param {string} siteTag
 * @param {string} masterKey
 * @param {number} hashWordSize
 * @param {boolean} requireDigit
 * @param {boolean} requirePunctuation
 * @param {boolean} requireMixedCase
 * @param {boolean} restrictSpecial
 * @param {boolean} restrictDigits
 * @returns {Promise<string>}
 */
export async function generateHashWord(
  siteTag,
  masterKey,
  hashWordSize,
  requireDigit,
  requirePunctuation,
  requireMixedCase,
  restrictSpecial,
  restrictDigits,
) {
  let s = await b64HmacSha1(masterKey, siteTag);

  let sum = 0;
  for (let i = 0; i < s.length; i += 1) {
    sum += s.charCodeAt(i);
  }

  if (restrictDigits) {
    s = convertToDigits(s, sum, hashWordSize);
  } else {
    if (requireDigit) {
      s = injectSpecialCharacter(s, 0, 4, sum, hashWordSize, 48, 10);
    }
    if (requirePunctuation && !restrictSpecial) {
      s = injectSpecialCharacter(s, 1, 4, sum, hashWordSize, 33, 15);
    }
    if (requireMixedCase) {
      s = injectSpecialCharacter(s, 2, 4, sum, hashWordSize, 65, 26);
      s = injectSpecialCharacter(s, 3, 4, sum, hashWordSize, 97, 26);
    }
    if (restrictSpecial) {
      s = removeSpecialCharacters(s, sum, hashWordSize);
    }
  }

  return s.slice(0, hashWordSize);
}

/**
 * Increment or append a numeric suffix to a site tag.
 * @param {string} siteTag
 * @returns {string}
 */
export function bumpSiteTag(siteTag) {
  let tag = siteTag.replace(/^[ \t]*(.*)[ \t]*$/, '$1');
  if (tag) {
    const splitTag = tag.match(/^(.*):([0-9]+)?$/);
    if (splitTag == null || splitTag.length < 3) {
      tag += ':1';
    } else {
      tag = `${splitTag[1]}:${parseInt(splitTag[2], 10) + 1}`;
    }
  }
  return tag;
}

/**
 * Extract a site tag (domain) from a URL-like string.
 * @param {string} input
 * @returns {string|null}
 */
export function extractSiteTag(input) {
  try {
    const normalized = input.match(/^https?:\/\//i) ? input : `https://${input}`;
    const url = new URL(normalized);
    const h = url.host.split('.');
    if (h.length <= 1) return (input || '').trim() || null;
    if (h.length > 2 && h[h.length - 1].length === 2 && h[h.length - 2] === 'co') {
      return h[h.length - 3];
    }
    return h[h.length - 2];
  } catch (e) {
    const trimmed = (input || '').trim();
    return trimmed || null;
  }
}
