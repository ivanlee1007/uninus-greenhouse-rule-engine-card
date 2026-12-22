// UNiNUS Greenhouse Rule Engine Card — entry point.
//
// Registers the management card element + the picker registry entry with
// the UNPREFIXED tag name. HA's card picker prepends `custom:` itself
// (cardKey / _renderCardElement); registering `custom:<tag>` here would
// double-prefix it (`custom:custom:<tag>`) — the preview's element class
// lookup then never resolves and the picker shows a spinner forever.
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
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({
    type: TAG,
    name: "UNiNUS Greenhouse Rule Engine",
    description:
      "溫室規則引擎管理卡片：群組、規則鏈、門檻值、共用需求、紀錄、dry-run、匯出／匯入",
  });
}