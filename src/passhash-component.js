import { generateHashWord, bumpSiteTag, extractSiteTag } from './passhash.js';

const STORAGE_KEY = 'passhash.siteTags';

/**
 * Simple web component shell for the Passhash UI.
 * Basic functionality only; styles to be improved later.
 */
class PasshashApp extends HTMLElement {
  // region Fields and defaults
  /**
   * Timer id for hiding the copied badge.
   * @type {number|null}
   */
  #copiedTimer = null;

  /**
   * Timer id for closing popup windows after copy.
   * @type {number|null}
   */
  #closeTimer = null;

  /**
   * Cached reference to the component form.
   * @type {HTMLFormElement|null}
   */
  #form = null;

  /**
   * Stores the component state.
   * @type {{}}
   */
  #state = {};

  /**
   * Public accessor for the component state bag.
   * @returns {{}}
   */
  get state() {
    return this.#state;
  }

  /**
   * Default option values for saved sites.
   * @type {{
   * length: number,
   * requireDigit: boolean,
   * requirePunctuation: boolean,
   * requireMixedCase: boolean,
   * restrictSpecial: boolean,
   * restrictDigits: boolean
   * }}
   */
  #defaultOptions = {
    length: 8,
    requireDigit: true,
    requirePunctuation: true,
    requireMixedCase: true,
    restrictSpecial: false,
    restrictDigits: false,
  };

  /**
   * Unique id for the datalist to avoid collisions in light DOM.
   * @type {string}
   */
  #listId = `passhash-sites-${Math.random().toString(36).slice(2)}`;
  // endregion

  // region Component lifecycle
  constructor() {
    super();
    this.#state = {
      siteTag: '',
      masterKey: '',
      ...this.#defaultOptions,
      result: '',
      suggestions: this.loadSiteTags(),
    };
  }

  /**
    * Lifecycle: attach events and render content.
    * @returns {void}
    */
  connectedCallback() {
    this.render();
    this.registerEvents();
    this.consumeSharedParams();
    this.focusInitialField();
  }

  /**
    * Lifecycle: remove events on detach.
    * @returns {void}
    */
  disconnectedCallback() {
    this.cleanupEvents();
    this.#form = null;
  }
  // endregion

  // region Event handling
  /**
   * Central event dispatcher for delegated events.
   * @param {Event} event
    * @returns {Promise<void>}
    */
  async handleEvent(event) {
    const { target } = event;
    switch (event.type) {
      case 'input':
      case 'change':
        if (target.name === 'siteTag') {
          this.applyStoredOptions(target.value);
        }
        break;
      case 'keydown':
        if (target.name === 'siteTag' && event.key === 'Enter') {
          const controls = this.getFormControls();
          if (controls?.masterKey) {
            event.preventDefault();
            controls.masterKey.focus();
          }
        }
        break;
      case 'click':
        if (target.dataset.action === 'bump') {
          await this.bumpAndGenerate();
        }
        break;
      case 'submit':
        event.preventDefault();
        await this.generateAndCopy();
        break;
      default:
        break;
    }
  }

  /**
   * Register DOM event listeners using handleEvent.
   * @returns {void}
   */
  registerEvents() {
    this.addEventListener('input', this);
    this.addEventListener('change', this);
    this.addEventListener('click', this);
    this.addEventListener('keydown', this);
    this.addEventListener('submit', this);
  }

  /**
   * Remove registered event listeners.
   * @returns {void}
   */
  cleanupEvents() {
    this.removeEventListener('input', this);
    this.removeEventListener('change', this);
    this.removeEventListener('click', this);
    this.removeEventListener('keydown', this);
    this.removeEventListener('submit', this);
  }
  // endregion

  // region Prefill and focus
  /**
   * Prefill a site tag and apply stored options if available.
   * @param {string} tag
   * @returns {void}
   */
  prefillSiteTag(tag) {
    const controls = this.getFormControls();
    if (!controls) return;
    controls.siteTag.value = tag;
    this.state.siteTag = tag;
    this.applyStoredOptions(tag);
    if (controls.masterKey) {
      controls.masterKey.focus();
    }
  }

  /**
   * Populate site tag from shared URL/text/title query params.
   * @returns {void}
   */
  consumeSharedParams() {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('shared')
      || params.get('url')
      || params.get('text')
      || params.get('title');
    if (!shared) return;
    const tag = extractSiteTag(shared);
    if (!tag) return;
    const bumped = this.findHighestBump(tag) || tag;
    this.prefillSiteTag(bumped);
  }

  /**
   * Focus initial field based on whether a shared tag is present.
   * @returns {void}
   */
  focusInitialField() {
    const controls = this.getFormControls();
    if (!controls) return;
    if (this.state.siteTag) {
      controls.masterKey?.focus();
    } else {
      controls.siteTag?.focus();
    }
  }
  // endregion

  // region Storage and suggestions
  /**
   * Load stored site tags and options from localStorage.
   * @returns {{
   * tag: string,
   * options: {
   *   length: number,
   *   requireDigit: boolean,
   *   requirePunctuation: boolean,
   *   requireMixedCase: boolean,
   *   restrictSpecial: boolean,
   *   restrictDigits: boolean
   * }
   * }[]}
   */
  loadSiteTags() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        if (parsed.length && typeof parsed[0] === 'string') {
          return parsed.map((tag) => ({ tag, options: { ...this.#defaultOptions } }));
        }
        return parsed
          .map((item) => {
            if (item && typeof item.tag === 'string') {
              return { tag: item.tag, options: { ...this.#defaultOptions, ...item.options } };
            }
            return null;
          })
          .filter(Boolean);
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  /**
   * Apply stored options when a known site is entered.
   * @param {string} tag
   * @returns {void}
   */
  applyStoredOptions(tag) {
    if (!tag) return;
    const entry = this.state.suggestions.find((item) => item.tag === tag);
    if (!entry) return;
    const controls = this.getFormControls();
    if (!controls) return;
    controls.lengthSelect.value = String(entry.options.length);
    controls.requireDigit.checked = entry.options.requireDigit;
    controls.requirePunctuation.checked = entry.options.requirePunctuation;
    controls.requireMixedCase.checked = entry.options.requireMixedCase;
    controls.restrictSpecial.checked = entry.options.restrictSpecial;
    controls.restrictDigits.checked = entry.options.restrictDigits;
  }

  /**
   * Persist the current site tag and options to state and storage.
   * @returns {void}
   */
  saveSiteOptions() {
    if (!this.state.siteTag) return;
    const options = {
      length: this.state.length,
      requireDigit: this.state.requireDigit,
      requirePunctuation: this.state.requirePunctuation,
      requireMixedCase: this.state.requireMixedCase,
      restrictSpecial: this.state.restrictSpecial,
      restrictDigits: this.state.restrictDigits,
    };
    const bumpMatch = this.state.siteTag.match(/^(.*):([0-9]+)$/);
    let base = null;
    let bumpNum = null;
    if (bumpMatch) {
      const [, baseTag, bumpString] = bumpMatch;
      base = baseTag;
      bumpNum = parseInt(bumpString, 10);
    }

    const existing = this.state.suggestions.filter((item) => {
      if (item.tag === this.state.siteTag) return false; // replace current
      if (!base) return item.tag !== this.state.siteTag;
      // remove base entry and lower bumps
      if (item.tag === base) return false;
      const m = item.tag.match(/^(.*):([0-9]+)$/);
      if (m && m[1] === base) {
        const num = parseInt(m[2], 10);
        if (num < bumpNum) return false;
      }
      return true;
    });

    this.state.suggestions = [{ tag: this.state.siteTag, options }, ...existing].slice(0, 50);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.suggestions));
    } catch (e) {
      // Ignore storage failures (private mode or quota)
    }
    this.refreshDatalist();
  }

  /**
   * Find the highest bumped version for a base tag, if stored.
   * @param {string} base
   * @returns {string|null}
   */
  findHighestBump(base) {
    const bumps = this.state.suggestions
      .map((item) => {
        if (item.tag === base) return { tag: item.tag, num: 0 };
        const m = item.tag.match(/^(.+):([0-9]+)$/);
        if (m && m[1] === base) {
          return { tag: item.tag, num: parseInt(m[2], 10) };
        }
        return null;
      })
      .filter(Boolean);
    if (!bumps.length) return null;
    bumps.sort((a, b) => b.num - a.num);
    return bumps[0].tag;
  }

  /**
   * Refresh the datalist options to reflect current suggestions.
   * @returns {void}
   */
  refreshDatalist() {
    const datalist = this.querySelector(`datalist#${this.#listId}`);
    if (!datalist) return;
    datalist.innerHTML = this.state.suggestions
      .map((item) => `<option value="${item.tag}"></option>`)
      .join('');
  }
  // endregion

  // region Form utilities
  /**
   * Get commonly used form controls.
   * @returns {{
   * siteTag: HTMLInputElement,
   * masterKey: HTMLInputElement,
   * lengthSelect: HTMLSelectElement,
   * requireDigit: HTMLInputElement,
   * requirePunctuation: HTMLInputElement,
   * requireMixedCase: HTMLInputElement,
   * restrictSpecial: HTMLInputElement,
   * restrictDigits: HTMLInputElement
   * }}
   */
  getFormControls() {
    const form = (this.#form && this.#form.isConnected) ? this.#form : this.querySelector('form');
    if (!form) return null;
    this.#form = form;
    return {
      siteTag: form.elements.namedItem('siteTag'),
      masterKey: form.elements.namedItem('masterKey'),
      lengthSelect: form.elements.namedItem('lengthSelect'),
      requireDigit: form.elements.namedItem('requireDigit'),
      requirePunctuation: form.elements.namedItem('requirePunctuation'),
      requireMixedCase: form.elements.namedItem('requireMixedCase'),
      restrictSpecial: form.elements.namedItem('restrictSpecial'),
      restrictDigits: form.elements.namedItem('restrictDigits'),
    };
  }

  /**
   * Read form fields into component state.
   * @returns {void}
   */
  readFormState() {
    const controls = this.getFormControls();
    if (!controls) return;
    this.state.siteTag = controls.siteTag.value;
    this.state.masterKey = controls.masterKey.value;
    this.state.length = parseInt(controls.lengthSelect.value, 10);
    this.state.requireDigit = controls.requireDigit.checked;
    this.state.requirePunctuation = controls.requirePunctuation.checked;
    this.state.requireMixedCase = controls.requireMixedCase.checked;
    this.state.restrictSpecial = controls.restrictSpecial.checked;
    this.state.restrictDigits = controls.restrictDigits.checked;
  }

  /**
   * Sync input fields to current state.
   * @returns {void}
   */
  updateInputs() {
    const controls = this.getFormControls();
    if (!controls) return;
    controls.siteTag.value = this.state.siteTag;
    controls.lengthSelect.value = String(this.state.length);
    controls.requireDigit.checked = this.state.requireDigit;
    controls.requirePunctuation.checked = this.state.requirePunctuation;
    controls.requireMixedCase.checked = this.state.requireMixedCase;
    controls.restrictSpecial.checked = this.state.restrictSpecial;
    controls.restrictDigits.checked = this.state.restrictDigits;
  }
  // endregion

  // region Hash workflow
  /**
   * Compute the hash word using current state.
   * @returns {Promise<void>}
   */
  async compute() {
    if (!this.state.siteTag || !this.state.masterKey) {
      this.state.result = '';
      this.updateResult();
      return;
    }
    this.state.result = await generateHashWord(
      this.state.siteTag,
      this.state.masterKey,
      this.state.length,
      this.state.requireDigit,
      this.state.requirePunctuation,
      this.state.requireMixedCase,
      this.state.restrictSpecial,
      this.state.restrictDigits,
    );
    this.updateResult();
  }

  /**
   * Run the full generation flow: read, compute, persist, copy, focus, and close popups.
   * @returns {Promise<void>}
   */
  async generateAndCopy() {
    this.readFormState();
    await this.compute();
    this.saveSiteOptions();
    if (this.state.result) {
      const copied = await this.copyResult();
      this.focusResult();
      if (copied) this.closeIfPopup();
    } else {
      const controls = this.getFormControls();
      controls?.masterKey?.focus();
    }
  }

  /**
   * Bump the site tag counter and regenerate.
   * @returns {Promise<void>}
   */
  async bumpAndGenerate() {
    const controls = this.getFormControls();
    if (!controls) return;
    const current = controls.siteTag?.value || this.state.siteTag;
    if (!current) return;
    const bumped = bumpSiteTag(current);
    if (controls.siteTag) {
      controls.siteTag.value = bumped;
    }
    this.state.siteTag = bumped;
    await this.generateAndCopy();
  }
  // endregion

  // region Result handling
  /**
   * Update the result field in the DOM.
   * @returns {void}
   */
  updateResult() {
    const out = this.querySelector('input[name="result"]');
    if (out) out.value = this.state.result;
  }

  /**
   * Copy the current hash word to the clipboard if available.
   * @returns {Promise<boolean>} true if copied
   */
  async copyResult() {
    if (!this.state.result) return false;
    const text = this.state.result;
    if (!navigator?.clipboard?.writeText) return false;
    try {
      await navigator.clipboard.writeText(text);
      this.showCopied();
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Temporarily show the "Copied" badge.
   * @returns {void}
   */
  showCopied() {
    const badge = this.querySelector('.copied-badge');
    if (badge) {
      badge.classList.add('visible');
    }
    clearTimeout(this.#copiedTimer);
    this.#copiedTimer = setTimeout(() => {
      const b = this.querySelector('.copied-badge');
      if (b) b.classList.remove('visible');
    }, 1200);
  }

  /**
   * Focus and select the result field.
   * @returns {void}
   */
  focusResult() {
    const out = this.querySelector('input[name="result"]');
    if (out) {
      out.focus();
      out.select();
    }
  }

  /**
   * Close the window if the app is running in a popup (detected on demand).
   * @returns {void}
   */
  closeIfPopup() {
    const isPopup = !!window.opener && window.opener !== window;
    if (!isPopup) return;
    clearTimeout(this.#closeTimer);
    this.#closeTimer = setTimeout(() => window.close(), 200);
  }
  // endregion

  // region Rendering and links
  /**
   * Render the component markup into the light DOM.
   * @returns {void}
   */
  render() {
    const lengthOptions = [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26]
      .map((len) => {
        const selected = len === this.state.length ? ' selected' : '';
        return `<option value="${len}"${selected}>${len}</option>`;
      })
      .join('');

    const checkboxOptions = [
      ['requireDigit', 'Digit', this.state.requireDigit],
      ['requirePunctuation', 'Punctuation', this.state.requirePunctuation],
      ['requireMixedCase', 'Mixed Case', this.state.requireMixedCase],
      ['restrictSpecial', 'No Special', this.state.restrictSpecial],
      ['restrictDigits', 'Digits Only', this.state.restrictDigits],
    ]
      .map(([id, label, checked]) => PasshashApp.renderCheckbox(id, label, checked))
      .join('');

    const suggestionOptions = this.state.suggestions
      .map((item) => `<option value="${item.tag}"></option>`)
      .join('');

    this.innerHTML = `
      <form novalidate>
        <h1>Password Hasher</h1>
        <div class="field">
          <label>
            <span>Site Tag</span>
            <input
              name="siteTag"
              type="text"
              list="${this.#listId}"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />
          </label>
          <datalist id="${this.#listId}">
            ${suggestionOptions}
          </datalist>
        </div>
        <div class="field">
          <label>
            <span>Master Key</span>
            <input
              name="masterKey"
              type="password"
              autocomplete="new-password"
              autocapitalize="off"
              spellcheck="false"
              data-1p-ignore
              data-bwignore
              data-lpignore="true"
              data-form-type="other"
            />
          </label>
        </div>
        <div class="field">
          <span class="label-row">
            <span>Hash Word</span>
            <span class="copied-badge">Copied</span>
          </span>
          <input name="result" type="text" readonly />
        </div>
        <div class="actions">
          <button id="generate" type="submit">Generate</button>
          <button data-action="bump" type="button" class="secondary">Bump</button>
        </div>
        <div class="field">
          <label>
            <span>Length</span>
            <select name="lengthSelect">
              ${lengthOptions}
            </select>
          </label>
        </div>
        <div class="options">
          ${checkboxOptions}
        </div>
      </form>
      <details class="tool-notes">
        <summary>About this tool</summary>
        <p>
          Passhash generates a site-specific password using your master key and the site tag you
          provide. It is compatible with the original
          <a
            href="https://github.com/wijjo/passhash/tree/master"
            target="_blank"
          >
            Password Hasher
          </a>
          Firefox extension by Wijjo.
        </p>
        <ul>
          <li>All hashing happens locally in your browser; nothing is sent to a server.</li>
          <li>
            Use the options above to match site rules, and bump to increment a stored tag suffix.
          </li>
          <li>Saved site tags live only in this browser via localStorage.</li>
          <li>
            You can install this page as a PWA (“Add to Home Screen”) to keep it handy and
            available offline.
          </li>
          <li>
            You can also drag this button to your bookmarks to open Passhash in a popup with the
            current page prefilled.
            <br><br>
            <a href="${this.bookmarkletHref()}" class="button">Passhash</a>
            &larr; drag to bookmarks
            <br><br>
          </li>
          <li>Made by <a href="https://www.splitbrain.org" target="_blank">splitbrain</a></li>
        </ul>
      </details>
    `;

    this.#form = this.querySelector('form');
    this.updateInputs();
    this.updateResult();
  }

  /**
   * Absolute URL for this tool without query/hash for use in bookmarklets.
   * @returns {string}
   */
  static absoluteToolUrl() {
    const current = new URL(window.location.href);
    current.search = '';
    current.hash = '';
    return current.href;
  }

  /**
   * Generate the bookmarklet href that opens Passhash with the current URL.
   * @returns {string}
   */
  bookmarkletHref() {
    const toolUrl = this.constructor.absoluteToolUrl();
    const codeParts = [
      "(()=>{const tool='",
      toolUrl,
      "';const u=new URL(tool);",
      "u.searchParams.set('url',window.location.href);",
      "window.open(u.toString(),'passhash-popup','width=460,height=640,resizable=yes');",
      '})();',
    ];
    return `javascript:${codeParts.join('')}`;
  }

  /**
   * Render a checkbox input/label pair.
   * @param {string} id
   * @param {string} label
   * @param {boolean} checked
   * @returns {string}
   */
  static renderCheckbox(id, label, checked) {
    return `
      <label class="option">
        <input type="checkbox" name="${id}" ${checked ? 'checked' : ''} />
        <span>${label}</span>
      </label>
    `;
  }
  // endregion
}

customElements.define('passhash-app', PasshashApp);
