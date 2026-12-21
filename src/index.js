// UNiNUS Greenhouse Rule Engine Card — entry point (M3-A scaffold).
//
// Registers the card element + the picker registry entry (custom: prefix —
// the picker inserts the registry type verbatim into the config; an
// un-prefixed type fails Lovelace validation). The full management UI
// lands with M3-B (engine-card.js); this placeholder keeps the
// build/check/CI pipeline green and the element type resolvable.
//
// NO getConfigElement(): management-style cards configure on-card (entry
// picker on the card itself) — returning an unregistered editor element
// stalls the add flow (family pitfall, rules-card v0.19.1).

import { normalizeCardConfig } from "./engine-model.js";

const TAG = "uninus-greenhouse-rule-engine-card";

class UninusGreenhouseRuleEngineCard extends HTMLElement {
  setConfig(config) {
    this._config = normalizeCardConfig(config);
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  connectedCallback() {
    this._render();
  }

  _render() {
    if (!this.shadowRoot) {
      this.attachShadow({mode: "open"});
    }
    // Static markup only (no user data) — the family card pattern renders
    // via shadow innerHTML; dynamic content goes through esc() in M3-B.
    this.shadowRoot.innerHTML = `
      <div style="padding:14px">
        <strong>UNiNUS 溫室規則引擎卡片</strong>
        <div style="opacity:.7;font-size:13px;margin-top:6px">
          卡片 UI 建設中（M3-B）——整合端已就緒，這裡即將完整呈現群組、規則鏈、門檻值與紀錄。
        </div>
      </div>`;
  }

  static getStubConfig() {
    return {type: `custom:${TAG}`};
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, UninusGreenhouseRuleEngineCard);
}

window.customCards = window.customCards || [];
const typeStr = `custom:${TAG}`;
if (!window.customCards.some((c) => c.type === typeStr)) {
  window.customCards.push({
    type: typeStr,
    name: "UNiNUS Greenhouse Rule Engine",
    description:
      "溫室規則引擎管理卡片：群組、規則鏈、門檻值、紀錄、dry-run、匯出／匯入",
  });
}