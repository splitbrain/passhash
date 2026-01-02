import {generateHashWord, bumpSiteTag} from "./passhash.js";

const STORAGE_KEY = "passhash.siteTags";

/**
 * Simple web component shell for the Passhash UI.
 * Basic functionality only; styles to be improved later.
 */
class PasshashApp extends HTMLElement {
  constructor() {
    super();
    this.state = {
      siteTag: "",
      masterKey: "",
      length: 8,
      requireDigit: true,
      requirePunctuation: true,
      requireMixedCase: true,
      restrictSpecial: false,
      restrictDigits: false,
      result: "",
      suggestions: this.loadSiteTags(),
    };
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Load stored site tags from localStorage.
   * @returns {string[]}
   */
  loadSiteTags() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn("Failed to load site tags", e);
      return [];
    }
  }

  /**
   * Persist a site tag for autocomplete suggestions.
   * @param {string} tag
   * @returns {void}
   */
  saveSiteTag(tag) {
    if (!tag) return;
    const set = new Set([tag, ...this.state.suggestions]);
    const list = Array.from(set).slice(0, 50);
    this.state.suggestions = list;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn("Failed to save site tag", e);
    }
  }

  /**
   * Compute the hash word using current state.
   * @returns {Promise<void>}
   */
  async compute() {
    if (!this.state.siteTag || !this.state.masterKey) {
      this.state.result = "";
      this.updateResult();
      return;
    }
    const {
      siteTag,
      masterKey,
      length,
      requireDigit,
      requirePunctuation,
      requireMixedCase,
      restrictSpecial,
      restrictDigits,
    } = this.state;
    const result = await generateHashWord(
      siteTag,
      masterKey,
      length,
      requireDigit,
      requirePunctuation,
      requireMixedCase,
      restrictSpecial,
      restrictDigits
    );
    this.state.result = result;
    this.saveSiteTag(siteTag);
    this.updateResult();
  }

  /**
   * Handle input changes for text/select/checkbox fields.
   * @param {Event} e
   * @returns {void}
   */
  handleInput(e) {
    const {name, value, type, checked} = e.target;
    if (name === "siteTag") this.state.siteTag = value;
    if (name === "masterKey") this.state.masterKey = value;
    if (name === "length") this.state.length = parseInt(value, 10);
    if (type === "checkbox") {
      this.state[name] = checked;
    }
    this.compute();
  }

  /**
   * Bump the site tag counter.
   * @returns {void}
   */
  handleBump() {
    this.state.siteTag = bumpSiteTag(this.state.siteTag);
    this.updateInputs();
    this.compute();
  }

  /**
   * Sync input fields to current state.
   * @returns {void}
   */
  updateInputs() {
    this.querySelector("#siteTag").value = this.state.siteTag;
  }

  /**
   * Update the result field in the DOM.
   * @returns {void}
   */
  updateResult() {
    const out = this.querySelector("#result");
    out.value = this.state.result;
  }

  /**
   * Render the component markup into the light DOM.
   * @returns {void}
   */
  render() {
    this.innerHTML = `
      <h1>Password Hasher</h1>
      <div class="field">
        <label for="siteTag">Site Tag</label>
        <input id="siteTag" name="siteTag" type="text" list="siteSuggestions" autocomplete="off" />
        <datalist id="siteSuggestions">
          ${this.state.suggestions.map(tag => `<option value="${tag}"></option>`).join("")}
        </datalist>
      </div>
      <div class="field">
        <label for="masterKey">Master Key</label>
        <input id="masterKey" name="masterKey" type="password" autocomplete="current-password" />
      </div>
      <div class="field">
        <label for="result">Hash Word</label>
        <input id="result" name="result" type="text" readonly />
      </div>
      <div class="actions">
        <button id="generate" type="button">Generate</button>
        <button id="bump" type="button" class="secondary">Bump</button>
      </div>
      <div class="field">
        <label for="length">Length</label>
        <select id="length" name="length">
          ${[6,8,10,12,14,16,18,20,22,24,26].map(len => `<option value="${len}" ${len === this.state.length ? "selected" : ""}>${len}</option>`).join("")}
        </select>
      </div>
      <div class="options">
        ${this.checkbox("requireDigit", "Digit", this.state.requireDigit)}
        ${this.checkbox("requirePunctuation", "Punctuation", this.state.requirePunctuation)}
        ${this.checkbox("requireMixedCase", "Mixed Case", this.state.requireMixedCase)}
        ${this.checkbox("restrictSpecial", "No Special", this.state.restrictSpecial)}
        ${this.checkbox("restrictDigits", "Digits Only", this.state.restrictDigits)}
      </div>
    `;

    this.querySelector("#siteTag").addEventListener("input", (e) => this.handleInput(e));
    this.querySelector("#masterKey").addEventListener("input", (e) => this.handleInput(e));
    this.querySelector("#length").addEventListener("change", (e) => this.handleInput(e));
    this.querySelector("#generate").addEventListener("click", () => this.compute());
    this.querySelector("#bump").addEventListener("click", () => this.handleBump());
    ["requireDigit","requirePunctuation","requireMixedCase","restrictSpecial","restrictDigits"].forEach(name => {
      this.querySelector(`#${name}`).addEventListener("change", (e) => this.handleInput(e));
    });
  }

  /**
   * Render a checkbox input/label pair.
   * @param {string} id
   * @param {string} label
   * @param {boolean} checked
   * @returns {string}
   */
  checkbox(id, label, checked) {
    return `
      <label class="option">
        <input type="checkbox" id="${id}" name="${id}" ${checked ? "checked" : ""} />
        <span>${label}</span>
      </label>
    `;
  }
}

customElements.define("passhash-app", PasshashApp);
