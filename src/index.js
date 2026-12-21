// UNiNUS Greenhouse Rule Engine Card — entry point.
//
// Registers the management card element + the picker registry entry
// (custom: prefix — the picker inserts the registry type verbatim into
// the config; an un-prefixed type fails Lovelace validation).
//
// NO getConfigElement(): management-style cards configure on-card (the
// entry picker lives in the card header) — returning an unregistered
// editor element stalls the picker's add flow (family pitfall,
// rules-card v0.19.1).

import { UninusGreenhouseRuleEngineCard } from "./engine-card.js";

const TAG = "uninus-greenhouse-rule-engine-card";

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
      "溫室規則引擎管理卡片：群組、規則鏈、門檻值、共用需求、紀錄、dry-run、匯出／匯入",
  });
}