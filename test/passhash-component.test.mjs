import { test, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';

const window = new Window();
const define = (key, value) => Object.defineProperty(
  globalThis,
  key,
  {
    value,
    writable: true,
    configurable: true,
  },
);
define('window', window);
define('document', window.document);
define('HTMLElement', window.HTMLElement);
define('customElements', window.customElements);
define('Event', window.Event);
define('KeyboardEvent', window.KeyboardEvent);
define('Node', window.Node);
define('navigator', window.navigator);
define('localStorage', window.localStorage);
let copied = null;
Object.defineProperty(window.navigator, 'clipboard', {
  configurable: true,
  value: {
    writeText: async (text) => {
      copied = text;
    },
  },
});

const getCopied = () => copied;

const resetDom = () => {
  copied = null;
  document.body.innerHTML = '';
  localStorage.clear();
};

const tick = () => new Promise((resolve) => {
  setTimeout(resolve, 0);
});

await import('../src/passhash-component.js');

beforeEach(() => {
  resetDom();
});

describe('passhash web component', () => {
  test('submitting generates hash, copies to clipboard, and shows badge', async () => {
    localStorage.clear();
    const el = document.createElement('passhash-app');
    assert.ok(customElements.get('passhash-app'), 'custom element defined');
    customElements.upgrade(el);
    document.body.appendChild(el);
    el.connectedCallback?.();
    await tick();
    const form = el.querySelector('form');
    assert.ok(form, 'form should exist');
    form.siteTag.value = 'example.com';
    form.masterKey.value = 'correct horse battery staple';
    form.lengthSelect.value = '8';
    form.requireDigit.checked = true;
    form.requirePunctuation.checked = true;
    form.requireMixedCase.checked = true;
    form.restrictSpecial.checked = false;
    form.restrictDigits.checked = false;

    await el.generateAndCopy();

    assert.equal(el.state.result, 'CipQnU0%');
    assert.equal(getCopied(), 'CipQnU0%');
    const badge = el.querySelector('.copied-badge');
    assert.ok(badge.classList.contains('visible'), 'copied badge visible after copy');
  });

  test('saved options are persisted and restored when site is reselected', async () => {
    localStorage.clear();
    const first = document.createElement('passhash-app');
    customElements.upgrade(first);
    document.body.appendChild(first);
    first.connectedCallback?.();
    await tick();
    const form = first.querySelector('form');
    assert.ok(form, 'form should exist');
    form.siteTag.value = 'my-site';
    form.masterKey.value = 'master';
    form.lengthSelect.value = '12';
    form.requireDigit.checked = false;
    form.requirePunctuation.checked = false;
    form.requireMixedCase.checked = true;
    form.restrictSpecial.checked = true;
    form.restrictDigits.checked = false;
    await first.generateAndCopy();
    const stored = JSON.parse(localStorage.getItem('passhash.siteTags'));
    assert.equal(stored.length, 1);
    assert.equal(stored[0].options.length, 12);

    // Create a new component instance to read from stored settings.
    const second = document.createElement('passhash-app');
    customElements.upgrade(second);
    document.body.appendChild(second);
    second.connectedCallback?.();
    await tick();
    second.render?.();
    second.updateInputs?.();
    second.updateResult?.();
    assert.ok(second instanceof customElements.get('passhash-app'), 'second is upgraded');
    const secondForm = second.querySelector('form');
    assert.ok(secondForm, 'form should exist');
    secondForm.siteTag.value = 'my-site';
    second.applyStoredOptions('my-site');

    const controls = {
      lengthSelect: secondForm.elements.namedItem('lengthSelect'),
      requireDigit: secondForm.elements.namedItem('requireDigit'),
      requirePunctuation: secondForm.elements.namedItem('requirePunctuation'),
      requireMixedCase: secondForm.elements.namedItem('requireMixedCase'),
      restrictSpecial: secondForm.elements.namedItem('restrictSpecial'),
      restrictDigits: secondForm.elements.namedItem('restrictDigits'),
    };
    assert.ok(controls.lengthSelect, 'length select exists');

    assert.equal(controls.lengthSelect.value, '12');
    assert.equal(controls.requireDigit.checked, false);
    assert.equal(controls.requirePunctuation.checked, false);
    assert.equal(controls.requireMixedCase.checked, true);
    assert.equal(controls.restrictSpecial.checked, true);
    assert.equal(controls.restrictDigits.checked, false);
  });

  test('shared URL populates site tag using domain extraction', async () => {
    localStorage.clear();
    window.location.href = 'https://app.test/?url=https://sub.example.co.uk/path';
    const el = document.createElement('passhash-app');
    customElements.upgrade(el);
    document.body.appendChild(el);
    el.connectedCallback?.();
    await tick();
    const form = el.querySelector('form');
    assert.ok(form, 'form should exist');
    const controls = {
      siteTag: form.elements.namedItem('siteTag'),
      masterKey: form.elements.namedItem('masterKey'),
    };
    assert.equal(controls.siteTag.value, 'example');
    assert.equal(document.activeElement, controls.masterKey);
  });

  test('bump keeps current settings and replaces lower bumps in storage', async () => {
    localStorage.clear();
    const el = document.createElement('passhash-app');
    customElements.upgrade(el);
    document.body.appendChild(el);
    el.connectedCallback?.();
    await tick();

    const form = el.querySelector('form');
    form.siteTag.value = 'site';
    form.masterKey.value = 'key';
    form.lengthSelect.value = '8';
    form.requireDigit.checked = true;
    form.requirePunctuation.checked = true;
    form.requireMixedCase.checked = true;
    form.restrictSpecial.checked = false;
    form.restrictDigits.checked = false;
    await el.generateAndCopy();

    let stored = JSON.parse(localStorage.getItem('passhash.siteTags'));
    assert.equal(stored.length, 1);
    assert.equal(stored[0].tag, 'site');
    assert.equal(stored[0].options.length, 8);

    form.lengthSelect.value = '12';
    form.requireDigit.checked = false;
    await el.bumpAndGenerate();

    stored = JSON.parse(localStorage.getItem('passhash.siteTags'));
    assert.equal(stored.length, 1);
    assert.equal(stored[0].tag, 'site:1');
    assert.equal(stored[0].options.length, 12);
    assert.equal(stored[0].options.requireDigit, false);
    const datalist = el.shadowRoot
      ? el.shadowRoot.querySelector('datalist')
      : el.querySelector('datalist');
    assert.ok(datalist, 'datalist exists');
    assert.equal(datalist.children.length, 1);
    assert.equal(datalist.children[0].getAttribute('value'), 'site:1');
  });
});
