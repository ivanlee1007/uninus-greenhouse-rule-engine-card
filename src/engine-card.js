// UNiNUS Greenhouse Rule Engine — management card (M3-B).
//
// A management card (not a display card): pick the integration entry, edit
// groups and their rule chains (drag to reorder), thresholds (per-threshold
// export opt-in; adopted rollup-causal rows read-only through their own
// number entities), flip the D5 actuation switch, dry-run against live
// states, then save atomically through the engine's WS commands. Tabs:
// 總覽｜規則鏈｜門檻值｜紀錄｜說明, plus a 匯出／匯入 panel. Design language:
// the family design-A dense table (never regress to card/row stacks or
// ghost-gray buttons). All dynamic values pass through esc(); UI text is
// zh-Hant. Pure payload logic lives in engine-model.js (unit-tested).

import {
  ACTION_KINDS,
  ACTION_LABELS,
  ACTUATION_KINDS,
  BAND_ZONE_LABELS,
  BAND_ZONES,
  CONDITION_KINDS,
  CONDITION_LABELS,
  DEFAULT_COOLDOWN,
  EDGE_DIRECTIONS,
  LANE_LABELS,
  LOGIC_LABELS,
  OPS,
  OP_LABELS,
  ON_FAILURE_LABELS,
  ON_FAILURE_MODES,
  PLACEHOLDER_KEYS,
  SOURCE_LOSS_LABELS,
  SOURCE_LOSS_POLICIES,
  STATE_OPS,
  TRIGGERS,
  TRIGGER_LABELS,
  TEMPLATES,
  emptyAction,
  emptyBandCondition,
  emptyCondition,
  emptyGroup,
  emptyRule,
  emptyStateCondition, emptyAttributeCondition,
  emptyThreshold,
  fireActionWhat,
  fireDelayRemainSec,
  fireElapsedSec,
  fmtActionStatus,
  fmtClock,
  fmtCutoff,
  fmtDate,
  fmtFireStepDetail,
  fmtFireStepStatus,
  fmtHit,
  fmtSnapshot,
  formatDataLines,
  getStubCardConfig,
  groupFromWs,
  groupToSave,
  groupsReferencingSensor,
  isCutoffRecord,
  moveItem,
  moveRuleAcrossGroups,
  normalizeCardConfig,
  parseClaimConflict,
  parseDataLines,
  replaceImportGate, REPLACE_CONFIRM_TOKEN,
  recordIsGated, recordIsReassert,
  recordMatchesQuery,
  paginateList, REC_PAGE_SIZES, REC_PAGE_DEFAULT, recPageSizeFromSaved,
  opLabel, fmtOpUser, opIsError, fmtOpDetail,
  resetActionDataForKind,
  ruleBaseline,
  ruleDirtyJson,
  ruleFromJson,
  ruleFromWs,
  ruleToJsonText,
  ruleToSave,
  templateToGroup,
  thresholdFromWs,
  thresholdCurrentValue,
  thresholdSelectOptions,
  thresholdToSave,
  validateStagedDetailed, summarizeValidation, actionTargetMismatch,
  condAtPath, condParentAt, insertCondAt, removeCondAt, effectiveAutoSaveDelay,
  moveCondAt, canMoveCondTo,
  entityCandidates, SENSOR_PICKER_DOMAINS, CONDITION_PICKER_DOMAINS, ACT_PICKER_DOMAINS,
  conditionDomainMismatch, smartDefaultCondition,
  entDetailParts, entStateTone,
  epDomainLabel, epDomainIcon, epStateChip, epPushRecent, epSectionize,
  entityGroupToSave, entityGroupUsage, groupEmptyWarnings, thresholdUsage,
  normalizeEntityGroup, newEntityGroupId, parseGroupInUseConflict,
  sensorViaGroupRefs, duplicateRule, ruleIdentity,
  svcCatalog, svcFlat, svcFind, svcCandidates, svcDomainChips, svcRowSub,
  svcInsertAtCursor, svcInsertKeyAtCursor,
} from "./engine-model.js";

const DOM = "uninus_greenhouse_rule_engine";
const D = DOM + "/";
// v0.25.0: card version sent with every mutating WS call — the engine's
// operation-audit ring records which card UI version performed an action.
const CARD_VERSION = typeof __CARD_VERSION__ !== "undefined" ? String(__CARD_VERSION__) : "";
// Personal entity-display preference (ID annotation / state badge toggles).
// Site-wide defaults come from card config; whatever the user toggles here
// wins for this browser until cleared.
const ENT_DETAIL_KEY = "uninus-ec-entdetail";
// Auto-save (v0.7.0): personal preference — localStorage wins over the card
// config site default (auto_save). Any staged edit re-arms a fixed-delay
// auto-save; a validation failure holds it and says why (no tab jumping).
const AUTO_SAVE_KEY = "uninus-ec-autosave";
const AUTO_SAVE_DELAY_MS = 3000;
// v0.16.1: while the rule editor is open the delay stretches to 30 s and
// every edit re-arms it (user ask: mid-edit validation holds kept
// interrupting typing); closing the editor restores the base delay.
const AUTO_SAVE_DELAY_EDIT_MS = 30000;
// Group collapse (v0.15.0): per-group fold state for the 規則鏈 tab —
// personal preference, localStorage by group id (unsaved groups fall back
// to a session-scoped _seq key that is never persisted).
const GROUP_COLLAPSE_KEY = "uninus-ec-groupcollapse";
// v0.17.1: last active tab — personal view preference (localStorage), so a
// browser reload lands on the tab the user was working in (was: always 總覽).
const TAB_KEY = "uninus-ec-tab";
// v0.28.0: records page size — personal view preference (localStorage),
// same class as the tab/collapse keys. The page NUMBER is session-only:
// the ring shifts as new records arrive, so a saved page would silently
// point at different content after a reload.
const REC_PAGE_SIZE_KEY = "uninus-ec-size";
// v0.15.1: crisp theme-aware fold chevron (inline SVG) — replaces the
// ▼/▶ text glyphs (user feedback: 太俗). Points down when expanded,
// right when collapsed; the stroke follows currentColor (light/dark
// theme text), round caps keep it elegant at any zoom.
const G_CHEVRON = `<svg class="g-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 L6 7.5 L9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// Recently-picked entities for the picker's 最近使用 section (newest first).
function ecRecentsKey() {
  return ENT_DETAIL_KEY.split("-")[0] + "-ec-" + "recents";
}
// v0.19.0: recently-picked SERVICES live in their own key — an entity id and
// a service id must never share one recents list.
function ecSvcRecentsKey() {
  return ENT_DETAIL_KEY.split("-")[0] + "-ec-" + "svcrecents";
}

const esc = (s) =>
  String(s == null ? "" : s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

const BADGE_SHORT = {
  cover_open: "開", cover_close: "閉", cover_stop: "停",
  cover_set_position: "位", device_turn_on: "開", device_turn_off: "關",
  device_toggle: "切", shared_demand_on: "需ON", shared_demand_off: "需OFF",
  service_call: "服務", fire_event: "事件",
};

const STYLES = `
  .rc { padding: 12px; font: 14px/1.5 var(--primary-font-family, sans-serif); color: var(--primary-text-color, #e8eaed); }
  .rc .hd { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
  .rc h2 { margin: 0; font-size: 16px; }
  .rc .chip { padding: 2px 8px; border-radius: 10px; font-size: 12px; border: 1px solid var(--divider-color, #4a505c); color: var(--secondary-text-color, #9aa0a6); }
  .rc .chip.on { background: #b71c1c; border-color: #b71c1c; color: #fff; }
  .rc .chip.ok { border-color: #2e7d32; color: #81c784; }
  .rc .btn { background: var(--primary-color, #03a9f4); color: #fff; border: 0; border-radius: 6px; padding: 6px 12px; cursor: pointer; font-size: 13px; font-weight: 600; }
  .rc .btn.sec { background: transparent; color: var(--primary-text-color, #e8eaed); border: 1px solid var(--divider-color, #4a505c); font-weight: 400; }
  .rc .btn.danger { background: transparent; color: #e57373; border: 1px solid #b71c1c; font-weight: 400; }
  /* v0.18.0: locked-group toggle — amber = frozen */
  .rc .btn.lock-on { background: rgba(181, 137, 0, 0.10); color: #b58900; border: 1px solid #b58900; font-weight: 600; }
  /* v0.18.3: armed group-delete button — filled red + gentle pulse so the
     second (confirming) click is impossible to miss. */
  .rc .btn.danger.armed { background: #c62828; color: #fff; border-color: #c62828; font-weight: 600; animation: gdel-pulse 1.1s ease-in-out infinite; }
  @keyframes gdel-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.7; } }
  .rc .btn.warn { background: #b71c1c; color: #fff; border: 0; }
  .rc .btn:disabled { opacity: .5; cursor: not-allowed; }
  .rc .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--divider-color, #4a505c); margin-bottom: 10px; }
  .rc .tabs button { background: transparent; border: 0; border-bottom: 2px solid transparent; color: var(--secondary-text-color, #9aa0a6); padding: 8px 12px; cursor: pointer; font-size: 14px; border-radius: 0; font-weight: 400; }
  .rc .tabs button.on { color: var(--primary-color, #03a9f4); border-bottom-color: var(--primary-color, #03a9f4); font-weight: 600; }
  .rc input, .rc select, .rc textarea { background: var(--card-background-color, #1c222b); color: inherit; border: 1px solid var(--divider-color, #4a505c); border-radius: 5px; padding: 4px 6px; font-size: 13px; }
  .rc textarea.txa { width: 100%; min-height: 46px; font-family: var(--code-font-family, monospace); font-size: 12.5px; box-sizing: border-box; }
  .rc input.num { width: 78px; }
  .rc input.txt { width: 150px; }
  .rc .sec { border: 1px solid var(--divider-color, #4a505c); border-radius: 8px; margin-bottom: 10px; }
  .rc .sec > h3 { margin: 0; padding: 8px 10px; font-size: 14px; border-bottom: 1px solid var(--divider-color, #4a505c); display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; position: sticky; top: 0; z-index: 6; background: var(--card-background-color, #1c222b); /* v0.16.3: the sticky opaque h3 background used to cover the .sec's 8px rounded top corners — round the h3 itself (inner radius = 8px outer − 1px border) to bring them back */ border-radius: 7px 7px 0 0; }
  .rc .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 7px 10px; border-bottom: 1px solid var(--divider-color, #2c313a); }
  .rc .row:last-child { border-bottom: 0; }
  .rc .row.drag { cursor: grab; }
  .rc .row.drag.over { outline: 2px dashed var(--primary-color, #03a9f4); }
  .rc .grip { opacity: .55; font-size: 15px; }
  .rc .sub { padding: 8px 10px 10px 26px; background: var(--secondary-background-color, #262b33); }
  .rc .sub .row { border-bottom: 0; padding: 4px 0; }
  .rc .muted { opacity: .72; font-size: 12px; }
  .rc .err { color: #ff8a80; font-size: 12px; margin: 4px 10px; }
  .rc .ok { color: #93d69a; font-size: 12px; margin: 4px 10px; }
  .rc .storage-alert { border: 1px solid #8a2f2f; background: #2a1518; border-radius: 8px; margin: 6px 10px; padding: 8px 10px; font-size: 12.5px; }
  .rc .storage-alert strong { color: #ff9d9d; }
  .rc .storage-alert ul { margin: 6px 0 6px 18px; padding: 0; }
  .rc .storage-alert li { margin: 2px 0; }
  .rc .vsum { border: 1px solid #8a2f2f; background: #2a1518; border-radius: 8px; margin: 6px 10px; font-size: 12.5px; }
  .rc .vsum summary { cursor: pointer; padding: 7px 10px; color: #ff9d9d; font-weight: 600; list-style: none; }
  .rc .vsum summary::-webkit-details-marker { display: none; }
  .rc .vsum summary:before { content: "▸ "; }
  .rc .vsum[open] summary:before { content: "▾ "; }
  .rc .vsum .vrow { display: flex; gap: 8px; align-items: baseline; padding: 4px 10px 4px 22px; color: #f3c8c8; border-top: 1px solid #4a2024; flex-wrap: wrap; }
  .rc .vsum .cnt { background: #8a2f2f; color: #fff; border-radius: 8px; padding: 0 7px; font-size: 11px; white-space: nowrap; }
  .rc .field-err { color: #ff9d9d; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .rc tr.tr-invalid td { box-shadow: inset 3px 0 0 #b71c1c; }
  .rc tr.tr-invalid td.nm { color: #ff9d9d; }
  .rc .row.invalid { outline: 1px solid #8a2f2f; border-radius: 6px; }
  /* v0.17.0: condition drag & drop + move buttons/menu. */
  .rc .row[draggable="true"] { cursor: grab; }
  .rc .row.dragging { opacity: .45; }
  .rc .row.cond-drop { outline: 2px dashed var(--primary-color, #03a9f4); outline-offset: -2px; border-radius: 6px; }
  .rc .cond-sec.cond-drop-root { outline: 2px dashed var(--primary-color, #03a9f4); outline-offset: -2px; border-radius: 6px; }
  .rc .btn[disabled] { opacity: .4; cursor: default; }
  .rc .btn.mini { padding: 2px 7px; font-size: 12px; }
  .rc .cond-mv-panel { border: 1px dashed var(--divider-color, #4a505c); border-radius: 6px; margin: 4px 0 6px 18px; padding: 6px 8px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .rc .ep-wrap { display: inline-flex; align-items: center; gap: 0; }
  .rc .ep-wrap input { border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .rc .ep-btn { padding: 4px 7px; font-family: inherit; border: 1px solid var(--divider-color, #4a505c); border-left: 0; border-radius: 0 6px 6px 0; background: var(--secondary-background-color, #262b33); cursor: pointer; color: var(--secondary-text-color, #9fb0c0); font-size: 12px; }
  .rc .ep-btn:hover { color: var(--primary-color, #6db3f2); }
  /* Entity picker popup — appended to shadowRoot OUTSIDE .rc (innerHTML of
     .rc is rebuilt on every render), so these selectors must NOT carry the
     .rc prefix; that mismatch is what rendered v0.4.0's popup unstyled. */
  .ep-backdrop { position: fixed; inset: 0; z-index: 998; background: transparent; }
  .ep-pop { position: fixed; z-index: 999; width: 430px; max-width: calc(100vw - 24px);
    display: flex; flex-direction: column; background: var(--card-background-color, #1c222b);
    color: var(--primary-text-color, #e8eaed); border: 1px solid var(--divider-color, #4a505c);
    border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.5); overflow: hidden; }
  .ep-search { width: 100%; box-sizing: border-box; border: 0; border-bottom: 1px solid var(--divider-color, #4a505c);
    border-radius: 8px 8px 0 0; padding: 9px 12px; font-size: 13px; outline: none;
    background: var(--card-background-color, #1c222b); color: inherit; }
  .ep-chips { display: flex; gap: 4px; padding: 6px 8px; border-bottom: 1px solid var(--divider-color, #3a4048); flex-wrap: wrap; }
  .ep-chip { border: 1px solid var(--divider-color, #4a505c); border-radius: 10px; padding: 1px 9px;
    font-size: 11.5px; font-family: inherit; color: var(--secondary-text-color, #9fb0c0); cursor: pointer; background: transparent; }
  .ep-chip.on { color: var(--primary-color, #6db3f2); border-color: var(--primary-color, #6db3f2);
    background: rgba(127, 127, 127, .14);
    background: color-mix(in srgb, var(--primary-color, #1f6feb) 16%, transparent); }
    .seg { display: inline-flex; border: 1px solid rgba(127,127,127,.4); border-radius: 6px; overflow: hidden; flex: none; }
    .seg-b { border: 0; background: transparent; color: inherit; font: inherit; padding: 3px 10px; cursor: pointer; }
    .seg-b.on { background: rgba(127,127,127,.16); background: color-mix(in srgb, var(--primary-color) 16%, transparent); font-weight: 600; }
    /* v0.10.0 JSON editing mode — theme-adaptive (never hardcode dark-only
       interactive colors; the farm instance runs light theme). */
    .json-area { display:block; width:100%; box-sizing:border-box; min-height:260px; resize:vertical; padding:8px 10px; border:1px solid rgba(127,127,127,.4); border-radius:6px; background:transparent; color:inherit; font-family:ui-monospace,"Cascadia Mono",Consolas,monospace; font-size:12px; line-height:1.55; }
    .json-area:focus { outline:none; border-color:rgba(127,127,127,.65); border-color:color-mix(in srgb, var(--primary-color) 55%, transparent); }
    .eg-mem { display: inline-flex; align-items: center; gap: 4px; margin: 1px 4px 1px 0; padding: 1px 7px; border-radius: 10px; background: rgba(127,127,127,.12); font-size: 12px; }
    .eg-mem .ep-x { cursor: pointer; opacity: .7; }
    .eg-mem .ep-x:hover { opacity: 1; }
    .ep-selmark { width: 18px; flex: none; text-align: center; font-weight: 700; color: var(--primary-color, #03a9f4); }
    .ep-manual-in { flex: 1; min-width: 120px; border: 1px solid rgba(127,127,127,.4); border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 12px; padding: 3px 8px; }
    tr.drag-over > td { box-shadow: inset 0 2px 0 0 var(--primary-color, #03a9f4); }
    h3.ghead-over { outline: 2px dashed var(--primary-color, #03a9f4); outline-offset: -2px; border-radius: 6px; }
    tr.drop-zone > td { border: 1px dashed var(--divider-color, rgba(127,127,127,.4)); border-radius: 6px; }
    tr.drop-zone.drag-over > td { border-color: var(--primary-color, #03a9f4); }
    .g-collapse { background: none; border: none; cursor: pointer; color: inherit; padding: 3px 5px; border-radius: 5px; line-height: 0; display: inline-flex; align-items: center; }
    .g-collapse:hover { background: var(--secondary-background-color, rgba(127,127,127,.18)); }
    .g-collapse .g-chev { transition: transform .15s ease; }
    .g-collapse.collapsed .g-chev { transform: rotate(-90deg); }
  .ep-list { overflow-y: auto; max-height: 330px; }
  .ep-gh { position: sticky; top: 0; background: var(--secondary-background-color, #262b33);
    color: var(--secondary-text-color, #9fb0c0); font-size: 11px; padding: 3px 12px; letter-spacing: .5px;
    border-bottom: 1px solid var(--divider-color, #3a4048); z-index: 1; }
  .ep-row { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 6px 12px;
    cursor: pointer; border: 0; border-bottom: 1px solid var(--divider-color, #343a42);
    background: transparent; color: inherit; font-size: 13px; font-family: inherit; }
  /* theme-adaptive: rgba gray fallback, then primary-tint via color-mix so
     light themes get a pale tint under dark text and dark themes keep the
     subtle mockup highlight (hardcoded dark bg was invisible-on-light). */
  .ep-row:hover, .ep-row.act { background: rgba(127, 127, 127, .16);
    background: color-mix(in srgb, var(--primary-color, #1f6feb) 14%, transparent); }
  .ep-row.current { background: var(--primary-background-color, #10161d); box-shadow: inset 3px 0 0 var(--primary-color, #1f6feb); }
  .ep-row mark { background: #5b4a12; color: #ffe08a; border-radius: 2px; padding: 0 1px; }
  .ep-ic { width: 22px; height: 22px; border-radius: 5px; display: inline-flex; align-items: center;
    justify-content: center; font-size: 12px; flex: none; border: 1px solid var(--divider-color, #4a505c);
    background: var(--secondary-background-color, #262b33); color: var(--secondary-text-color, #9fb0c0); }
  .ep-ic.cover { color: #7ec8ff; } .ep-ic.switch { color: #ffb74d; } .ep-ic.sensor { color: #a5d6a7; }
  .ep-ic.input_boolean, .ep-ic.binary_sensor { color: #ce93d8; } .ep-ic.input_number, .ep-ic.number { color: #80cbc4; }
  .ep-ic.input_select { color: #b0bec5; } .ep-ic.fan { color: #4dd0e1; } .ep-ic.light { color: #fff176; }
  .ep-ic.automation { color: #ffab91; }
  .ep-tx { flex: 1; min-width: 0; }
  .ep-tx .ep-n { display: block; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ep-tx .ep-i { display: block; font-size: 11px; color: var(--secondary-text-color, #7d8b99);
    font-family: ui-monospace, Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ep-stb { border-radius: 3px; padding: 0 6px; font-size: 11px; border: 1px solid var(--divider-color, #4a505c);
    color: var(--secondary-text-color, #9fb0c0); white-space: nowrap; flex: none; }
  .ep-stb.on { color: #93d69a; border-color: #2e7d32; }
  .ep-stb.un { color: #e6c17a; border-color: #7a5c1d; }
  .ep-empty { padding: 14px; text-align: center; color: var(--secondary-text-color, #7d8b99); font-size: 12.5px; }
  .ep-foot { border-top: 1px solid var(--divider-color, #4a505c); padding: 6px 12px; font-size: 12px; }
  .ep-foot a { color: var(--primary-color, #6db3f2); cursor: pointer; text-decoration: none; }
  .ep-foot a:hover { text-decoration: underline; }
  /* Selected-entity pill (field display once an entity is chosen) */
  .rc .ep-pill { display: inline-flex; align-items: center; gap: 6px; min-width: 220px; max-width: 340px;
    border: 1px solid var(--divider-color, #4a505c); border-radius: 6px; padding: 3px 8px; cursor: pointer;
    background: var(--card-background-color, #222831); font-size: 13px; vertical-align: middle; }
  .rc .ep-pill:hover { border-color: var(--primary-color, #6db3f2); }
  .rc .ep-pill .ep-nm { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 160px; }
  .rc .ep-pill .ep-mono { font-family: ui-monospace, Consolas, monospace; font-size: 11px;
    color: var(--secondary-text-color, #7d8b99); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 150px; }
  .rc .ep-pill .ep-x { margin-left: auto; color: var(--secondary-text-color, #7d8b99); padding: 0 2px; flex: none; }
  .rc .ep-pill .ep-x:hover { color: #ff9d9d; }
  .rc .ep-pill-empty { color: var(--secondary-text-color, #7d8b99); }
  .rc .ep-pill.miss { border-color: #8a4a4a; }
  .rc .ep-manual { width: 260px; }
  .rc .ent-ref { white-space: nowrap; }
  .rc .ent-id { color: var(--secondary-text-color, #7d8b99); font-size: 11px; font-family: ui-monospace, Consolas, monospace; }
  .rc .ent-st { border: 1px solid var(--divider-color, #4a505c); border-radius: 3px; padding: 0 5px; font-size: 11px; color: var(--secondary-text-color, #9fb0c0); }
  .rc .ent-st.on { color: #93d69a; border-color: #2e7d32; }
  .rc .ent-st.off { color: var(--secondary-text-color, #7d8b99); }
  .rc .ent-ref.miss { color: #ff9d9d; }
  .rc label.ck { display: flex; gap: 4px; align-items: center; font-size: 13px; }
  .rc .doc { padding: 8px 12px; font-size: 13px; }
  .rc .doc li { margin: 4px 0; }
  .rc table.ft { width: 100%; border-collapse: collapse; }
  .rc table.ft th { position: sticky; top: var(--ghead-h, 0px); background: var(--card-background-color, #1c222b); color: var(--secondary-text-color, #8fa0b0); font-size: 11px; text-transform: uppercase; letter-spacing: .4px; text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--divider-color, #4a505c); white-space: nowrap; z-index: 2; }
  .rc table.ft td { padding: 6px 8px; border-bottom: 1px solid var(--divider-color, #2c313a); vertical-align: middle; font-size: 12.5px; }
  .rc table.ft tr:nth-child(even) td { background: var(--secondary-background-color, #181e27); }
  .rc table.ft tr.tr-hit td { box-shadow: inset 3px 0 0 #2e7d32; }
  .rc table.ft tr.tr-cut td { box-shadow: inset 3px 0 0 #b71c1c; }
  .rc table.ft tr.tr-off td.nm { color: var(--secondary-text-color, #6b7885); }
  .rc td.nm { font-weight: 600; cursor: pointer; }
  .rc td.nm:hover { color: var(--primary-color, #6db3f2); }
  .rc .cond .op { color: #e0b341; }
  .rc .cond .thr { color: #6db3f2; }
  .rc .cond .and { color: #5b6a78; }
  .rc .badge { display: inline-block; border-radius: 3px; padding: 1px 7px; font-size: 11px; margin-right: 4px; border: 1px solid; white-space: nowrap; }
  .rc .badge.close { color: #ff9d9d; border-color: #8a2f2f; background: #2a1518; }
  .rc .badge.open { color: #93d69a; border-color: #2e7d32; background: #14251a; }
  .rc .badge.stop { color: #e6c07b; border-color: #8a6d2f; background: #262013; }
  .rc .badge.cut { color: #ff9d9d; border-color: #b71c1c; background: #2a1518; font-weight: 700; }
  .rc .badge.svc { color: #9fb0c0; border-color: #4a505c; background: transparent; }
  /* v0.21.0: domain-color left edge on actuation badges (deliberation V2 —
     color is a pre-attentive cue; cover blue vs device orange is the safest
     color-vision-diversity axis; polarity backgrounds stay unchanged).
     Same inset technique as the tr-invalid row marker. */
  .rc .badge.dom-c { box-shadow: inset 3px 0 0 #4fc3f7; }
  .rc .badge.dom-s { box-shadow: inset 3px 0 0 #ffb74d; }
  .rc .badge.lane-c { color: #e0b341; border-color: #8a6d2f; background: #262013; }
  .rc .badge.lane-j { color: #6db3f2; border-color: #2f5d8a; background: #14202a; }
  /* v0.27.0: state-aware re-assertion category badge (violet — distinct
     from every existing hue in the badge palette). */
  .rc .badge.reassert { color: #c9a7ff; border-color: #6d4d9e; background: #211830; }
  .rc .audit { color: var(--secondary-text-color, #7d8b99); font-size: 11.5px; white-space: nowrap; }
  .rc .sw { position: relative; width: 30px; height: 16px; display: inline-block; flex: 0 0 auto; }
  .rc .sw input { opacity: 0; width: 0; height: 0; position: absolute; }
  .rc .sw .tr { position: absolute; inset: 0; background: var(--divider-color, #33414f); border-radius: 8px; transition: .15s; cursor: pointer; }
  .rc .sw .tr:before { content: ""; position: absolute; width: 12px; height: 12px; left: 2px; top: 2px; background: var(--secondary-text-color, #9fb0c0); border-radius: 50%; transition: .15s; }
  .rc .sw input:checked + .tr { background: var(--primary-color, #1f6feb); }
  .rc .sw input:checked + .tr:before { transform: translateX(14px); background: #fff; }
  .rc tr.detail td { background: var(--primary-background-color, #10161d) !important; padding: 10px 14px; }
  .rc tr.detail h4 { color: var(--secondary-text-color, #8fa0b0); font-size: 11px; text-transform: uppercase; margin: 8px 0 4px; }
  .rc .fbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
  .rc .fbar input { width: 220px; }
  .rc .fbar .count { color: var(--secondary-text-color, #7d8b99); font-size: 12px; margin-left: auto; }
  /* v0.28.0: records pager — page indicator between the ‹ › buttons, the
     size select pinned right. */
  .rc .recpager { margin-top: 8px; }
  .rc .recpager .pgnum { color: var(--secondary-text-color, #7d8b99); font-size: 12px; min-width: 96px; text-align: center; }
  .rc .recpager .pgsize { margin-left: auto; }
  .rc .kv { color: var(--secondary-text-color, #9fb0c0); font-size: 12px; margin: 1px 0; }
  .rc .ov-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); }
  .rc .ov-card { border: 1px solid var(--divider-color, #4a505c); border-radius: 8px; padding: 10px; }
  .rc .ov-card .ov-hd { display: flex; gap: 6px; align-items: center; font-weight: 600; margin-bottom: 6px; flex-wrap: wrap; }
  .rc .ov-card .ov-hd .nm { flex: 1; min-width: 100px; }
  /* v0.19.0: 呼叫服務 assistance — service field + hint chips (in-card). */
  .rc input.svc-in { width: 230px; }
  .rc .svc-chip-row { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin: 3px 0; }
  .rc .svc-chip-row .lbl { font-size: 12px; opacity: .72; margin-right: 2px; }
  .rc .svc-fchip { border: 1px solid var(--divider-color, #4a505c); border-radius: 10px; padding: 1px 9px; font-size: 12px; cursor: pointer; background: transparent; color: inherit; font-family: ui-monospace, Consolas, monospace; }
  .rc .svc-fchip:hover { background: rgba(127, 127, 127, .16); background: color-mix(in srgb, var(--primary-color, #1f6feb) 14%, transparent); border-color: var(--primary-color, #6db3f2); }
  .rc .svc-fchip.req { border-color: #b58900; color: #b58900; font-weight: 600; }
  .rc .ph-chip { border: 1px dashed var(--divider-color, #4a505c); border-radius: 10px; padding: 1px 8px; font-size: 11.5px; cursor: pointer; background: transparent; color: var(--secondary-text-color, #9fb0c0); font-family: ui-monospace, Consolas, monospace; }
  .rc .ph-chip:hover { color: var(--primary-color, #6db3f2); border-color: var(--primary-color, #6db3f2); }
  .rc .svc-warn { color: #b58900; font-size: 12px; margin: 2px 0; }
  .rc .svc-note { color: var(--secondary-text-color, #9fb0c0); font-size: 12px; }
  /* popup-side additions — NO .rc prefix (the popup lives outside .rc) */
  .ep-chips.hscroll { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; }
  .ep-chips.hscroll .ep-chip { white-space: nowrap; flex: none; }
  .ep-row.svc .ep-n { font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }
  .ep-stb.dim { opacity: .6; }
  .ep-stb.resp { color: #e6c17a; border-color: #7a5c1d; }
  /* v0.20.0: per-rule 測試/實測 — mode-row buttons, transient panels
     (in-card → .rc prefix) and the confirm dialog (appended to the
     shadowRoot OUTSIDE .rc → NO prefix; the v0.4.0 popup lesson). */
  .rc .btn.amber { background: #b58900; color: #fff; border: 0; font-weight: 600; }
  .rc .tf-dirty-hint { color: #b58900; font-size: 12px; white-space: nowrap; }
  .rc .tf-panel { border: 1px solid var(--divider-color, #4a505c); border-left: 3px solid var(--primary-color, #6db3f2); border-radius: 6px; margin: 8px 0 2px; background: color-mix(in srgb, var(--primary-color, #6db3f2) 4%, var(--card-background-color, #1c222b)); overflow: hidden; }
  .rc .tf-panel.fire { border-left-color: #b58900; }
  .rc .tf-h { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 7px 10px; border-bottom: 1px solid var(--divider-color, #4a505c); }
  .rc .tf-h .t { font-weight: 600; font-size: 13px; }
  .rc .tf-h .sp { flex: 1; }
  .rc .tf-h .ts { color: var(--secondary-text-color, #9aa0a6); font-size: 11.5px; }
  .rc .tf-x { border: 0; background: transparent; color: var(--secondary-text-color, #9aa0a6); cursor: pointer; font-size: 15px; line-height: 1; padding: 2px 4px; }
  .rc .tf-x:hover { color: #ff9d9d; }
  .rc .tf-badges { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 10px 2px; }
  .rc .tf-bdg { border-radius: 10px; padding: 1px 10px; font-size: 12px; font-weight: 600; border: 1px solid; }
  .rc .tf-bdg.hit { color: #93d69a; border-color: #2e7d32; }
  .rc .tf-bdg.miss { color: var(--secondary-text-color, #9aa0a6); border-color: var(--divider-color, #4a505c); }
  .rc .tf-bdg.exec { color: var(--primary-color, #6db3f2); border-color: var(--primary-color, #6db3f2); }
  .rc .tf-bdg.noexec { color: #b58900; border-color: #b58900; }
  .rc .tf-bdg.ctx { color: var(--secondary-text-color, #9aa0a6); border-color: var(--divider-color, #4a505c); font-weight: 400; }
  .rc .tf-bdg.running { color: #6db3f2; border-color: #2f5d8a; }
  .rc .tf-bdg.done { color: var(--secondary-text-color, #9aa0a6); border-color: var(--divider-color, #4a505c); }
  .rc .tf-body { padding: 4px 10px 8px; }
  .rc .tf-kv { display: flex; gap: 6px; flex-wrap: wrap; align-items: baseline; padding: 3px 0; font-size: 13px; }
  .rc .tf-kv .k { color: var(--secondary-text-color, #9aa0a6); font-size: 12px; min-width: 88px; flex: none; }
  .rc .tf-step { display: flex; gap: 8px; align-items: baseline; padding: 5px 0; border-bottom: 1px dashed var(--divider-color, #2c313a); font-size: 13px; flex-wrap: wrap; }
  .rc .tf-step:last-child { border-bottom: 0; }
  .rc .tf-step .no { color: var(--secondary-text-color, #9aa0a6); font-size: 11.5px; flex: none; min-width: 20px; }
  .rc .tf-step .what { flex: 1; min-width: 200px; }
  .rc .tf-step .st { white-space: nowrap; font-size: 12.5px; }
  .rc .tf-step .detail { flex-basis: 100%; color: var(--secondary-text-color, #9aa0a6); font-size: 12px; padding-left: 28px; }
  .rc .tf-foot { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 7px 10px; border-top: 1px solid var(--divider-color, #4a505c); color: var(--secondary-text-color, #9aa0a6); font-size: 11.5px; }
  .rc .tf-foot .sp { flex: 1; }
  .rc .tf-mark-ok { color: #93d69a; font-weight: 700; }
  .rc .tf-mark-fail { color: #ff9d9d; font-weight: 700; }
  .rc .tf-mark-skip { color: var(--secondary-text-color, #9aa0a6); font-weight: 700; }
  .rc .tf-mark-run { color: #6db3f2; font-weight: 700; }
  .rc .tf-code { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 12.5px; }
  .rc .tf-spin { display: inline-block; animation: tf-spin 1s linear infinite; }
  @keyframes tf-spin { to { transform: rotate(360deg); } }
  .tfm-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .tfm { width: 460px; max-width: 100%; background: var(--card-background-color, #1c222b); color: var(--primary-text-color, #e8eaed); border: 1px solid var(--divider-color, #4a505c); border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,.4); overflow: hidden; }
  .tfm-h { padding: 12px 16px 4px; font-size: 15px; font-weight: 700; }
  .tfm-b { padding: 6px 16px 12px; font-size: 13px; }
  .tfm-b .warn-line { color: #b58900; font-weight: 600; margin: 2px 0 8px; }
  .tfm-b ul { margin: 6px 0; padding-left: 20px; }
  .tfm-b li { margin: 3px 0; }
  .tfm-b .note { color: var(--secondary-text-color, #9aa0a6); font-size: 12px; margin-top: 8px; }
  .tfm-b .muted { opacity: .72; font-size: 12px; }
  .tfm-f { display: flex; gap: 8px; justify-content: flex-end; padding: 10px 16px; border-top: 1px solid var(--divider-color, #4a505c); }
  .tfm .btn { background: var(--primary-color, #03a9f4); color: #fff; border: 0; border-radius: 6px; padding: 6px 16px; cursor: pointer; font-size: 13px; font-weight: 600; }
  .tfm .btn.sec { background: transparent; color: var(--primary-text-color, #e8eaed); border: 1px solid var(--divider-color, #4a505c); font-weight: 400; }
  .tfm .btn.amber { background: #b58900; }
  .tfm .tf-code { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 12.5px; }
`;

const TABS = [
  ["overview", "總覽"],
  ["rules", "規則鏈"],
  ["thresholds", "門檻值"],
  ["egroups", "實體群組"],
  ["records", "紀錄"],
  ["data", "資料"],
  ["about", "說明"],
];

// v0.16.0: condition-tree path helpers for the form editor. A path is the
// dot-joined child-index chain from the rule's root condition group
// ("1.0" = children[1].children[0]); null/"" = root.
function _parsePath(s) {
  if (s == null || s === "") return [];
  return String(s).split(".").map(Number).filter((x) => Number.isFinite(x) && x >= 0);
}
function _pathsEq(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export class UninusGreenhouseRuleEngineCard extends HTMLElement {
  constructor() {
    super();
    this._config = normalizeCardConfig({});
    this._hass = null;
    this._entries = null;
    // v0.19.0: debounced hint-row refresh timer (service field typing).
    // The service catalog is rebuilt from hass.services on every call —
    // 365 entries is sub-millisecond, and identity caching would risk
    // staleness when HA mutates the registry map in place.
    this._svcHintTimer = null;
    this._staged = { groups: [], thresholds: [], entityGroups: [] };
    this._deletedGroups = [];
    this._deletedEntityGroups = [];
    // v0.18.3: two-step group-delete confirmation state (armed row index +
    // expiry + disarm timer).
    this._gDelArmId = null;
    this._gDelArmUntil = 0;
    this._gDelArmTimer = null;
    this._egEditing = null; // null | {mode:"new"} | {mode:"edit", ei}
    this._egDraft = null;   // {id, name, members[]} while the inline editor is open
    this._actuation = false;
    this._semantics = "";
    this._dirty = false;
    // v0.17.1: restore the last active tab (per-browser preference); an
    // invalid or stale key falls back to 總覽.
    this._tab = "overview";
    try {
      const savedTab = localStorage.getItem(TAB_KEY);
      if (savedTab && TABS.some(([k]) => k === savedTab)) this._tab = savedTab;
    } catch { /* storage blocked (private mode etc.) */ }
    this._openRule = null;
    this._dragFrom = null;
    this._dragOver = null;
    this._dragGroup = null;
    this._dragOverGroup = null; // v0.14.0: cross-group drag indicator target
    // v0.15.0: collapsed group ids — personal view preference (localStorage).
    this._collapsed = new Set();
    try {
      const rawCollapsed = localStorage.getItem(GROUP_COLLAPSE_KEY);
      const arrCollapsed = rawCollapsed ? JSON.parse(rawCollapsed) : [];
      if (Array.isArray(arrCollapsed)) arrCollapsed.forEach((x) => this._collapsed.add(String(x)));
    } catch { /* storage blocked (private mode etc.) */ }
    this._testHits = null;
    this._hitIds = null;
    // v0.20.0: per-rule 測試/實測 state — per-rule baselines (decision ③),
    // the transient dry-run panel, the live test-fire session, and the
    // confirm-dialog DOM. All in-memory only (decision ②).
    this._ruleBaselines = {};
    // Group auto_master baselines: the 測試 verdict is computed by the
    // engine against the SAVED group, so the ctx badge must not show a
    // different (staged, unsaved) auto_master — a group toggle disables
    // the buttons until saved, same spirit as decision ③.
    this._groupAmBaselines = {};
    this._dryPanel = null;
    this._fire = null;
    this._fireModal = null;
    this._fireModalEsc = null;
    this._tfBound = false;
    this._q = "";
    this._fstate = "all";
    this._records = [];
    this._ops = []; // v0.25.0: operation-audit ring (newest first)
    this._opsShown = 20;
    this._demands = [];
    this._recFilter = "all";
    // v0.26.0: records-tab string search (in-memory, per session — the
    // 規則鏈 -filter box is the same kind of transient view state).
    this._recQuery = "";
    // v0.28.0: records pagination — page number is session state; the page
    // size is a persisted personal preference (validated on load).
    this._recPage = 1;
    this._recPageSize = REC_PAGE_DEFAULT;
    try {
      this._recPageSize = recPageSizeFromSaved(localStorage.getItem(REC_PAGE_SIZE_KEY));
    } catch { /* storage blocked (private mode etc.) */ }
    this._faultEntities = {};
    this._ioImport = null;
    this._ioScope = "all"; // "all" | "one" | "custom"
    this._ioGroup = "";
    this._ioCustomIds = [];
    // v0.12.1: sticky paste-box content — the preview re-render must not
    // wipe what the user pasted (warnings often ask for a fix-and-retry).
    this._ioPasteText = "";
    // v0.24.0: typed REPLACE confirmation for replace imports (mirrors the
    // restore flow); reset on mode switch / cancel / success.
    this._ioReplaceConfirm = "";
    this._ioThresholdMode = "referenced"; // "all" | "referenced" | "none"
    this._picker = null; // {kind, gi, ri, j, t, query, domain}
    this._manualEnt = null; // field key currently in manual entity_id input mode
    this._manualPrev = ""; // staged value before entering manual mode (Esc restores)
    this._refocus = null; // "q" | "sq" | "recq"
    this._validation = [];
    this._showValidation = false;
    this._scrollTo = null;
    this._notice = "";
    this._storageHealth = null; // v0.4.3 storage_health view (null = old backend)
    this._autoSaveTimer = null; // v0.7.0 pending auto-save debounce
    this._condDrag = null; // v0.17.0 {gi, ri, path} while dragging a condition row
    this._condMoveMenu = null; // v0.17.0 {gi, ri, path} while the move-to menu is open
    // v0.8.x backup settings (v0.9.0: lives in the 資料 tab — writes the
    // SAME entry options as the native options flow, actuation preserved).
    this._backupForm = null;
    this._backupSaving = false;
    this._backupLoadErr = "";
    this._backupFiles = [];
    // v0.9.2 restore（還原）— backup payload + summary + typed confirm.
    this._restoreFile = null;
    this._restoreSummary = null;
    this._restoreConfirmText = "";
    this._restoreBusy = false;
    this._restoreErr = "";
    this._loading = true;
    this._sensorQuery = "";
    this._tplKey = TEMPLATES[0].key;
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLES}</style><div class="rc" part="card"></div>`;
    this._el = root.querySelector(".rc");
  }

  setConfig(config) {
    this._config = normalizeCardConfig(config);
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._entries === null) this._loadEntries();
  }

  getCardSize() {
    return 8;
  }
  // NO getConfigElement: management-style card configures on-card (entry
  // picker in the header) — an unregistered editor element stalls the
  // picker's add flow (family pitfall).
  static getStubConfig() {
    return getStubCardConfig();
  }

  connectedCallback() {
    this._render();
    // v0.15.3: the group h3 wraps at narrow widths → re-measure the sticky
    // offsets (h3 height → --ghead-h) when the viewport changes size.
    this._resizeAbort = new AbortController();
    window.addEventListener("resize", () => this._syncGheadHeights(), { signal: this._resizeAbort.signal });
  }

  disconnectedCallback() {
    if (this._resizeAbort) {
      this._resizeAbort.abort();
      this._resizeAbort = null;
    }
    // v0.20.0: never leave test-fire polling or the confirm dialog
    // behind when the card leaves the DOM.
    this._fireStopTimers();
    this._fireModalClose();
  }

  // ---------------------------------------------------------------- loading
  async _loadEntries() {
    if (!this._hass) return;
    try {
      const entries = await this._hass.callApi("get", "config/config_entries/entry");
      this._entries = entries
        .filter((e) => e.domain === DOM)
        .map((e) => ({ entry_id: e.entry_id, title: e.title }));
    } catch (e) {
      this._entries = [];
    }
    this._render();
    this._loadState();
  }

  get _entryId() {
    if (this._config.entry_id) return this._config.entry_id;
    // Default to the first entry so a multi-entry dashboard is never in a
    // dead "nothing selected" state; the picker can still switch.
    if (this._entries && this._entries.length) return this._entries[0].entry_id;
    return "";
  }

  async _loadState() {
    if (this._autoSaveTimer) {
      clearTimeout(this._autoSaveTimer);
      this._autoSaveTimer = null;
    }
    const entryId = this._entryId;
    if (!entryId || !this._hass) {
      this._loading = false;
      this._render();
      return;
    }
    this._loading = true;
    this._render();
    try {
      const [gl, recRes, regRes, demRes, egRes, shRes, opsRes] = await Promise.all([
        this._hass.connection.sendMessagePromise({ type: D + "groups_list", entry_id: entryId }),
        this._hass.connection
          // v0.28.0: fetch the FULL ring (the engine caps storage at 200) —
          // the 紀錄 tab paginates now, so there is no reason to cap at 100.
          .sendMessagePromise({ type: D + "records_list", entry_id: entryId, limit: 200 })
          .catch(() => ({ records: [] })),
        this._hass.connection
          .sendMessagePromise({ type: "config/entity_registry/list" })
          .catch(() => []),
        this._hass.connection
          .sendMessagePromise({ type: D + "demands_list", entry_id: entryId })
          .catch(() => ({ demands: [] })),
        // Entity groups（實體群組）: pre-v0.4 backends lack the command —
        // the catch keeps the card usable (the tab then shows an empty list).
        this._hass.connection
          .sendMessagePromise({ type: D + "entity_groups_list", entry_id: entryId })
          .catch(() => ({ entity_groups: [] })),
        // Storage health (backend v0.4.3): pre-v0.4.3 backends lack the
        // command — null keeps the card banner-less (no old-backend regression).
        this._hass.connection
          .sendMessagePromise({ type: D + "storage_health", entry_id: entryId })
          .catch(() => null),
        // Operation audit (backend v0.11.0): pre-v0.11 backends lack the
        // command — the catch keeps the card usable (empty audit section).
        this._hass.connection
          .sendMessagePromise({ type: D + "ops_list", entry_id: entryId, limit: 500 })
          .catch(() => ({ ops: [] })),
      ]);
      this._storageHealth = shRes || null;
      this._records = recRes.records || [];
      this._ops = (opsRes && opsRes.ops) || []; // v0.25.0
      this._demands = demRes.demands || [];
      this._staged = {
        groups: (gl.groups || []).map(groupFromWs),
        thresholds: (gl.thresholds || []).map(thresholdFromWs),
        entityGroups: ((egRes && egRes.entity_groups) || []).map(normalizeEntityGroup),
      };
      this._deletedGroups = [];
      this._deletedEntityGroups = [];
      this._egEditing = null;
      this._egDraft = null;
      this._actuation = !!gl.actuation_enabled;
      this._semantics = gl.semantics || "";
      // Fault sensors: registry unique_id "{entry_id}_fault_{group_id}".
      const regList = Array.isArray(regRes) ? regRes : (regRes && regRes.data) || [];
      this._faultEntities = {};
      for (const e of regList) {
        if (e.config_entry_id !== entryId || e.platform !== DOM) continue;
        const m = String(e.unique_id || "").match(/_fault_(.+)$/);
        if (m) this._faultEntities[m[1]] = e.entity_id;
      }
      this._dirty = false;
      this._testHits = null;
      this._hitIds = null;
      this._validation = [];
      this._showValidation = false;
      this._notice = "";
      // v0.20.0: recapture the per-rule baselines from the fresh server
      // state (decision ③) and reset the transient panels (decision ②).
      // A fire session from a DIFFERENT entry dies here; a same-entry
      // session survives a manual save so the live view isn't lost
      // mid-dispatch (its timers are DOM-independent).
      this._captureBaselines();
      this._dryPanel = null;
      if (this._fire && this._fire.entryId !== entryId) {
        this._fireStopTimers();
        this._fire = null;
      }
      this._fireModalClose();
    } catch (e) {
      this._notice = "載入失敗：" + (e && e.message ? e.message : String(e));
    }
    this._loading = false;
    this._render();
    // v0.9.0: the 資料 tab shows live backup state — refresh it when it's
    // the visible tab (entry switch, post-save reloads, …).
    if (this._tab === "data") this._refreshDataTab();
  }

  _markDirty() {
    this._dirty = true;
    if (this._showValidation) {
      this._validation = validateStagedDetailed(this._staged);
      if (!this._validation.length) this._showValidation = false;
    }
    this._scheduleAutoSave();
    this._render();
  }

  // ------------------------------------------------- auto-save (v0.7.0)
  _scheduleAutoSave() {
    if (this._autoSaveTimer) {
      clearTimeout(this._autoSaveTimer);
      this._autoSaveTimer = null;
    }
    if (
      !this._autoSaveEnabled() || !this._dirty ||
      !this._entryId || !this._hass
    ) {
      return;
    }
    // v0.16.1: editor open → ≥30 s grace (re-armed on every edit); closed →
    // base delay (restored when the editor closes — see the row-open toggle).
    const delay = effectiveAutoSaveDelay(this._openRule != null, AUTO_SAVE_DELAY_MS, AUTO_SAVE_DELAY_EDIT_MS);
    this._autoSaveTimer = setTimeout(() => {
      this._autoSaveTimer = null;
      this._autoSaveTick();
    }, delay);
  }

  async _autoSaveTick() {
    if (!this._dirty || !this._autoSaveEnabled()) return;
    const detailed = validateStagedDetailed(this._staged);
    if (detailed.length) {
      // Hold: surface why, but never jump tabs/scroll while editing.
      this._validation = detailed;
      this._showValidation = true;
      this._notice = `自動儲存暫緩：${detailed.length} 個錯誤待修正`;
      this._render();
      return;
    }
    await this._save(true);
  }

  // Errors for one staged location, or null when validation is hidden.
  _errsAt(pred) {
    if (!this._showValidation) return null;
    const found = this._validation.filter(pred);
    return found.length ? found : null;
  }

  _errHint(errs) {
    return errs ? `<span class="field-err">⚠ ${esc(errs[0].reason)}</span>` : "";
  }

  /** v0.22.0: live condition domain-compat hint — the SAME pure function as
   *  the save guard (single source). Kind select and sensor field are
   *  structural (re-render) operations, so this updates live. */
  _condLiveHint(c) {
    const mm = conditionDomainMismatch(c);
    return mm ? `<div style="flex-basis:100%"><span class="field-err">⚠ ${esc(mm.text)}</span></div>` : "";
  }

  // ---------------------------------------------------------------- actions
  async _save(auto = false) {
    if (this._autoSaveTimer) {
      clearTimeout(this._autoSaveTimer);
      this._autoSaveTimer = null;
    }
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    const detailed = validateStagedDetailed(this._staged);
    if (detailed.length) {
      this._validation = detailed;
      this._showValidation = true;
      this._notice = "";
      const first = detailed[0];
      this._tab = first.ti !== undefined ? "thresholds"
        : first.scope === "entityGroup" ? "egroups" : "rules";
      if (first.ri !== undefined) {
        const rule = (this._staged.groups[first.gi] || {}).rules?.[first.ri];
        if (rule) this._openRule = rule._seq;
        this._scrollTo = { gi: first.gi, ri: first.ri };
      } else if (first.ti !== undefined) {
        this._scrollTo = { ti: first.ti };
      }
      this._render();
      return;
    }
    try {
      // Save order (plan D5): entity groups first — rule saves validate
      // action.group references only after the groups exist.
      for (const g of this._staged.entityGroups || []) {
        await this._hass.connection.sendMessagePromise({
          type: D + "entity_group_save",
          entry_id: entryId,
          card_version: CARD_VERSION,
          ...entityGroupToSave(g),
        });
      }
      await this._hass.connection.sendMessagePromise({
        type: D + "thresholds_save",
        entry_id: entryId,
        card_version: CARD_VERSION,
        thresholds: this._staged.thresholds.map(thresholdToSave),
      });
      for (const gid of this._deletedGroups) {
        await this._hass.connection.sendMessagePromise({
          type: D + "group_delete", entry_id: entryId, group_id: gid,
          card_version: CARD_VERSION,
        });
      }
      for (const gid of this._deletedEntityGroups) {
        await this._hass.connection.sendMessagePromise({
          type: D + "entity_group_delete", entry_id: entryId, group_id: gid,
          card_version: CARD_VERSION,
        });
      }
      for (const g of this._staged.groups) {
        await this._hass.connection.sendMessagePromise({
          type: D + "group_save", entry_id: entryId, group: groupToSave(g),
          card_version: CARD_VERSION,
        });
      }
      this._validation = [];
      this._showValidation = false;
      this._deletedGroups = [];
      this._deletedEntityGroups = [];
    } catch (e) {
      const msg = (e && e.message) || String(e);
      if (e && e.code === "claim_conflict") {
        const parsed = parseClaimConflict(msg);
        this._notice = parsed.entity
          ? `儲存失敗——驅動目標衝突：${parsed.entity}（${parsed.groups.join("／")}）。一個目標只能有一個群組。`
          : "儲存失敗：" + msg;
      } else if (e && e.code === "group_in_use") {
        const parsed = parseGroupInUseConflict(msg);
        this._notice = parsed.groupId
          ? `儲存失敗——實體群組「${parsed.groupId}」仍被引用：${parsed.refs.map((r) => `${r.group}／${r.rule}`).join("、")}。請先移除引用。`
          : "儲存失敗：" + msg;
      } else if (e && e.code === "unknown_entity_group") {
        this._notice = "儲存失敗——動作引用了不存在的實體群組：" + msg;
      } else {
        this._notice = "儲存失敗：" + msg;
      }
      this._render();
      return;
    }
    if (auto) {
      // v0.9.3: SILENT auto-save. The old path ran a full _loadState()
      // re-render here — it rebuilt the whole shadow DOM and destroyed the
      // editing context (focus lost, open rule editors collapsed, scroll
      // jumped, in-flight input reset: the flicker complaint). Instead:
      // flip the save indicator in place and re-sync ids quietly (no dom
      // rebuild). The ● disappearing from the button is the feedback.
      this._dirty = false;
      // v0.16.2: a successful auto-save must not leave a stale banner
      // (「自動儲存暫緩」or an error) on screen — the silent path does no
      // full render, so drop the notice node directly (same spirit as the ● flip).
      this._notice = "";
      const nb = this._el.querySelector("div.notice");
      if (nb) nb.remove();
      this._updateSaveIndicator();
      this._resyncQuiet();
      return;
    }
    await this._loadState();
    this._notice = "已儲存。";
    this._render();
  }

  _updateSaveIndicator() {
    // v0.9.3: targeted save-button flip — no full re-render.
    const btn = this._el.querySelector('[data-act="save"]');
    if (btn) btn.textContent = this._dirty ? "儲存 ●" : "儲存";
  }

  async _resyncQuiet() {
    // v0.9.3: silent post-auto-save re-sync. Rebuild _staged from the
    // server so freshly assigned ids land in the staged state (without
    // this, the next save re-sends id-less rows and the server hands out
    // NEW ids every time → rule/group entities churn). Then remap the open
    // editor marker across the fresh _seq values (ruleFromWs re-sequences
    // everything) so an open rule editor survives. NO dom rebuild — the
    // on-screen values already equal the just-saved state.
    //
    // Race note: if the user types during the round-trip, the keystroke
    // lives in the pre-resync object; the input handlers assign node.value
    // wholesale, so the NEXT keystroke in that field re-applies the full
    // value onto the fresh object and it self-heals.
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    // Remember the open rule editor: by id when it has one, else by group
    // + rule index (brand-new rows the server just ided).
    let openById = null;
    let openGid = null;
    let openGidx = null;
    let openRi = null;
    let openRuleOld = null;
    (this._staged.groups || []).forEach((g, gi) => {
      const ri = (g.rules || []).findIndex((r) => r._seq === this._openRule);
      if (ri >= 0) {
        openById = g.rules[ri].id || null;
        openRuleOld = g.rules[ri];
        openGid = g.id || null;
        openGidx = gi;
        openRi = ri;
      }
    });
    try {
      const [gl, egRes] = await Promise.all([
        this._hass.connection.sendMessagePromise({
          type: D + "groups_list", entry_id: entryId,
        }),
        this._hass.connection
          .sendMessagePromise({ type: D + "entity_groups_list", entry_id: entryId })
          .catch(() => ({ entity_groups: [] })),
      ]);
      this._staged = {
        groups: (gl.groups || []).map(groupFromWs),
        thresholds: (gl.thresholds || []).map(thresholdFromWs),
        entityGroups: ((egRes && egRes.entity_groups) || []).map(normalizeEntityGroup),
      };
      // Remap the open-editor marker onto the fresh _seq values.
      this._openRule = null;
      const newGroups = this._staged.groups || [];
      let target = null;
      if (openById) {
        for (const g of newGroups) {
          const r = (g.rules || []).find((rr) => rr.id === openById);
          if (r) { target = r; break; }
        }
      } else if (openRi !== null) {
        let g = openGid ? newGroups.find((gg) => gg.id === openGid) : null;
        if (!g && newGroups[openGidx]) g = newGroups[openGidx];
        if (g && (g.rules || [])[openRi]) target = g.rules[openRi];
      }
      if (target) this._openRule = target._seq;
      // v0.10.0: JSON editing-mode UI state rides across the resync —
      // the open editor keeps its mode, text and error on the fresh row.
      if (target && openRuleOld) {
        target._jsonMode = openRuleOld._jsonMode;
        target._jsonText = openRuleOld._jsonText;
        target._jsonError = openRuleOld._jsonError;
      }
      // v0.20.0: the silent save may have just assigned ids — recapture
      // the baselines and flip the 測試/實測 buttons in place (the open
      // editor's DOM is untouched by design, so this is a targeted
      // refresh, same spirit as _updateSaveIndicator).
      this._captureBaselines();
      this._refreshTestBtns();
    } catch (e) {
      // quiet — the next manual save's _loadState() re-syncs everything
    }
  }

  async _dryRun(gi) {
    const entryId = this._entryId;
    const group = this._staged.groups[gi];
    if (!entryId || !this._hass || !group) return;
    try {
      const res = await this._hass.connection.sendMessagePromise({
        type: D + "rules_test",
        entry_id: entryId,
        rules: (group.rules || []).map(ruleToSave),
      });
      this._testHits = res.hits || [];
      this._hitIds = new Set(
        this._testHits.filter((h) => h.matched).map((h) => h.rule_id));
      const would = this._testHits.filter((h) => h.would_execute).length;
      this._notice =
        `Dry-run（${group.name || "群組"}）：${this._testHits.filter((h) => h.matched).length} 條命中、` +
        `${would} 條會執行（dry-run 永不驅動）`;
    } catch (e) {
      this._notice = "Dry-run 失敗：" + ((e && e.message) || String(e));
    }
    this._render();
  }

  // ------------------------------------------------- v0.20.0 測試／實測
  // Per-rule 測試 (dry-run prediction through the EXISTING rules_test WS)
  // and 實測 (one-shot REAL dispatch through rule_test_fire /
  // rule_test_fire_status, engine v0.8.x). Decisions: ① the confirm
  // dialog carries NO weather/door context ② results live ONLY in these
  // transient in-memory panels — never the record ring ③ only SAVED,
  // clean rules are testable (per-rule baselines) ④ both buttons exist.
  // All tf-* clicks are delegated on .rc (panels patch their own
  // innerHTML while polling — per-node binding would orphan them).
  // Family convention: every dynamic value below passes through esc().

  /** Rule id → {gi, ri, r, g} — immune to index drift (drag/reorder
   *  between render and click). null when the rule is gone. */
  _tfFindRule(ruleId) {
    if (!ruleId) return null;
    const groups = this._staged.groups || [];
    for (let gi = 0; gi < groups.length; gi++) {
      const rules = groups[gi].rules || [];
      for (let ri = 0; ri < rules.length; ri++) {
        if (rules[ri] && rules[ri].id === ruleId) {
          return { gi, ri, r: rules[ri], g: groups[gi] };
        }
      }
    }
    return null;
  }

  /** Snapshot every saved rule's save payload — the baseline the
   *  測試/實測 buttons key off (decision ③). Called after every server
   *  sync (_loadState / _resyncQuiet). */
  _captureBaselines() {
    const map = {};
    const amMap = {};
    for (const g of this._staged.groups || []) {
      if (g && g.id) amMap[g.id] = g.auto_master !== false;
      for (const r of g.rules || []) {
        if (r && r.id) map[r.id] = ruleBaseline(r);
      }
    }
    this._ruleBaselines = map;
    this._groupAmBaselines = amMap;
  }

  /** Group-context dirty: staged auto_master differs from the last
   *  synced (saved) value → the engine would evaluate a different gate
   *  than the badge shows. */
  _tfGroupDirty(g) {
    if (!g || !g.id) return false;
    const base = this._groupAmBaselines[g.id];
    return base !== undefined && base !== (g.auto_master !== false);
  }

  /** The mode-row 測試/實測 buttons (form AND JSON editors). Dirty or
   *  id-less → both disabled with the amber hint (mockup behavior). */
  _tfBtnsHtml(g, r) {
    const ruleDirty = ruleDirtyJson(r, this._ruleBaselines[r.id || ""]);
    const gDirty = this._tfGroupDirty(g);
    const dirty = ruleDirty || gDirty;
    const hint = !r.id
      ? "⚠ 新規則尚未儲存——請先儲存再測試"
      : gDirty
        ? "⚠ 群組自動控制有未儲存變更——請先儲存再測試"
        : "⚠ 有未儲存變更——請先儲存再測試";
    const dis = dirty ? " disabled" : "";
    const rid = esc(r.id || "");
    return `<span data-tfbtns data-rule="${rid}" style="display:inline-flex;gap:6px;align-items:center">
      <span class="tf-dirty-hint" data-tfhint${dirty ? "" : " style=\"display:none\""}>${hint}</span>
      <button data-act="tf-dry" data-rule="${rid}" class="btn sec"${dis} title="預測：用即時狀態評估這條已儲存規則——永不驅動、不寫紀錄">測試</button>
      <button data-act="tf-fire" data-rule="${rid}" class="btn amber"${dis} title="實測：真實執行這條已儲存規則的動作——設備會實際動作">實測</button>
    </span>`;
  }

  /** Targeted button-zone refresh (no full re-render — same spirit as
   *  _updateSaveIndicator): typing disables the buttons at once, the
   *  silent auto-save re-enables them once the baseline recaptures. */
  _refreshTestBtns() {
    if (!this._el) return;
    const zone = this._el.querySelector("[data-tfbtns]");
    if (!zone) return;
    // Resolve the rule the zone belongs to. Prefer data-rule; fall back
    // to the OPEN rule by _seq — a brand-new rule's zone was rendered
    // with data-rule="" before the server assigned its id, and the
    // silent auto-save that assigns it does no re-render (v0.9.3).
    let found = this._tfFindRule(zone.getAttribute("data-rule") || "");
    if (!found) {
      for (const g of this._staged.groups || []) {
        for (let ri = 0; ri < (g.rules || []).length; ri++) {
          if (g.rules[ri] && g.rules[ri]._seq === this._openRule) {
            found = { g, ri, r: g.rules[ri] };
            break;
          }
        }
        if (found) break;
      }
    }
    if (!found) return;
    // Keep data-rule in sync so delegated clicks resolve the rule even
    // after the silent save assigned its first id.
    if (found.r.id) zone.setAttribute("data-rule", found.r.id);
    const ruleDirty = ruleDirtyJson(found.r, this._ruleBaselines[found.r.id || ""]);
    const gDirty = this._tfGroupDirty(found.g);
    const dirty = ruleDirty || gDirty;
    const hint = zone.querySelector("[data-tfhint]");
    if (hint) {
      hint.textContent = !found.r.id
        ? "⚠ 新規則尚未儲存——請先儲存再測試"
        : gDirty
          ? "⚠ 群組自動控制有未儲存變更——請先儲存再測試"
          : "⚠ 有未儲存變更——請先儲存再測試";
      hint.style.display = dirty ? "" : "none";
    }
    zone.querySelectorAll("button").forEach((b) => { b.disabled = dirty; });
  }

  /** Panels anchored inside the editor (decision ②). Keyed by rule id —
   *  a panel only ever shows in the rule it tested. */
  _tfPanelsHtml(g, gi, r, ri) {
    let html = "";
    const dp = this._dryPanel;
    if (dp && dp.ruleId === r.id) html += this._tfDryPanelHtml(g, gi, r, ri, dp);
    const f = this._fire;
    if (f && f.ruleId === r.id) html += this._tfFirePanelHtml(g, gi, r, ri, f);
    return html;
  }

  /** 測試 panel — mockup panelDry. 命中/未命中 badges, per-condition
   *  ✓/✗ lines with live values, the duration gate, the would-execute
   *  verdict (with reasons), and the action preview. Never drives,
   *  never writes records. */
  _tfDryPanelHtml(g, gi, r, ri, dp) {
    const hit = dp.hit; // serialize_hit | null (miss)
    const thn = this._thrNames();
    const lbl = (id) => this._entLabelPlain(id);
    const eg = (gid) => this._egName(gid);
    const d = new Date(dp.at);
    const p2 = (n) => String(n).padStart(2, "0");
    const ts = `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
    const lane = hit
      ? hit.lane
      : ((r.actions || []).some((a) => ACTUATION_KINDS.includes(a.kind))
          ? "control" : "judgment");
    let badges = hit
      ? `<span class="tf-bdg hit">✓ 命中</span>` +
        (hit.would_execute
          ? `<span class="tf-bdg exec">會執行</span>`
          : `<span class="tf-bdg noexec">不執行</span>`)
      : `<span class="tf-bdg miss">✗ 未命中</span>`;
    badges += `<span class="tf-bdg ctx">${esc(LANE_LABELS[lane] || lane)}軌・D5 ${this._actuation ? "開" : "關"}・自動控制 ${g.auto_master !== false ? "開" : "關"}</span>`;
    let body = "";
    if (hit) {
      (hit.conditions || []).forEach((c, i) => {
        // fmtSnapshot always ends with its ✓/✗ mark — split it off so the
        // mark leads the line, colored, like the mockup.
        const line = fmtSnapshot(c, thn, lbl);
        const mark = line.slice(-1);
        const text = line.slice(0, -1);
        const cls = c.matched ? "tf-mark-ok" : "tf-mark-fail";
        body += `<div class="tf-kv"><span class="k">${i === 0 ? "條件明細" : ""}</span><span><span class="${cls}">${mark}</span> ${esc(text)}</span></div>`;
      });
      const dur = Number(r.duration_seconds) || 0;
      if (dur > 0) {
        body += `<div class="tf-kv"><span class="k">持續 ${dur} 秒</span><span>${hit.qualified
          ? `<span class="tf-mark-ok">✓</span> 已符合持續閘`
          : `<span class="tf-mark-fail">✗</span> 未符合——條件需連續成立 ${dur} 秒`}</span></div>`;
      }
      if (!hit.would_execute) {
        // Design note: the verdict comes with its reasons.
        const reasons = [];
        if (hit.shadowed) reasons.push("已被先手規則遮蔽（控制軌防火牆）");
        if (!hit.qualified) reasons.push("持續閘未達");
        if (!hit.cooldown_ok) reasons.push("cooldown 抑制中");
        if (lane === "control" && !this._actuation) reasons.push("D5 關閉——驅動類動作僅記錄");
        if (lane === "control" && g.auto_master === false) reasons.push("自動控制關閉——驅動類動作僅記錄");
        if (reasons.length) {
          body += `<div class="tf-kv"><span class="k">不執行原因</span><span class="muted">${reasons.map(esc).join("・")}</span></div>`;
        }
      }
      body += `<div class="tf-kv"><span class="k">動作預覽</span><span class="muted">（若現在觸發會執行以下動作——此面板永不自動執行）</span></div>`;
      (hit.actions || []).forEach((a, j) => {
        body += `<div class="tf-kv"><span class="k"></span><span class="tf-code">#${j + 1} ${esc(fireActionWhat(a, lbl, eg))}</span></div>`;
      });
    } else {
      // Miss — honest diagnostics from the levels map the same response
      // carries (level match is recorded for every ENABLED rule).
      const lvl = dp.levels ? dp.levels[r.id] : undefined;
      let why = "條件目前不成立";
      if (!r.enabled) why = "規則已停用——引擎不評估停用規則";
      else if (lvl === true && r.trigger === "edge") why = "級別條件成立，但邊緣觸發未穿越";
      else if (lvl === true) why = "引擎未回報這條規則的命中";
      body += `<div class="tf-kv"><span class="k">結果</span><span class="muted">${esc(why)}——未寫入、未驅動</span></div>`;
    }
    return `<div class="tf-panel">
      <div class="tf-h">
        <span class="t">測試結果・預測</span>
        <span class="muted">永不驅動・不寫紀錄</span>
        <span class="sp"></span>
        <span class="ts">${ts}</span>
        <button class="tf-x" data-act="tf-dry-close" title="關閉">✕</button>
      </div>
      <div class="tf-badges">${badges}</div>
      <div class="tf-body">${body}</div>
      <div class="tf-foot">
        <span>資料來源：引擎 rules_test（既有 WS）・取當前即時狀態</span>
        <span class="sp"></span>
        <button class="btn sec" data-act="tf-dry" data-rule="${esc(dp.ruleId)}">重新測試</button>
      </div>
    </div>`;
  }

  /** 實測 panel shell — the stable outer div the poll patches into. */
  _tfFirePanelHtml(g, gi, r, ri, f) {
    return `<div class="tf-panel fire" data-tfpanel-fire="${esc(f.ruleId)}">${this._tfFirePanelInner(f)}</div>`;
  }

  /** 實測 panel content — header/badge/elapsed, the step skeleton from
   *  the SAVED action snapshot (the engine runs the saved rule; unsaved
   *  edits are structurally unreachable — decision ③), live per-step
   *  status merged by index, the delay countdown, and the footer. */
  _tfFirePanelInner(f) {
    const running = f.status === "running" || f.status === "starting";
    const badge = f.status === "error"
      ? `<span class="tf-bdg miss">✗ 失敗</span>`
      : running
        ? `<span class="tf-bdg running"><span class="tf-spin">⟳</span> 執行中…</span>`
        : `<span class="tf-bdg done">完成</span>`;
    const el = this._fireElapsed(f);
    const lbl = (id) => this._entLabelPlain(id);
    const eg = (gid) => this._egName(gid);
    const byIdx = new Map();
    for (const s of f.steps || []) {
      if (s && typeof s.index === "number") byIdx.set(s.index, s);
    }
    // The executing step = the first still-pending one while running —
    // UNLESS a delay_after sleep is in flight (then nothing executes;
    // the countdown hangs off the step whose delay just finished).
    let runIdx = -1;
    if (running && !f.delay) {
      for (let j = 0; j < (f.actions || []).length; j++) {
        const s = byIdx.get(j);
        if (!s || s.status === "pending") { runIdx = j; break; }
      }
    }
    let body = "";
    if (f.matchedNow === false) {
      body += `<div class="tf-kv"><span class="k">注意</span><span class="muted">目前條件不成立——實測仍照確認執行（安全閘已強行打開）</span></div>`;
    }
    if (f.status === "error" && f.error) {
      body += `<div class="tf-kv"><span class="k">錯誤</span><span class="tf-mark-fail">✗ ${esc(String(f.error))}</span></div>`;
    }
    (f.actions || []).forEach((a, j) => {
      const s = byIdx.get(j);
      const status = s ? s.status : "pending";
      const what = esc(fireActionWhat(a, lbl, eg));
      const detRaw = s ? fmtFireStepDetail(s) : "";
      let st = "";
      let det = "";
      if (status === "pending") {
        st = j === runIdx
          ? `<span class="tf-mark-run tf-spin">⟳</span> 執行中…`
          : `<span class="muted">○ 等待中</span>`;
      } else if (status === "executed") {
        const warn = s.feedback === "unconfirmed";
        st = `<span class="${warn ? "tf-mark-warn" : "tf-mark-ok"}">${warn ? "⚠" : "✓"}</span> ${esc(fmtFireStepStatus(s) || "")}`;
        if (detRaw) det = `<div class="detail">明細：${esc(detRaw)}</div>`;
      } else if (status === "failed") {
        const members = s.members && s.members.length;
        st = `<span class="tf-mark-fail">✗</span> ${esc(fmtFireStepStatus(s) || "失敗")}${!members && s.detail ? "：" + esc(s.detail) : ""}`;
        if (members && detRaw) det = `<div class="detail">明細：${esc(detRaw)}</div>`;
      } else {
        st = `<span class="tf-mark-skip">⊘</span> ${esc(fmtFireStepStatus(s) || "跳過")}${s.detail ? "（" + esc(s.detail) + "）" : ""}`;
      }
      if (f.delay && f.delay.index === j && running) {
        const rem = fireDelayRemainSec(f.delay, f.anchorLocal, Date.now());
        det += `<div class="detail"><span class="tf-mark-run tf-spin">⟳</span> 延遲等待——剩餘 <span data-tfdelay-sec>${rem != null ? rem.toFixed(1) : "?"}</span> 秒／共 ${esc(String(f.delay.total))} 秒</div>`;
      }
      body += `<div class="tf-step"><span class="no">#${j + 1}</span><span class="what">${what}</span><span class="st">${st}</span>${det}</div>`;
    });
    if (!(f.actions || []).length && f.status !== "error") {
      body += `<div class="tf-kv"><span class="k"></span><span class="muted">（這條規則沒有動作——實測立即完成，未驅動任何設備）</span></div>`;
    }
    const foot = running ? "" : `<div class="tf-foot">
      <span>${f.status === "error" ? "實測終止・未寫入紀錄" : `用時 ${el.toFixed(1)} 秒・未寫入紀錄・不影響正式觸發`}</span>
      <span class="sp"></span>
      <button class="btn sec" data-act="tf-fire-again" data-rule="${esc(f.ruleId)}">重新實測</button>
    </div>`;
    return `<div class="tf-h">
        <span class="t">實測結果・真實執行</span>
        ${badge}
        <span class="sp"></span>
        <span class="ts" data-tfelapsed>用時 ${el.toFixed(1)} 秒</span>
        <button class="tf-x" data-act="tf-fire-close" title="關閉">✕</button>
      </div>
      <div class="tf-body">${body}</div>
      ${foot}`;
  }

  /** 測試 — single-rule dry-run through the engine's EXISTING rules_test
   *  WS (zero new engine surface). Sends the SAVED group when it has an
   *  id, so the verdict carries the real gate context (real auto_master,
   *  real shadowing from competing rules); falls back to the single-rule
   *  array for a not-yet-saved group. hits carry matched rules only —
   *  a miss is an empty array, rendered honestly, not as an error. */
  async _tfDryTest(ruleId) {
    const entryId = this._entryId;
    const found = this._tfFindRule(ruleId);
    if (!entryId || !this._hass || !found) return;
    const { g, r } = found;
    if (ruleDirtyJson(r, this._ruleBaselines[r.id || ""]) || this._tfGroupDirty(g)) {
      this._notice = "請先儲存再測試——只測已儲存規則";
      this._render();
      return;
    }
    try {
      const msg = { type: D + "rules_test", entry_id: entryId };
      if (g.id) msg.group_id = g.id;
      else msg.rules = [ruleToSave(r)];
      const res = await this._hass.connection.sendMessagePromise(msg);
      const hits = res.hits || [];
      const hit = hits.find((h) => h.rule_id === r.id) || null;
      this._dryPanel = { ruleId: r.id, hit, levels: res.levels || {}, at: Date.now() };
      this._notice = "";
    } catch (e) {
      this._notice = "測試失敗：" + ((e && e.message) || String(e));
    }
    this._render();
  }

  /** 實測 — open the confirm dialog. The confirm button IS the
   *  authorization (decision: explicit second confirmation); no
   *  weather/door context rides along (decision ①). */
  _tfFireAsk(ruleId) {
    const found = this._tfFindRule(ruleId);
    if (!found) return;
    const { g, r } = found;
    if (ruleDirtyJson(r, this._ruleBaselines[r.id || ""]) || this._tfGroupDirty(g)) {
      this._notice = "請先儲存再實測——只測已儲存規則";
      this._render();
      return;
    }
    this._fireModalClose();
    const acts = (ruleToSave(r).actions || []);
    const lbl = (id) => this._entLabelPlain(id);
    const eg = (gid) => this._egName(gid);
    const items = acts.length
      ? acts.map((a, j) => `<li class="tf-code">#${j + 1} ${esc(fireActionWhat(a, lbl, eg))}</li>`).join("")
      : `<li class="muted">（這條規則沒有動作——實測不會驅動任何設備）</li>`;
    const el = document.createElement("div");
    el.className = "tfm-backdrop";
    el.innerHTML = `<div class="tfm" role="dialog" aria-modal="true" aria-label="實測確認">
      <div class="tfm-h">⚡ 實測確認</div>
      <div class="tfm-b">
        <div class="warn-line">這將真實執行「${esc(r.name || "（未命名）")}」的以下動作——設備會實際動作，無法撤回：</div>
        <ul>${items}</ul>
        ${r.enabled === false ? `<div class="note">⚠ 這條規則目前停用——實測仍會真實執行上方動作。</div>` : ""}
        <div class="note">測試對象＝已儲存版本（未儲存變更會先擋下）。結果顯示於瞬時面板：不寫入紀錄、不發引擎事件、不影響 episode／cooldown 與正式觸發（上方列出的動作會真實執行）。</div>
      </div>
      <div class="tfm-f">
        <button class="btn sec" data-tfm="cancel">取消</button>
        <button class="btn amber" data-tfm="go">真實執行</button>
      </div>
    </div>`;
    this.shadowRoot.appendChild(el);
    this._fireModal = { ruleId: r.id, el };
    el.addEventListener("click", (ev) => {
      if (ev.target === el) { this._fireModalClose(); return; }
      const btn = ev.target.closest ? ev.target.closest("[data-tfm]") : null;
      if (!btn) return;
      if (btn.getAttribute("data-tfm") === "cancel") this._fireModalClose();
      else { this._fireModalClose(); this._tfFireStart(r.id); }
    });
    this._fireModalEsc = (ev) => { if (ev.key === "Escape") this._fireModalClose(); };
    document.addEventListener("keydown", this._fireModalEsc);
    // Focus the SAFE button — Enter must never fire the destructive one.
    const cancel = el.querySelector('[data-tfm="cancel"]');
    if (cancel) cancel.focus();
  }

  _fireModalClose() {
    if (this._fireModalEsc) {
      document.removeEventListener("keydown", this._fireModalEsc);
      this._fireModalEsc = null;
    }
    if (this._fireModal) {
      this._fireModal.el.remove();
      this._fireModal = null;
    }
  }

  /** 實測 — dispatch one-shot through rule_test_fire, then poll. The
   *  engine resolves the rule from storage (decision ③) and forces the
   *  gates open; bookkeeping is fully isolated engine-side. */
  async _tfFireStart(ruleId) {
    const entryId = this._entryId;
    const found = this._tfFindRule(ruleId);
    if (!entryId || !this._hass || !found) {
      this._notice = "規則已不存在，請重新載入";
      this._render();
      return;
    }
    const { g, r } = found;
    if (ruleDirtyJson(r, this._ruleBaselines[r.id || ""]) || this._tfGroupDirty(g)) {
      this._notice = "請先儲存再實測——只測已儲存規則";
      this._render();
      return;
    }
    this._fireStopTimers();
    const f = {
      entryId,
      ruleId: r.id,
      // Skeleton: the SAVED action list at dispatch time.
      actions: (ruleToSave(r).actions || []).slice(),
      testId: null,
      status: "starting",
      started: null,
      finished: null,
      error: null,
      matchedNow: null,
      steps: [],
      delay: null,
      anchorNow: null,   // engine clock sample (v0.8.1+ sends `now`)
      anchorLocal: 0,    // local ms of that sample
      localStart: Date.now(), // pre-v0.8.1 fallback clock
    };
    this._fire = f;
    this._render();
    try {
      const res = await this._hass.connection.sendMessagePromise({
        type: D + "rule_test_fire",
        entry_id: entryId,
        card_version: CARD_VERSION,
        rule_id: r.id,
      });
      if (this._fire !== f) return; // closed/replaced while in flight
      f.testId = res.test_id;
      f.status = res.status || "running";
      f.started = res.started;
      f.matchedNow = res.matched_now;
      f.steps = res.actions || [];
      f.delay = res.delay || null;
      if (res.now != null) { f.anchorNow = res.now; f.anchorLocal = Date.now(); }
      this._fireStartTimers(f);
      this._render();
    } catch (e) {
      if (this._fire !== f) return;
      this._fire = null;
      if (e && e.code === "rule_not_found") {
        this._notice = "規則已不存在，請重新載入";
      } else {
        this._notice = "實測啟動失敗：" + ((e && e.message) || String(e));
      }
      this._render();
    }
  }

  _fireStartTimers(f) {
    this._fireStopTimers();
    f.pollTimer = setInterval(() => this._tfFirePoll(), 700);
    f.elapsedTimer = setInterval(() => this._tfFireTick(), 100);
  }

  _fireStopTimers() {
    const f = this._fire;
    if (!f) return;
    if (f.pollTimer) { clearInterval(f.pollTimer); f.pollTimer = null; }
    if (f.elapsedTimer) { clearInterval(f.elapsedTimer); f.elapsedTimer = null; }
  }

  /** Poll one test fire's live step feed. Transient WS errors keep the
   *  last known state (retry next tick); a vanished test_id (engine
   *  restart / eviction) ends the session with an honest notice. */
  async _tfFirePoll() {
    const f = this._fire;
    if (!f || !f.testId || !this._hass) return;
    let res;
    try {
      res = await this._hass.connection.sendMessagePromise({
        type: D + "rule_test_fire_status",
        entry_id: f.entryId,
        test_id: f.testId,
      });
    } catch (e) {
      if (this._fire !== f) return;
      if (e && e.code === "not_found") {
        this._fireStopTimers();
        this._fire = null;
        this._notice = "實測記錄已不存在（引擎可能已重啟）——請重新實測";
        this._render();
      }
      return;
    }
    if (this._fire !== f) return;
    f.status = res.status;
    f.started = res.started;
    f.finished = res.finished;
    f.error = res.error;
    f.matchedNow = res.matched_now;
    f.steps = res.actions || [];
    f.delay = res.delay || null;
    if (res.now != null) { f.anchorNow = res.now; f.anchorLocal = Date.now(); }
    if (res.status !== "running") this._fireStopTimers();
    this._tfFirePatchDom();
  }

  /** 100ms tick — elapsed clock + delay countdown, textContent only
   *  (the 700ms poll patches the panel body; this never re-renders). */
  _tfFireTick() {
    const f = this._fire;
    if (!f || !this._el) return;
    const el = this._el.querySelector("[data-tfelapsed]");
    if (el) el.textContent = `用時 ${this._fireElapsed(f).toFixed(1)} 秒`;
    const dsec = this._el.querySelector("[data-tfdelay-sec]");
    if (dsec && f.delay) {
      const rem = fireDelayRemainSec(f.delay, f.anchorLocal, Date.now());
      dsec.textContent = rem != null ? rem.toFixed(1) : "?";
    }
  }

  /** Targeted panel patch while polling — no full re-render (the v0.9.3
   *  flicker lesson). Buttons inside are re-created but delegation on
   *  .rc keeps them live. */
  _tfFirePatchDom() {
    if (!this._el) return;
    const f = this._fire;
    const panel = this._el.querySelector("[data-tfpanel-fire]");
    if (!panel || !f) return;
    panel.innerHTML = this._tfFirePanelInner(f);
  }

  /** 用時 — engine-clock anchored (the .223 host clock has been
   *  observed minutes off, so a skewed browser clock must not lie):
   *  finished ? finished−started : anchor extrapolation. Pre-v0.8.1
   *  engines don't send `now` — fall back to the local clock from
   *  dispatch (honest degradation, documented). */
  _fireElapsed(f) {
    if (f.anchorNow != null) {
      return fireElapsedSec(f.started, f.finished, f.anchorNow, f.anchorLocal, Date.now());
    }
    if (f.finished != null && f.started != null) {
      return Math.max(0, Number(f.finished) - Number(f.started));
    }
    return f.localStart != null
      ? Math.max(0, (Date.now() - f.localStart) / 1000) : 0;
  }

  async _toggleActuation() {
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    const target = !this._actuation;
    try {
      // Options flow: creation body is {handler: <entry_id>} (HA quirk) and
      // progress posts to options/flow/{flow_id}; existing options merge in
      // (config_entries/get may omit them — the flow schema defaults hold).
      const flow = await this._hass.callApi(
        "post", "config/config_entries/options/flow", { handler: entryId });
      await this._hass.callApi(
        "post", "config/config_entries/options/flow/" + flow.flow_id,
        { actuation_enabled: target });
      this._notice = target
        ? "驅動開關已開啟（控制軌可驅動；研判軌本來就會記錄）。"
        : "驅動開關已關閉（回到純判斷模式）。";
    } catch (e) {
      this._notice = "開關切換失敗：" + ((e && e.message) || String(e));
    }
    this._loadState();
  }

  // Demand arm/disarm (M2-E): the WS ack is a REQUEST receipt (queued) —
  // the flip runs in the executor's serialized task, so the demand slice is
  // refreshed after a short settle. A full _loadState would drop staged
  // edits, so only demands_list is re-fetched here.
  async _demandRearm(target, armed) {
    const entryId = this._entryId;
    if (!entryId || !this._hass || !target) return;
    try {
      await this._hass.connection.sendMessagePromise({
        type: D + "demand_rearm", entry_id: entryId, target, armed,
        card_version: CARD_VERSION,
      });
    } catch (e) {
      this._notice = "武裝／解除武裝失敗：" + ((e && e.message) || String(e));
      this._render();
      return;
    }
    await new Promise((r) => setTimeout(r, 600));
    try {
      const d = await this._hass.connection.sendMessagePromise({
        type: D + "demands_list", entry_id: entryId,
      });
      this._demands = d.demands || [];
    } catch (e) {
      this._notice = "刷新失敗：" + ((e && e.message) || String(e));
    }
    this._notice = armed
      ? `共用需求 ${target} 已武裝——聚合恢復（成員持守時重新宣告 ON）。`
      : `共用需求 ${target} 已解除武裝——執行恰好結束一次、不會自動重新啟用。`;
    this._render();
  }

  // Adopted (rollup-causal) threshold: value writes go through the rc
  // number entity itself — the engine refuses direct writes (options stay
  // the single source, server-side clamp).
  async _saveAdoptedValue(i, value) {
    const t = this._staged.thresholds[i];
    if (!t || !t.entity_id || !this._hass) return;
    let v = Number(value);
    if (Number.isNaN(v)) return;
    if (t.min != null && t.max != null) v = Math.max(t.min, Math.min(t.max, v));
    try {
      await this._hass.callApi("post", "services/number/set_value", {
        entity_id: t.entity_id, value: v,
      });
      this._notice = `收編門檻已更新：${t.name} = ${v}${t.unit || ""}（透過其 number entity）`;
    } catch (e) {
      this._notice = "收編門檻寫入失敗：" + ((e && e.message) || String(e));
    }
    this._loadState();
  }

  // -------------------------------------------------------------------- drag
  _onDragStart(gi, index, ev) {
    // v0.18.0: a locked group's rules can't start a drag.
    const srcG = this._staged.groups[gi];
    if (srcG && srcG.locked) { ev.preventDefault(); return; }
    this._dragGroup = gi;
    this._dragFrom = index;
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
  }
  _onDragOver(gi, index, ev) {
    ev.preventDefault();
    if (this._dragOverGroup === gi && this._dragOver === index) return;
    this._dragOverGroup = gi;
    this._dragOver = index;
    // In-place indicator ONLY — a full _render() here destroys the node being
    // dragged and Chrome cancels the drag (drop never fires; user report
    // v0.5.1). The indicator class is cleared on drop/dragend. v0.14.0: the
    // indicator works across groups too — toggle the exact target row and
    // clear every other row's class.
    this._el.querySelectorAll('[data-act="rule-head"]').forEach((tr) => {
      tr.classList.toggle("drag-over",
        Number(tr.getAttribute("data-gi")) === gi && Number(tr.getAttribute("data-i")) === index);
    });
  }
  _onDrop(gi, index, ev) {
    ev.preventDefault();
    // v0.18.0: refuse drops into (or out of) a locked group.
    const tgtG = this._staged.groups[gi];
    const srcG = this._dragGroup != null ? this._staged.groups[this._dragGroup] : null;
    if ((tgtG && tgtG.locked) || (srcG && srcG.locked)) {
      this._notice = "該群組已鎖定——無法移入或移出規則";
      this._resetDrag();
      this._render();
      return;
    }
    const fromGi = this._dragGroup;
    const from = this._dragFrom;
    if (fromGi != null && from != null) {
      if (fromGi === gi) {
        if (from !== index) {
          const g = this._staged.groups[gi];
          g.rules = moveItem(g.rules, from, index);
          this._markDirty();
        }
      } else {
        // v0.14.0 cross-group move: re-parent the rule into the target
        // group — it inherits that group's 自動控制／啟用 scope (group-level
        // settings). The rule object moves verbatim: its id (episode and
        // fire-history identity) is kept. _markDirty re-renders, so the row
        // lands visually right away.
        const groups = moveRuleAcrossGroups(this._staged.groups, fromGi, from, gi, index);
        if (groups) {
          this._staged.groups = groups;
          const target = groups[gi];
          this._notice = `已將規則移至「${target.name || "未命名"}」群組（沿用該群組的自動控制設定）。`;
          this._markDirty();
        }
      }
    }
    this._resetDrag();
  }

  _resetDrag() {
    this._dragFrom = null;
    this._dragOver = null;
    this._dragGroup = null;
    this._dragOverGroup = null;
    this._el.querySelectorAll(".drag-over").forEach((tr) => tr.classList.remove("drag-over"));
    this._el.querySelectorAll(".ghead-over").forEach((tr) => tr.classList.remove("ghead-over"));
  }

  /** v0.14.1: shared "append to end of group gi" drop logic — used by the
   *  group header (g-head) and the empty-group placeholder row (rule-drop). */
  _dropAppendTo(gi) {
    const fromGi = this._dragGroup;
    const from = this._dragFrom;
    if (fromGi == null || from == null) return;
    const target = this._staged.groups[gi];
    if (!target) return;
    // v0.18.0: appending into a locked group is refused.
    if (target.locked) {
      this._notice = `「${target.name || "未命名"}」已鎖定——無法移入規則`;
      this._resetDrag();
      this._render();
      return;
    }
    if (fromGi === gi) {
      const g = this._staged.groups[gi];
      const last = (g.rules || []).length - 1;
      if (from !== last) {
        g.rules = moveItem(g.rules, from, last);
        this._ensureExpanded(gi); // v0.15.0: show where it landed
        this._markDirty();
      }
    } else {
      const groups = moveRuleAcrossGroups(
        this._staged.groups, fromGi, from, gi, (target.rules || []).length);
      if (groups) {
        this._staged.groups = groups;
        this._notice = `已將規則移至「${target.name || "未命名"}」群組末尾。`;
        this._ensureExpanded(gi); // v0.15.0: show where it landed
        this._markDirty();
      }
    }
  }

  /** v0.15.0: collapse key — persisted group ids when the group has one,
   *  otherwise a session-scoped _seq key (unsaved groups never persist). */
  _groupCollapseKey(g) {
    return g && g.id ? String(g.id) : "_seq:" + (g && g._seq);
  }

  _toggleCollapse(gi) {
    const g = this._staged.groups[gi];
    if (!g) return;
    const key = this._groupCollapseKey(g);
    if (this._collapsed.has(key)) this._collapsed.delete(key);
    else this._collapsed.add(key);
    this._persistCollapsed();
    // View-only state: plain re-render — never dirties the staged edits.
    this._render();
  }

  _persistCollapsed() {
    const ids = [];
    this._collapsed.forEach((k) => { if (!k.startsWith("_seq:")) ids.push(k); });
    try { localStorage.setItem(GROUP_COLLAPSE_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
  }

  /** v0.15.0: a drop into a collapsed group auto-expands it so the moved
   *  rule is visible where it landed. */
  _ensureExpanded(gi) {
    const g = this._staged.groups[gi];
    if (!g) return;
    const key = this._groupCollapseKey(g);
    if (this._collapsed.delete(key)) this._persistCollapsed();
  }

  // --------------------------------------------- condition moves (v0.17.0)
  // Drag & drop + button fallback for reordering / nesting conditions. Rows
  // carry data-path (node address) + data-condrow; the model's moveCondAt
  // enforces the guards (cycle, depth cap) the UI offers as targets.
  _condRuleOf(gi, ri) {
    const g = this._staged.groups[gi];
    return g ? g.rules[ri] : null;
  }
  _condMoveBtns(path, gi, ri) {
    const r = this._condRuleOf(gi, ri);
    const parent = r && r.conditions ? condParentAt(r.conditions, path) : null;
    const n = parent && Array.isArray(parent.children) ? parent.children.length : 0;
    const idx = path.length ? path[path.length - 1] : -1;
    const addr = `data-path="${path.join(".")}" data-gi="${gi}" data-i="${ri}"`;
    return `<button data-act="cond-up" ${addr} class="btn sec mini"${idx <= 0 ? " disabled" : ""} title="上移">↑</button>`
      + `<button data-act="cond-down" ${addr} class="btn sec mini"${idx >= n - 1 ? " disabled" : ""} title="下移">↓</button>`
      + `<button data-act="cond-move" ${addr} class="btn sec mini" title="移入群組／頂層（也可以直接拖曳）">→</button>`;
  }
  _condMovePanelIfOpen(gi, ri, path) {
    const m = this._condMoveMenu;
    if (!m || m.gi !== gi || m.ri !== ri || !_pathsEq(m.path, path)) return "";
    return this._renderCondMovePanel(gi, ri, m.path);
  }
  _renderCondMovePanel(gi, ri, fromPath) {
    const r = this._condRuleOf(gi, ri);
    if (!r || !r.conditions) return "";
    const root = r.conditions;
    const btns = [];
    if (canMoveCondTo(root, fromPath, [])) {
      btns.push(`<button data-act="cond-mv" data-path="" data-gi="${gi}" data-i="${ri}" class="btn sec mini">頂層</button>`);
    }
    const walk = (node, path) => {
      (node.children || []).forEach((ch, k) => {
        if (ch && Array.isArray(ch.children)) {
          const p = path.concat(k);
          if (canMoveCondTo(root, fromPath, p)) {
            btns.push(`<button data-act="cond-mv" data-path="${p.join(".")}" data-gi="${gi}" data-i="${ri}" class="btn sec mini">群組（${esc(LOGIC_LABELS[ch.logic] || ch.logic)}・${ch.children.length}條件）</button>`);
          }
          walk(ch, p);
        }
      });
    };
    walk(root, []);
    return `<div class="cond-mv-panel"><span class="muted">移入：</span>${btns.join("")}`
      + `<button data-act="cond-mv-cancel" data-gi="${gi}" data-i="${ri}" class="btn mini">取消</button></div>`;
  }
  _condWithinSubtree(tp, fp) {
    // tp inside fp's subtree (fp itself or a descendant)? fp is the shorter.
    return tp.length >= fp.length && fp.every((x, i) => x === tp[i]);
  }
  _clearCondDropMarks() {
    if (!this._el) return;
    this._el.querySelectorAll(".cond-drop").forEach((n) => n.classList.remove("cond-drop"));
    this._el.querySelectorAll(".cond-drop-root").forEach((n) => n.classList.remove("cond-drop-root"));
  }
  _resetCondDrag() {
    this._condDrag = null;
    if (!this._el) return;
    this._clearCondDropMarks();
    this._el.querySelectorAll(".dragging").forEach((n) => n.classList.remove("dragging"));
  }
  // v0.17.2: a row drag must never hijack a gesture that STARTS inside a form
  // control — user report: trying to select 下雨中 in a condition value field
  // dragged the whole row instead (v0.17.0 made rows draggable). Rule: mousedown
  // inside input/select/textarea/button/label disarms the row for that press;
  // row background / grip / summary text stay draggable. Re-evaluated on every
  // mousedown, so no reset-on-dragend is needed.
  _armRowDrag(node) {
    // v0.18.0: rules of a locked group are never draggable (no reorder).
    if (node.getAttribute("data-locked")) { node.draggable = false; return; }
    node.addEventListener("mousedown", (ev) => {
      const tgt = ev.target;
      const inField = !!(tgt && tgt.closest && tgt.closest("input,select,textarea,button,label"));
      node.draggable = !inField;
    });
  }

  _onCondDragStart(node, gi, ri, ev) {
    const t = ev.target;
    // Never start a row drag from an interactive control — selects/inputs/
    // buttons/pills keep their native click & focus behavior.
    if (t && t.closest && t.closest("input,select,button,textarea,.ep-pill,.seg")) {
      ev.preventDefault();
      return;
    }
    this._condDrag = { gi, ri, path: _parsePath(node.getAttribute("data-path")) };
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = "move";
      try { ev.dataTransfer.setData("text/plain", node.getAttribute("data-path") || ""); } catch { /* older browsers */ }
    }
    node.classList.add("dragging");
  }
  _onCondDragOver(node, gi, ri, ev) {
    ev.stopPropagation(); // rows shield the root drop area underneath them
    const d = this._condDrag;
    if (!d || d.gi !== gi || d.ri !== ri) return;
    const tp = _parsePath(node.getAttribute("data-path"));
    // Illegal target (own subtree): no indicator, no drop. Same discipline as
    // the rule-row drag (v0.5.1): indicators are class toggles, NEVER a
    // re-render — a re-render destroys the dragged node and Chrome cancels.
    if (this._condWithinSubtree(tp, d.path)) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    this._clearCondDropMarks();
    node.classList.add("cond-drop");
  }
  _onCondDropRow(node, gi, ri, ev) {
    ev.preventDefault();
    ev.stopPropagation();
    const d = this._condDrag;
    this._resetCondDrag();
    if (!d || d.gi !== gi || d.ri !== ri) return;
    const r = this._condRuleOf(gi, ri);
    if (!r || !r.conditions) return;
    const tp = _parsePath(node.getAttribute("data-path"));
    let ok = false;
    if (node.getAttribute("data-cndkind") === "group") {
      // Drop on a group row = move INTO it (append at end).
      const g = condAtPath(r.conditions, tp);
      if (g && Array.isArray(g.children)) {
        ok = moveCondAt(r.conditions, d.path, tp, g.children.length);
      }
    } else {
      // Drop on a leaf row = take that row's slot inside its parent
      // (moveItem convention, same as the rule-row drag).
      ok = moveCondAt(r.conditions, d.path, tp.slice(0, -1), tp[tp.length - 1]);
    }
    if (ok) this._markDirty();
  }
  _onCondRootDragOver(node, gi, ri, ev) {
    const d = this._condDrag;
    if (!d || d.gi !== gi || d.ri !== ri) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    this._clearCondDropMarks();
    node.classList.add("cond-drop-root");
  }
  _onCondRootDrop(node, gi, ri, ev) {
    ev.preventDefault();
    const d = this._condDrag;
    this._resetCondDrag();
    if (!d || d.gi !== gi || d.ri !== ri) return;
    const r = this._condRuleOf(gi, ri);
    if (!r || !r.conditions || !Array.isArray(r.conditions.children)) return;
    if (moveCondAt(r.conditions, d.path, [], r.conditions.children.length)) this._markDirty();
  }

  // ------------------------------------------------------------------ render
  _render() {
    this._closePicker();
    if (!this._el) return;
    this._entOpts = this._entDetailOpts();
    if (this._loading) {
      this._el.innerHTML = `<div class="rc"><h2>溫室規則引擎</h2><div class="muted">載入中…</div></div>`;
      return;
    }
    const entries = this._entries || [];
    if (!entries.length) {
      this._el.innerHTML = `<div class="rc"><h2>溫室規則引擎</h2><div class="muted">找不到 integration config entry——請先新增「UNiNUS Greenhouse Rule Engine」整合。</div></div>`;
      return;
    }
    const entryId = this._entryId;
    const parts = [];
    parts.push(`<div class="hd">`);
    parts.push(`<h2>溫室規則引擎</h2>`);
    if (entries.length > 1 || !this._config.entry_id) {
      parts.push(
        `<select data-act="pick-entry">` +
          entries
            .map(
              (e) =>
                `<option value="${esc(e.entry_id)}"${e.entry_id === entryId ? " selected" : ""}>${esc(e.title)}</option>`
            )
            .join("") +
          `</select>`
      );
    }
    parts.push(
      `<span class="chip ${this._actuation ? "on" : "ok"}">D5：${this._actuation ? "驅動中" : "純判斷"}</span>`,
      `<label class="ck" title="在 entity 名稱旁顯示 entity_id 附註（個人偏好，存於本瀏覽器）"><input type="checkbox" data-act="ent-detail-id"${this._entOpts && this._entOpts.id ? " checked" : ""}>ID 附註</label>`,
      `<label class="ck" title="在 entity 名稱旁顯示即時狀態徽章（個人偏好，存於本瀏覽器）"><input type="checkbox" data-act="ent-detail-state"${this._entOpts && this._entOpts.state ? " checked" : ""}>狀態徽章</label>`,
      `<label class="ck" title="自動儲存：編輯後靜置 3 秒自動儲存；規則編輯器開啟時延長為 30 秒、每次編輯重新計時；驗證錯誤時暫緩並顯示原因（個人偏好，存於本瀏覽器）"><input type="checkbox" data-act="autosave-toggle"${this._autoSaveEnabled() ? " checked" : ""}>自動儲存</label>`,
      `<span style="flex:1"></span>`,
      `<button data-act="toggle-d5" class="${this._actuation ? "warn" : "sec"}">${this._actuation ? "關閉驅動" : "開啟驅動"}</button>`,
      `<button data-act="reload" class="btn sec">重新載入</button>`,
      `<button data-act="save" class="btn">${this._dirty ? "儲存 ●" : "儲存"}</button>`,
      `</div>`
    );
    if (this._notice) {
      const okNotice = /^(已儲存|自動儲存|備份設定已儲存|已立即備份|已還原|已匯出|已匯入|收編門檻已更新|共用需求 .* 已(武裝|解除武裝))/;
      parts.push(`<div class="notice ${okNotice.test(this._notice) ? "ok" : "err"}">${esc(this._notice)}</div>`);
    }
    parts.push(this._renderValidationSummary());
    parts.push(this._renderStorageAlert());
    parts.push(`<div class="tabs">`);
    TABS.forEach(([key, label]) => {
      parts.push(
        `<button data-act="tab" data-tab="${key}" class="${this._tab === key ? "on" : ""}">${label}</button>`
      );
    });
    parts.push(`</div>`);
    if (this._tab === "overview") parts.push(this._renderOverview());
    else if (this._tab === "rules") parts.push(this._renderRulesTab());
    else if (this._tab === "thresholds") parts.push(this._renderThresholdsTab());
    else if (this._tab === "egroups") parts.push(this._renderEntityGroupsTab());
    else if (this._tab === "records") parts.push(this._renderRecordsTab());
    else if (this._tab === "data") parts.push(this._renderDataTab());
    else parts.push(this._renderAboutTab());
    parts.push(this._renderFooter());
    this._el.innerHTML = parts.join("");
    this._bind();
    this._syncGheadHeights();
    if (this._scrollTo) {
      const target = this._scrollTo;
      this._scrollTo = null;
      requestAnimationFrame(() => {
        // Threshold rows are indexed by the filtered (non-adopted) list.
        const filteredTi = target.ti !== undefined
          ? (this._staged.thresholds.filter((x) => !x.adopted).indexOf(this._staged.thresholds[target.ti]))
          : -1;
        const sel = target.ti !== undefined
          ? `[data-act="th-name"][data-i="${filteredTi}"]`
          : `[data-act="rule-head"][data-gi="${target.gi}"][data-i="${target.ri}"]`;
        this._el.querySelector(sel)?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    }
    if (this._refocus) {
      const sel = { q: '[data-act="q"]', sq: '[data-act="sq"]', recq: '[data-act="rec-q"]' }[this._refocus];
      const n = sel && this._el.querySelector(sel);
      if (n) {
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      }
      this._refocus = null;
    }
  }

  /** v0.15.3: sticky group headers — the table's sticky <th> row must sit
   *  below the group h3, which wraps at narrow widths (height not fixed).
   *  Measure each section's h3 and publish it as --ghead-h on the section. */
  _syncGheadHeights() {
    if (!this._el) return;
    this._el.querySelectorAll(".sec").forEach((sec) => {
      const h = sec.querySelector(":scope > h3");
      if (h) sec.style.setProperty("--ghead-h", `${h.offsetHeight}px`);
    });
  }

  _renderStorageAlert() {
    const h = this._storageHealth;
    if (!h || (!h.degraded && !(h.parse_issues || []).length)) return "";
    const issues = h.parse_issues || [];
    const summary = issues.length
      ? `引擎載入儲存檔時跳過 ${issues.length} 筆異常列（如下）——目前畫面可能不完整，且所有寫入已凍結以保護磁碟上的原始資料。`
      : "儲存檔載入失敗——引擎以空狀態啟動，所有寫入已凍結以保護磁碟上的原始資料。";
    const shown = issues.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join("");
    const more =
      issues.length > 3 ? `<li class="muted">…另有 ${issues.length - 3} 筆</li>` : "";
    return (
      `<div class="storage-alert">` +
      `<strong>⚠ 儲存載入異常（升級安全鏈）</strong>` +
      `<div>${summary}</div>` +
      (shown ? `<ul>${shown}${more}</ul>` : "") +
      (h.quarantine_path
        ? `<div class="muted">原始檔隔離副本：${esc(h.quarantine_path)}</div>`
        : "") +
      `<div class="muted">請管理員檢查並修復儲存檔後重啟 HA；或經 WS 指令 storage_reset（confirm: RESET-STORAGE）明確解凍——解凍後下次儲存將覆蓋舊檔。</div>` +
      `</div>`
    );
  }

  _renderValidationSummary() {
    if (!this._showValidation || !this._validation.length) return "";
    const groups = summarizeValidation(this._validation);
    const top = groups[0];
    const rows = groups.map((g) => {
      const first = g.examples[0];
      const where = g.examples.map((e) => e.text.split("：")[0]).join("、");
      const jump = first.ti !== undefined
        ? `<button data-act="goto-error" data-ti="${first.ti}" class="btn sec">跳到第一處</button>`
        : `<button data-act="goto-error" data-gi="${first.gi}" data-ri="${first.ri}" class="btn sec">跳到第一處</button>`;
      return `<div class="vrow"><span class="cnt">×${g.count}</span><span>${esc(g.reason)}</span><span class="muted">${esc(where)}${g.count > 2 ? " 等" : ""}</span>${jump}</div>`;
    }).join("");
    return `<details class="vsum"><summary>⚠ ${this._validation.length} 項待修正——最常見：${esc(top.reason)}（×${top.count}）</summary>${rows}</details>`;
  }

  _fmtFired(ts) {
    if (!ts) return "—";
    const d = new Date(ts * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  _fmtClock(ts) {
    // v0.26.0: delegates to the model twin so the records search haystack
    // and the 時間 column can never drift apart.
    return fmtClock(ts);
  }

  _fmtStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  // ------------------------------------------------- entity display resolver
  // Personal display options: localStorage (this browser) wins over the card
  // config site defaults; both default off = compact mode (friendly name
  // only, entity_id in the tooltip). Computed once per _render.
  _autoSaveEnabled() {
    let stored = null;
    try {
      const raw = localStorage.getItem(AUTO_SAVE_KEY);
      if (raw !== null) stored = JSON.parse(raw) === true;
    } catch { /* storage blocked (private mode etc.) */ }
    if (stored !== null) return stored;
    return !!(this._config && this._config.auto_save === true);
  }

  _entDetailOpts() {
    const cfg = this._config || {};
    let stored = null;
    try {
      const raw = localStorage.getItem(ENT_DETAIL_KEY);
      if (raw) stored = JSON.parse(raw);
    } catch { /* storage blocked (private mode etc.) */ }
    const pick = (k, cfgKey) =>
      stored && typeof stored === "object" && typeof stored[k] === "boolean"
        ? stored[k]
        : cfg[cfgKey] === true;
    return { id: pick("id", "entity_detail_id"), state: pick("state", "entity_detail_state") };
  }

  _setEntDetail(key, val) {
    const cur = this._entDetailOpts();
    const next = { id: cur.id, state: cur.state, [key]: !!val };
    try { localStorage.setItem(ENT_DETAIL_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    this._render();
  }

  /** Render one entity reference per the current display options: friendly
   *  name primary (entity_id in the tooltip), optional id annotation and
   *  live state badge as two independent toggles. A missing entity always
   *  renders as its id with a ⚠ marker — never blank. */
  _entLabel(entityId) {
    if (!entityId) return `<span class="audit">—</span>`;
    const p = entDetailParts(this._hass ? this._hass.states : {}, entityId, this._entOpts || {});
    if (p.missing) {
      return `<span class="ent-ref miss" title="${esc(p.id)}（entity 不存在）">⚠ ${esc(p.id)}</span>`;
    }
    let h = `<span class="ent-ref" title="${esc(p.id)}"><span class="ent-nm">${esc(p.name)}</span>`;
    if (p.showId) h += ` <span class="ent-id">${esc(p.id)}</span>`;
    if (p.showState) {
      const tone = entStateTone(p.state);
      h += ` <span class="ent-st${tone ? " " + tone : ""}">${esc(p.state)}${p.unit ? " " + esc(p.unit) : ""}</span>`;
    }
    return `${h}</span>`;
  }

  /** Plain-text variant of _entLabel for engine-formatted strings (dry-run
   *  lines): friendly name, or the id when missing — never blank. */
  _entLabelPlain(entityId) {
    if (!entityId) return "";
    const p = entDetailParts(this._hass ? this._hass.states : {}, entityId, this._entOpts || {});
    return p.missing ? `⚠ ${p.id}` : p.name;
  }

  /** v0.14.2: id→name lookup for threshold references — condition tokens,
   *  record snapshots and dry-run lines show the threshold's NAME (user
   *  report: raw ids confused); the raw id stays as fallback + tooltip. */
  _thrNames() {
    const out = {};
    const list = (this._staged && this._staged.thresholds) || [];
    for (const t of list) {
      if (t && t.id && t.name) out[t.id] = String(t.name);
    }
    return out;
  }

  _tgtHtml(t) {
    if (!t) return "?";
    if (t.source === "entity") return this._entLabel(t.entity);
    if (t.source === "threshold") {
      // v0.14.2: show the NAME (hover tooltip keeps the exact id); unknown
      // or dangling ids fall back to the id itself — never blank.
      // v0.14.3: 狀態徽章 on → append the threshold's current value in the
      // same ent-st badge style as sensors (adopted thresholds read through
      // their bound entity).
      const id = t.threshold_id || "";
      const list = (this._staged && this._staged.thresholds) || [];
      const th = list.find((x) => x && x.id === id) || null;
      const name = th && th.name ? String(th.name) : id;
      let badge = "";
      if (this._entOpts && this._entOpts.state && th) {
        const cur = thresholdCurrentValue(th, this._hass ? this._hass.states : null);
        if (cur) {
          badge = ` <span class="ent-st" title="門檻值現值">${esc(cur.value)}${cur.unit ? " " + esc(cur.unit) : ""}</span>`;
        }
      }
      return `門檻值 <span title="${esc(id)}">${esc(name || id || "?")}</span>${badge}`;
    }
    return esc(String(t.value === "" || t.value == null ? "?" : t.value));
  }

  _condTokens(r) {
    const node = (r.conditions) || { children: [] };
    return this._condJoin(node.children || [], node.logic);
  }

  // v0.11.0: recursive condition summary — nested groups render as
  // parenthesized inner chips (read-only in the form; JSON mode edits).
  _condJoin(children, logic) {
    const sep = ` <span class="and">${logic === "any" ? "OR" : "AND"}</span> `;
    return (children || []).map((c) => this._condToken(c)).join(sep);
  }

  _condToken(c) {
    if (Array.isArray(c.children)) {
      return `<span class="cond" title="巢狀群組（${c.logic === "any" ? "任一" : "全部"}）">（${this._condJoin(c.children, c.logic)}）</span>`;
    }
    if (c.kind === "band") {
      return `<span class="cond">${this._entLabel(c.sensor)} <span class="and">${esc(BAND_ZONE_LABELS[c.zone] || c.zone || "")}</span> <span class="thr">${this._tgtHtml(c.low)}～${this._tgtHtml(c.high)}</span></span>`;
    }
    if (c.kind === "state") {
      return `<span class="cond">${this._entLabel(c.sensor)} <span class="op">${c.op === "ne" ? "≠" : "="}</span> <span class="thr">${esc(c.value)}</span></span>`;
    }
    return `<span class="cond">${this._entLabel(c.sensor)} <span class="op">${esc(c.op)}</span> <span class="thr">${this._tgtHtml(c.target)}</span></span>`;
  }

  _badgeClass(kind) {
    if (["cover_open", "device_turn_on", "shared_demand_on"].includes(kind)) return "open";
    if (["cover_close", "device_turn_off", "shared_demand_off"].includes(kind)) return "close";
    if (["cover_stop", "device_toggle"].includes(kind)) return "stop";
    return "svc";
  }

  _egName(gid) {
    const g = (this._staged.entityGroups || []).find(
      (x) => String((x || {}).id || "") === String(gid || ""));
    if (!g) return `⚠ ${gid}`;
    const n = normalizeEntityGroup(g);
    return n.name || n.id;
  }

  /** gid → member entity_ids — the v0.21.0 domain guard expands group
   *  actions through this map (decision B: any bad member = error). */
  _egMembers() {
    const map = new Map();
    for (const g of this._staged.entityGroups || []) {
      const n = normalizeEntityGroup(g);
      if (n.id) map.set(n.id, n.members || []);
    }
    return map;
  }

  /** v0.22.0: state-value suggestions for the datalist on state/literal
   *  inputs — per-domain common states; input_select reads the entity's own
   *  options attribute (zero engine change). */
  _stateSuggestions(sensorId) {
    const dom = String(sensorId || "").split(".")[0];
    if (dom === "cover") return ["open", "closed", "opening", "closing"];
    if (dom === "switch" || dom === "input_boolean" || dom === "fan" || dom === "light") {
      return ["on", "off"];
    }
    if (dom === "input_select") {
      const opts = this._hass?.states?.[sensorId]?.attributes?.options;
      return Array.isArray(opts) ? opts.map(String) : [];
    }
    return [];
  }

  /** v0.23.0: attribute-name suggestions for the attribute condition's
   *  datalist — per-domain common numeric attributes (decision C). Free
   *  text stays possible; these only speed up the common cases. */
  _attrSuggestions(sensorId) {
    const dom = String(sensorId || "").split(".")[0];
    if (dom === "cover") return ["position", "current_position", "tilt", "current_tilt"];
    if (dom === "light") return ["brightness", "color_temp"];
    if (dom === "fan") return ["percentage"];
    return [];
  }

  /** v0.22.0: apply smartDefaultCondition to the condition at a picker
   *  address (sensor fields only) — structural change, caller re-renders. */
  _applySmartDefault(kind, gi, ri, addr, t) {
    if (kind !== "sensor") return;
    const g = this._staged.groups[gi];
    const r = g && g.rules[ri];
    if (!r) return;
    const c = typeof addr === "string"
      ? condAtPath(r.conditions, _parsePath(addr))
      : (r.conditions.children || [])[addr];
    if (!c) return;
    const sd = smartDefaultCondition(c);
    if (sd) Object.assign(c, sd);
  }

  _actBadges(r) {
    const acts = r.actions || [];
    if (!acts.length) return `<span class="audit">—</span>`;
    return acts
      .map((a) => {
        const lbl = BADGE_SHORT[a.kind] || a.kind;
        const recOnly =
          ACTUATION_KINDS.includes(a.kind) && !this._actuation
            ? `<span class="audit">僅記錄</span>`
            : ACTUATION_KINDS.includes(a.kind) && a.group
              ? `<span class="audit">▦ ${esc(this._egName(a.group))}</span>`
              : ACTUATION_KINDS.includes(a.kind) && a.target
                ? this._entLabel(a.target)
                : `<span class="audit">${esc(a.target || a.service || a.event_type || "")}</span>`;
        // v0.21.0 (decision C=V2): domain-color left edge — cover blue,
        // other actuation targets orange; group/non-actuation get no edge.
        // The tooltip always carries the full kind name (final confirm).
        const tip = `${ACTION_LABELS[a.kind] || a.kind}（${a.kind}）`;
        return `<span class="badge ${this._badgeClass(a.kind)}${this._badgeDomCls(a)}" title="${esc(tip)}">${esc(lbl)}</span>${recOnly}`;
      })
      .join(" ");
  }

  /** Domain left-edge class (v0.21.0 V2, kind-based per the approved
   *  mockup): cover kinds → dom-c (blue), device kinds → dom-s (orange) —
   *  a device_turn_on aimed at a cover still shows the orange edge, so the
   *  odd pairing stays visible at a glance (target-domain coloring would
   *  paint it blue and hide the problem). Group actions and non-actuation
   *  kinds get no edge (the ▦ name / unique text already identifies them). */
  _badgeDomCls(a) {
    if (a.group) return "";
    const k = String(a.kind || "");
    if (k.startsWith("cover_")) return " dom-c";
    if (k.startsWith("device_")) return " dom-s";
    return "";
  }

  // ------------------------------------------------------------------ 總覽
  _renderOverview() {
    let html = `<div class="fbar">
      <span class="muted">查詢：這個 entity 影響哪些群組</span>
      <span class="ep-wrap"><input data-act="sq" value="${esc(this._sensorQuery)}" placeholder="sensor.…／any entity"><button type="button" class="ep-btn" data-act="ep-open" data-kind="query" data-gi="-1" data-i="-1" data-j="-1" title="選擇 entity（可依名稱搜尋）">▾</button></span>
      <span class="count">${this._staged.groups.length} 個群組</span>
    </div>`;
    if (this._sensorQuery.trim()) {
      const hits = groupsReferencingSensor(this._staged.groups, this._sensorQuery);
      const viaRefs = sensorViaGroupRefs(
        this._staged.entityGroups || [], this._staged.groups, this._sensorQuery);
      if (!hits.length && !viaRefs.length) {
        html += `<div class="row muted">沒有群組.reference ${esc(this._sensorQuery)}</div>`;
      }
      if (hits.length) {
        html += `<div class="row muted">影響：${hits.map((g) => esc(g.name || g.id)).join("、")}</div>`;
      }
      for (const v of viaRefs) {
        html += `<div class="row muted">經群組「${esc(v.gname)}」：規則「${esc(v.ruleName)}」（${esc(v.rgroupName)}）以群組驅動，成員含 ${esc(this._sensorQuery)}</div>`;
      }
    }
    html += `<div class="ov-grid">`;
    this._staged.groups.forEach((g, gi) => {
      const matchedMap = g.matched || {};
      const matched = Object.values(matchedMap).filter(Boolean).length;
      const rt = g.runtime || {};
      let lastFired = null;
      let firedCount = 0;
      for (const row of Object.values(rt)) {
        if (row.last_fired && (!lastFired || row.last_fired > lastFired)) {
          lastFired = row.last_fired;
        }
        firedCount += Number(row.fired_count) || 0;
      }
      const faultId = this._faultEntities[g.id];
      const faultOn = faultId && this._hass &&
        this._hass.states[faultId] && this._hass.states[faultId].state === "on";
      html += `<div class="ov-card">
        <div class="ov-hd">
          <span class="nm">${esc(g.name || "（未命名）")}</span>
          <label class="sw" title="啟用"><input type="checkbox" data-act="g-enabled" data-gi="${gi}"${g.enabled ? " checked" : ""}><span class="tr"></span></label>
          <label class="sw" title="自動控制（auto_master）"><input type="checkbox" data-act="g-auto" data-gi="${gi}"${g.auto_master ? " checked" : ""}><span class="tr"></span></label>
        </div>
        <div class="kv">
          ${g.enabled ? "" : `<span class="badge stop">已停用</span>`}
          ${g.auto_master ? `<span class="badge lane-c">自動</span>` : `<span class="badge svc">手動（控制軌暫停）</span>`}
          ${faultOn ? `<span class="badge cut">故障</span>` : `<span class="badge open">正常</span>`}
        </div>
        <div class="kv">即時命中 ${matched}／${(g.rules || []).length} 條規則</div>
        <div class="kv">最近命中 ${this._fmtFired(lastFired)}・累計 ${firedCount} 次</div>
        <div class="kv muted">${this._actuation ? "D5 開——控制軌可驅動" : "D5 關——只研判＋記錄"}</div>
      </div>`;
    });
    html += `</div>`;
    if (this._demands.length) html += this._renderDemands();
    if (!this._staged.groups.length) {
      html += `<div class="row muted" style="margin-top:8px">尚無群組——到「規則鏈」按「＋ 新增群組」或用範本開始。</div>`;
    }
    return html;
  }

  // Shared-demand surface (M2-E aggregate): live OR-aggregate per demanded
  // target + explicit arm/disarm. A fresh demand starts DISARMED by design
  // (aggregation never auto-enables), so the arm button is the operator's
  // resume surface. Direct mutation — not staged config.
  _renderDemands() {
    let html = `<div class="sec" style="margin-top:10px"><h3>共用需求<span style="flex:1"></span><span class="muted">OR 聚合——武裝／解除武裝為明示操作（新需求預設未武裝）</span></h3>`;
    html += `<table class="ft"><thead><tr><th>目標</th><th>成員（持守）</th><th>聚合</th><th>武裝</th><th>閘門</th><th>操作</th></tr></thead><tbody>`;
    this._demands.forEach((d) => {
      const members = (d.members || [])
        .map((m) => {
          const nm = m.rule || m.rule_id || "?";
          return `<span class="badge ${m.matched ? "open" : "svc"}" title="${esc(nm)}">${esc(nm)}${m.matched ? "持守" : "釋放"}</span>`;
        })
        .join(" ") || `<span class="muted">無</span>`;
      const agg = d.demand_on
        ? `<span class="badge open">ON</span>`
        : `<span class="badge svc">OFF</span>`;
      const armTitle = d.suppressed_reported
        ? ` title="抑制已回報（未武裝期間曾有成員持守）"` : "";
      const arm = d.armed
        ? `<span class="badge lane-j"${armTitle}>已武裝</span>`
        : `<span class="badge stop"${armTitle}>未武裝</span>`;
      const gate = d.gated
        ? `<span class="badge cut" title="D5 關、群組停用或手動——聚合凍結">閘門</span>`
        : `<span class="muted">開啟</span>`;
      const btn = d.armed
        ? `<button data-act="demand-disarm" data-target="${esc(d.target)}" class="btn danger">解除武裝</button>`
        : `<button data-act="demand-arm" data-target="${esc(d.target)}" class="btn">武裝</button>`;
      html += `<tr><td>${this._entLabel(d.target)}</td><td>${members}</td><td>${agg}</td><td>${arm}</td><td>${gate}</td><td>${btn}</td></tr>`;
    });
    html += `</tbody></table></div>`;
    return html;
  }

  // ----------------------------------------------------------------- 規則鏈
  _renderRulesTab() {
    let html = `<div class="fbar">
      <button data-act="add-group" class="btn">＋ 新增群組</button>
      <span style="flex:1"></span>
      <input data-act="q" value="${esc(this._q)}" placeholder="-filter：規則／感測器／動作…">
      <select data-act="fstate">
        <option value="all"${this._fstate === "all" ? " selected" : ""}>全部狀態</option>
        <option value="on"${this._fstate === "on" ? " selected" : ""}>已啟用</option>
        <option value="off"${this._fstate === "off" ? " selected" : ""}>已停用</option>
      </select>
    </div>`;
    if (!this._staged.groups.length) {
      html += `<div class="row muted">尚無群組——按「＋ 新增群組」開始，或到「說明」頁用範本一鍵產生。</div>`;
      return html;
    }
    this._staged.groups.forEach((g, gi) => {
      html += this._renderGroupSection(g, gi);
    });
    if (this._testHits && this._testHits.length) {
      html += `<div class="sec"><h3>Dry-run 命中明細<span style="flex:1"></span><span class="muted">永不驅動——僅預覽</span></h3>`;
      this._testHits.forEach((h) => {
        html += `<div class="row">${esc(fmtHit(h, (id) => this._entLabelPlain(id), this._thrNames()))}</div>`;
      });
      html += `</div>`;
    }
    return html;
  }

  _renderGroupSection(g, gi) {
    const q = this._q.trim().toLowerCase();
    const list = (g.rules || []).filter((r) => {
      if (this._fstate === "on" && !r.enabled) return false;
      if (this._fstate === "off" && r.enabled) return false;
      if (!q) return true;
      const hay = [
        g.name, r.name,
        ...(r.conditions.children || []).map((c) =>
          `${c.sensor || ""} ${c.op || ""} ${JSON.stringify(c.target || c.low || c.high || c.value || "")}`),
        ...(r.actions || []).map((a) => `${a.kind} ${a.target} ${a.service} ${a.event_type}`),
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
    // v0.15.0: per-group fold — a collapsed group renders its header only.
    const ckey = this._groupCollapseKey(g);
    const collapsed = this._collapsed.has(ckey);
    // v0.18.3: group-delete confirmation — the first click arms this row's
    // 刪除群組 button (⚠ 確認刪除？) for a 5s window; only a second click
    // inside the window deletes (accidental-deletion guard, user request).
    const gDelArmed = this._gDelArmId === gi && Date.now() < this._gDelArmUntil;
    let html = `<div class="sec"><h3 data-act="g-head" data-gi="${gi}">
      <button type="button" class="g-collapse${collapsed ? " collapsed" : ""}" data-act="g-collapse" data-gi="${gi}" title="${collapsed ? "展開此群組" : "收合此群組"}" aria-expanded="${collapsed ? "false" : "true"}">${G_CHEVRON}</button>
      <input style="width:190px" data-act="g-name" data-gi="${gi}" value="${esc(g.name)}" placeholder="群組名稱"${g.locked ? ' disabled title="群組已鎖定"' : ""}>
      <label class="ck" title="${g.locked ? "群組已鎖定" : "啟用群組"}"><input type="checkbox" data-act="g-enabled" data-gi="${gi}"${g.enabled ? " checked" : ""}${g.locked ? " disabled" : ""}>啟用</label>
      <label class="ck" title="${g.locked ? "群組已鎖定" : "自動控制（manual＝控制軌暫停，研判軌仍記錄）"}"><input type="checkbox" data-act="g-auto" data-gi="${gi}"${g.auto_master ? " checked" : ""}${g.locked ? " disabled" : ""}>自動控制</label>
      <span class="chip">${(g.rules || []).length} 條規則</span>
      ${this._errsAt((e) => e.gi === gi) ? `<span class="chip" style="border-color:#8a2f2f;color:#ff9d9d">${this._validation.filter((e) => e.gi === gi).length} 項錯誤</span>` : ""}
      <span style="flex:1"></span>
      <select data-act="g-tpl"${g.locked ? " disabled" : ""}>${TEMPLATES.map((t) => `<option value="${t.key}"${this._tplKey === t.key ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>
      <button data-act="g-tpl-add" data-gi="${gi}" class="btn sec"${g.locked ? ' disabled title="群組已鎖定"' : ""}>插入範本</button>
      <button data-act="dry-run" data-gi="${gi}" class="btn sec">Dry-run</button>
      <button data-act="g-lock" data-gi="${gi}" class="btn${g.locked ? " lock-on" : " sec"}" title="${g.locked ? "解鎖群組——解鎖後可編輯、拖曳、新增、刪除" : "鎖定群組：所有設定固定，規則無法編輯、順序無法拖曳、無法新增刪除"}">${g.locked ? "🔒 已鎖定" : "🔓 鎖定"}</button>
      <button data-act="add-rule" data-gi="${gi}" class="btn"${g.locked ? ' disabled title="群組已鎖定"' : ""}>＋ 規則</button>
      <button data-act="g-del" data-gi="${gi}" class="btn danger${gDelArmed ? " armed" : ""}"${g.locked ? ' disabled title="群組已鎖定——先解鎖才能刪除"' : ""} title="${gDelArmed ? esc(`再按一次「⚠ 確認刪除？」才會刪除群組「${g.name || "未命名"}」`) : "刪除群組（兩段式確認：先按、再按確認）"}">${gDelArmed ? "⚠ 確認刪除？" : "刪除群組"}</button>
    </h3>`;
    if (!collapsed) {
    html += `<table class="ft"><thead><tr><th>#</th><th></th><th></th><th>規則</th><th>條件</th><th>觸發</th><th>動作</th><th>最近命中</th><th>計數</th><th></th></tr></thead><tbody>`;
    list.forEach((r) => {
      const i = (g.rules || []).indexOf(r);
      const open = this._openRule === r._seq;
      const hit = this._hitIds && this._hitIds.has(r.id);
      const rt = (g.runtime || {})[r.id] || {};
      const trig = r.trigger === "edge"
        ? `<span class="badge stop">${r.edge_direction === "falling" ? "↓下降" : "↑上升"}</span>`
        : `<span class="audit">水位</span>`;
      const dur = Number(r.duration_seconds) > 0
        ? ` <span class="audit">持續${esc(r.duration_seconds)}s</span>` : "";
      const mr = r.max_runtime_seconds
        ? ` <span class="audit">極限${esc(r.max_runtime_seconds)}s</span>` : "";
      const ruleErrs = this._errsAt((e) => e.gi === gi && e.ri === i);
      html += `<tr class="${hit ? "tr-hit " : ""}${r.enabled ? "" : "tr-off"}${ruleErrs ? " tr-invalid" : ""}" data-act="rule-head" data-gi="${gi}" data-i="${i}" draggable="${g.locked ? "false" : "true"}" data-locked="${g.locked ? "1" : ""}">
        <td class="audit">${i + 1}</td>
        <td class="grip">⠿</td>
        <td><label class="sw"><input type="checkbox" data-act="row-on" data-gi="${gi}" data-i="${i}"${r.enabled ? " checked" : ""}${g.locked ? " disabled" : ""}><span class="tr"></span></label></td>
        <td class="nm" data-act="row-open" data-gi="${gi}" data-i="${i}">${esc(r.name || "（未命名）")}${ruleErrs ? ` <span class="field-err">⚠ ${ruleErrs.length}</span>` : ""}</td>
        <td>${this._condTokens(r) || `<span class="audit">—</span>`}</td>
        <td>${trig}${dur}${mr} <span class="audit">${esc(r.cooldown)}s</span></td>
        <td>${this._actBadges(r)}</td>
        <td class="audit">${this._fmtFired(rt.last_fired)}</td>
        <td class="audit">${rt.fired_count || 0}</td>
        <td style="white-space:nowrap">${g.locked ? "" : `<button data-act="rule-add-after" data-gi="${gi}" data-i="${i}" class="btn sec" title="在此列下方插入新規則（自動打開編輯器）">＋</button> <button data-act="rule-dup" data-gi="${gi}" data-i="${i}" class="btn sec" title="複製為新規則並進入編輯（儲存時擋下完全相同）">複製</button> <button data-act="rule-del" data-gi="${gi}" data-i="${i}" class="btn danger">刪除</button>`}</td>
      </tr>`;
      if (open) {
        html += `<tr class="detail"><td colspan="10">${this._renderRuleEditor(g, gi, r, i)}</td></tr>`;
      }
    });
    if (!list.length) {
      // v0.14.1: the placeholder row is a drop target — in v0.14.0 the only
      // surface for an empty group was the h3 header, and users naturally
      // aim at the group body (user report: 無法拖入).
      html += `<tr class="drop-zone" data-act="rule-drop" data-gi="${gi}"><td colspan="10" class="muted" style="padding:10px">尚無符合的規則——按「＋ 規則」開始、調整篩選，或拖曳規則列到此附加到末尾。</td></tr>`;
    }
    html += `</tbody></table>`;
    }
    html += `</div>`;
    return html;
  }

  // v0.10.0: form/JSON mode segment — UI-only state on the rule row
  // (_jsonMode/_jsonText/_jsonError are never saved: ruleToSave drops them).
  _ruleModeSeg(active, gi, ri) {
    const btn = (mode, label) =>
      `<button type="button" class="seg-b${active === mode ? " on" : ""}" data-act="r-jsonmode" data-mode="${mode}" data-gi="${gi}" data-i="${ri}">${label}</button>`;
    return btn("form", "表單") + btn("json", "JSON");
  }

  // v0.10.0: JSON editing mode — the rule's save payload as editable JSON.
  // Valid text applies to the staged rule on every keystroke (last valid
  // wins); invalid text shows an inline error and leaves the rule untouched.
  _renderRuleJsonEditor(g, gi, r, ri) {
    let html = `<div class="sub">`;
    html += `<div class="row" style="align-items:center">
      <span class="seg" title="編輯模式：表單或 JSON——JSON 內容有效時即時套用；儲存仍經伺服器驗證">${this._ruleModeSeg("json", gi, ri)}</span>
      <span class="muted">直接編輯規則 JSON——有效時即時套用，無效時保留上一次有效內容</span>
      <span style="flex:1"></span>
      ${this._tfBtnsHtml(g, r)}
      <button data-act="r-json-reload" data-gi="${gi}" data-i="${ri}" class="btn sec" title="放棄 JSON 編輯，重新載入目前規則內容">重載目前規則</button>
    </div>`;
    html += `<div class="row" style="display:block">
      <textarea class="json-area" data-act="r-json" data-gi="${gi}" data-i="${ri}" spellcheck="false" autocomplete="off">${esc(r._jsonText || "")}</textarea>
      <span class="field-err" data-jerr${r._jsonError ? "" : " style=\"display:none\""}>⚠ ${esc(r._jsonError || "")}</span>
    </div>`;
    // v0.20.0: transient 測試/實測 panels anchor inside the editor (both
    // modes) — keyed by rule id, in-memory only (decisions ②③).
    html += this._tfPanelsHtml(g, gi, r, ri);
    html += `</div>`;
    return html;
  }

  // v0.16.0: recursive condition-node renderer — nested groups are fully
  // form-editable (leaf rows + per-group logic toggle + ＋條件/＋群組/刪除群組).
  // path = child-index array; every field carries data-path so handlers
  // resolve the exact node (flat action fields keep data-j, unchanged).
  _renderCondNode(c, gi, ri, path, thOpts) {
    const pStr = path.join(".");
    if (Array.isArray(c.children)) {
      const errs = this._errsAt((e) => e.gi === gi && e.ri === ri && _pathsEq(e.ciPath, path));
      const indent = path.length * 16;
      let html = `<div class="row${errs ? " invalid" : ""}" draggable="true" data-condrow data-cndkind="group" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" style="margin-left:${indent}px;border-left:2px solid var(--divider-color);padding-left:10px">
        <span class="muted">群組</span>
        <select data-act="c-logic" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" title="群組邏輯：全部＝AND・任一＝OR">
          <option value="all"${c.logic !== "any" ? " selected" : ""}>${esc(LOGIC_LABELS.all)}</option>
          <option value="any"${c.logic === "any" ? " selected" : ""}>${esc(LOGIC_LABELS.any)}</option>
        </select>
        <span class="audit">${(c.children || []).length} 條件</span>
        ${this._errHint(errs)}
        <span style="flex:1"></span>
        <button data-act="c-add" data-kind="compare" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn sec">＋比較</button>
        <button data-act="c-add" data-kind="band" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn sec">＋區間</button>
        <button data-act="c-add" data-kind="state" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn sec">＋狀態</button>
        <button data-act="c-add" data-kind="attribute" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn sec">＋屬性</button>
        ${path.length < 7 ? `<button data-act="c-add-group" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn sec" title="在此群組內再插入一個子群組（群組深度上限 7 層）">＋群組</button>` : ""}
        ${this._condMoveBtns(path, gi, ri)}
        <button data-act="c-del" data-path="${pStr}" data-gi="${gi}" data-i="${ri}" class="btn danger" title="刪除整個群組">刪除群組</button>
      </div>`;
      html += this._condMovePanelIfOpen(gi, ri, path);
      (c.children || []).forEach((ch, k) => {
        html += this._renderCondNode(ch, gi, ri, path.concat(k), thOpts);
      });
      return html;
    }
    const errs = this._errsAt((e) => e.gi === gi && e.ri === ri && _pathsEq(e.ciPath, path));
    const indent = (path.length - 1) * 16;
    const addr = `data-path="${pStr}" data-gi="${gi}" data-i="${ri}"`;
    let html = `<div class="row${errs ? " invalid" : ""}" draggable="true" data-condrow data-cndkind="leaf" data-path="${pStr}" data-gi="${gi}" data-i="${ri}"${indent ? ` style="margin-left:${indent}px"` : ""}>
      <select data-act="c-kind" ${addr}>${CONDITION_KINDS.map((k) => `<option value="${k}"${c.kind === k ? " selected" : ""}>${esc(CONDITION_LABELS[k] || k)}</option>`).join("")}</select>
      <span class="muted">感測器</span>
      ${this._entField("sensor", gi, ri, pStr, "", c.sensor, "點擊選擇感測器…")}`;
    if (c.kind === "band") {
      html += `<select data-act="c-zone" ${addr}>${BAND_ZONES.map((z) => `<option value="${z}"${c.zone === z ? " selected" : ""}>${esc(BAND_ZONE_LABELS[z] || z)}</option>`).join("")}</select>`;
      html += this._targetEditor("low", c.low, gi, ri, pStr, thOpts, c.sensor);
      html += this._targetEditor("high", c.high, gi, ri, pStr, thOpts, c.sensor);
    } else if (c.kind === "state") {
      html += `<select data-act="c-op" ${addr}>${STATE_OPS.map((o) => `<option value="${o}"${c.op === o ? " selected" : ""}>${o === "eq" ? "等於 =" : "不等於 ≠"}</option>`).join("")}</select>`;
      // v0.22.0: state-value suggestions (datalist) per the sensor's domain.
      const stSugg = this._stateSuggestions(c.sensor);
      const stDlId = `dl-st-${gi}-${ri}-${String(pStr).replace(/\./g, "_")}`;
      html += `<input class="txt" data-act="c-val" ${addr} value="${esc(c.value)}" placeholder="狀態值（字串）"${stSugg.length ? ` list="${stDlId}"` : ""}>`;
      if (stSugg.length) {
        html += `<datalist id="${stDlId}">${stSugg.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
      }
    } else if (c.kind === "attribute") {
      // v0.23.0: numeric-attribute condition (engine v0.9.0) — attribute
      // name with per-domain suggestions, numeric ops, threshold/literal
      // target only (decision B: no entity targets).
      html += `<span class="muted">屬性</span>`;
      const atSugg = this._attrSuggestions(c.sensor);
      const atDlId = `dl-at-${gi}-${ri}-${String(pStr).replace(/\./g, "_")}`;
      html += `<input class="txt" data-act="c-attr" ${addr} value="${esc(c.attr || "")}" placeholder="屬性名（如 position）"${atSugg.length ? ` list="${atDlId}"` : ""}>`;
      if (atSugg.length) {
        html += `<datalist id="${atDlId}">${atSugg.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
      }
      html += `<select data-act="c-op" ${addr}>${OPS.map((o) => `<option value="${o}"${c.op === o ? " selected" : ""}>${esc(OP_LABELS[o])}</option>`).join("")}</select>`;
      html += this._targetEditor("target", c.target, gi, ri, pStr, thOpts, c.sensor, true);
    } else {
      html += `<select data-act="c-op" ${addr}>${OPS.map((o) => `<option value="${o}"${c.op === o ? " selected" : ""}>${esc(OP_LABELS[o])}</option>`).join("")}</select>`;
      html += this._targetEditor("target", c.target, gi, ri, pStr, thOpts, c.sensor);
    }
    html += `${this._condMoveBtns(path, gi, ri)}<button data-act="c-del" ${addr} class="btn danger">刪除</button>${this._condLiveHint(c)}${this._errHint(errs)}</div>`;
    html += this._condMovePanelIfOpen(gi, ri, path);
    return html;
  }

  _renderRuleEditor(g, gi, r, ri) {
    if (r._jsonMode) return this._renderRuleJsonEditor(g, gi, r, ri);
    const thOpts = thresholdSelectOptions(
      this._staged.thresholds.filter((t) => !t.adopted));
    let html = `<div class="sub">`;
    // v0.10.0: mode segment row (form mode is the default).
    html += `<div class="row" style="align-items:center">
      <span class="seg" title="編輯模式：表單或 JSON——JSON 內容有效時即時套用；儲存仍經伺服器驗證">${this._ruleModeSeg("form", gi, ri)}</span>
      <span style="flex:1"></span>
      ${this._tfBtnsHtml(g, r)}
    </div>`;
    // --- rule header fields
    const headErrs = this._errsAt((e) => e.gi === gi && e.ri === ri && e.scope === "rule");
    html += `<div class="row${headErrs ? " invalid" : ""}">
      <input class="txt" data-act="r-name" data-gi="${gi}" data-i="${ri}" value="${esc(r.name)}" placeholder="規則名稱">
      <label class="ck"><input type="checkbox" data-act="r-enabled" data-gi="${gi}" data-i="${ri}"${r.enabled ? " checked" : ""}>啟用</label>
      <select data-act="r-trigger" data-gi="${gi}" data-i="${ri}">${TRIGGERS.map((t) => `<option value="${t}"${r.trigger === t ? " selected" : ""}>${esc(TRIGGER_LABELS[t] || t)}</option>`).join("")}</select>`;
    if (r.trigger === "edge") {
      html += `<select data-act="r-edge" data-gi="${gi}" data-i="${ri}">${EDGE_DIRECTIONS.map((d) => `<option value="${d}"${r.edge_direction === d ? " selected" : ""}>${d === "rising" ? "上升穿越" : "下降穿越"}</option>`).join("")}</select>`;
    }
    html += `<span class="muted">持續s</span><input class="num" type="number" min="0" data-act="r-duration" data-gi="${gi}" data-i="${ri}" value="${esc(r.duration_seconds)}" title="條件持續 N 秒才驅動（0＝立即）">
      <span class="muted">cooldown</span><input class="num" type="number" min="0" data-act="r-cooldown" data-gi="${gi}" data-i="${ri}" value="${esc(r.cooldown)}" title="動作最小間隔（秒）">
      <span class="muted">最大運轉s</span><input class="num" type="number" min="0" data-act="r-maxrt" data-gi="${gi}" data-i="${ri}" value="${r.max_runtime_seconds == null ? "" : esc(r.max_runtime_seconds)}" placeholder="無" title="目標持續運轉超過 N 秒且條件仍成立→截止（留空＝不追蹤）">
      <select data-act="r-sourceloss" data-gi="${gi}" data-i="${ri}">${SOURCE_LOSS_POLICIES.map((p) => `<option value="${p}"${r.source_loss === p ? " selected" : ""}>來源失效：${esc(SOURCE_LOSS_LABELS[p] || p)}</option>`).join("")}</select>
      ${this._errHint(headErrs)}
    </div>`;
    // --- conditions
    // v0.17.0: the whole condition section is one drop area — dropping on
    // empty space or the header moves a condition to the top level (append).
    const node = r.conditions || { logic: "all", children: [] };
    html += `<div class="cond-sec" data-condroot data-gi="${gi}" data-i="${ri}">`;
    html += `<div class="row">
      <h4 style="margin:0">條件</h4>
      <select data-act="c-logic" data-gi="${gi}" data-i="${ri}">
        <option value="all"${node.logic !== "any" ? " selected" : ""}>${esc(LOGIC_LABELS.all)}</option>
        <option value="any"${node.logic === "any" ? " selected" : ""}>${esc(LOGIC_LABELS.any)}</option>
      </select>
      <span style="flex:1"></span>
      <button data-act="c-add" data-kind="compare" data-gi="${gi}" data-i="${ri}" class="btn sec">＋比較</button>
      <button data-act="c-add" data-kind="band" data-gi="${gi}" data-i="${ri}" class="btn sec">＋區間</button>
      <button data-act="c-add" data-kind="state" data-gi="${gi}" data-i="${ri}" class="btn sec">＋狀態</button>
      <button data-act="c-add-group" data-gi="${gi}" data-i="${ri}" class="btn sec" title="插入一個群組（可含子條件；巢狀編輯）">＋群組</button>
    </div>`;
    // v0.16.0: recursive rendering — nested groups are fully form-editable.
    (node.children || []).forEach((c, k) => {
      html += this._renderCondNode(c, gi, ri, [k], thOpts);
    });
    html += `</div>`;
    // --- actions
    html += `<div class="row"><h4 style="margin:0">動作序列（依序執行）</h4><span style="flex:1"></span>
      <button data-act="a-add" data-gi="${gi}" data-i="${ri}" class="btn sec">＋ 動作</button></div>`;
    (r.actions || []).forEach((a, j) => {
      const actErrs = this._errsAt((e) => e.gi === gi && e.ri === ri && e.ai === j);
      html += `<div class="row${actErrs ? " invalid" : ""}">
        <span class="muted">#${j + 1}</span>
        <select data-act="a-kind" data-gi="${gi}" data-i="${ri}" data-j="${j}">${ACTION_KINDS.map((k) => `<option value="${k}"${a.kind === k ? " selected" : ""}>${esc(ACTION_LABELS[k] || k)}</option>`).join("")}</select>`;
      if (ACTUATION_KINDS.includes(a.kind)) {
        // _tmode is a UI-only field (never saved): the segment must be able
        // to show 群組 mode before a group is picked (field-proven v0.5.0 —
        // deriving the mode from a.group alone made 群組 mode unreachable).
        const useGroup = a._tmode ? a._tmode === "group" : !!String(a.group || "").trim();
        html += `<span class="seg" title="目標類型：單一 entity 或實體群組（互斥）">`
          + `<button type="button" class="seg-b${useGroup ? "" : " on"}" data-act="a-tmode" data-mode="entity" data-gi="${gi}" data-i="${ri}" data-j="${j}">實體</button>`
          + `<button type="button" class="seg-b${useGroup ? " on" : ""}" data-act="a-tmode" data-mode="group" data-gi="${gi}" data-i="${ri}" data-j="${j}">群組</button></span>`;
        if (useGroup) {
          html += this._egPill(a.group, gi, ri, j);
        } else {
          html += this._entField("act", gi, ri, j, "", a.target, "點擊選擇 cover／switch…");
        }
        if (a.kind === "cover_set_position") {
          html += `<span class="muted">位置</span><input class="num" type="number" min="0" max="100" data-act="a-pos" data-gi="${gi}" data-i="${ri}" data-j="${j}" value="${esc((a.data || {}).position ?? "")}">`;
        }
      } else if (a.kind === "service_call") {
        // v0.19.0: editable text + ▾ picker (ep-wrap, same pattern as the
        // sensor query field) — most services have no friendly name, so the
        // raw domain.name must stay directly visible and editable.
        html += `<span class="ep-wrap"><input class="txt svc-in" data-act="a-service" data-gi="${gi}" data-i="${ri}" data-j="${j}" value="${esc(a.service)}" placeholder="domain.name"><button type="button" class="ep-btn" data-act="ep-open" data-kind="svc" data-gi="${gi}" data-i="${ri}" data-j="${j}" title="選擇服務（可搜尋）">▾</button></span>`;
      } else if (a.kind === "fire_event") {
        html += `<input class="txt" data-act="a-event" data-gi="${gi}" data-i="${ri}" data-j="${j}" value="${esc(a.event_type)}" placeholder="event_type">`;
      }
      html += `<span class="muted">延遲s</span><input class="num" type="number" min="0" step="any" data-act="a-delay" data-gi="${gi}" data-i="${ri}" data-j="${j}" value="${esc(a.delay_after)}">
        <select data-act="a-ofail" data-gi="${gi}" data-i="${ri}" data-j="${j}">${ON_FAILURE_MODES.map((m) => `<option value="${m}"${a.on_failure === m ? " selected" : ""}>${esc(ON_FAILURE_LABELS[m] || m)}</option>`).join("")}</select>
        <button data-act="a-del" data-gi="${gi}" data-i="${ri}" data-j="${j}" class="btn danger">刪除</button>${this._errHint(actErrs)}`;
      if (a.kind === "service_call") {
        // v0.19.0: hint row (known-field + placeholder chips) above the
        // textarea; refreshed in place while typing (see the a-service case).
        html += `<div style="flex-basis:100%"><div data-svc-hints="${gi}:${ri}:${j}">${this._svcHintsHtml(a, gi, ri, j)}</div>
          <textarea class="txa" data-act="a-data" data-gi="${gi}" data-i="${ri}" data-j="${j}" placeholder="message={sensor} 現值 {value}">${esc(formatDataLines(a.data))}</textarea>
        </div>`;
      } else if (a.kind === "fire_event") {
        html += `<div style="flex-basis:100%">
          <span class="muted">資料（每行 key=value；可用佔位符 ${PLACEHOLDER_KEYS.map((k) => `{${k}}`).join(" ")}）</span>
          <textarea class="txa" data-act="a-data" data-gi="${gi}" data-i="${ri}" data-j="${j}" placeholder="message={sensor} 現值 {value}">${esc(formatDataLines(a.data))}</textarea>
        </div>`;
      }
      // v0.21.0: live kind↔target domain hint — the SAME pure function as
      // save validation (single source). The kind select and target picker
      // are structural (re-render) operations, so this updates live without
      // violating the focus-preserving-keystroke discipline.
      const mmLive = actionTargetMismatch(a, this._egMembers());
      if (mmLive) {
        html += `<div style="flex-basis:100%"><span class="field-err">⚠ ${esc(mmLive.text)}</span></div>`;
      }
      html += `</div>`;
    });
    if (!this._actuation) {
      html += `<div class="row muted">D5 關閉時：驅動類動作只記錄不執行（研判類動作——服務／事件——仍會執行）。</div>`;
    }
    // v0.20.0: transient 測試/實測 panels anchor inside the editor.
    html += this._tfPanelsHtml(g, gi, r, ri);
    html += `</div>`;
    return html;
  }

  _targetEditor(key, t, gi, ri, addr, thOpts, sensor, noEntity) {
    const tgt = t || { source: "threshold", threshold_id: "", entity: "", value: "" };
    const addrAttr = typeof addr === "string" ? `data-path="${addr}"` : `data-j="${addr}"`;
    let html = `<select data-act="c-src" data-t="${key}" data-gi="${gi}" data-i="${ri}" ${addrAttr}>
      <option value="threshold"${tgt.source === "threshold" ? " selected" : ""}>門檻值</option>
      ${noEntity ? "" : `<option value="entity"${tgt.source === "entity" ? " selected" : ""}>外部 entity</option>`}
      <option value="literal"${tgt.source === "literal" ? " selected" : ""}>固定值</option>
    </select>`;
    if (tgt.source === "threshold") {
      html += `<select data-act="c-th" data-t="${key}" data-gi="${gi}" data-i="${ri}" ${addrAttr}><option value="">（選門檻值）</option>${thOpts
        .map((o) => `<option value="${esc(o.value)}"${o.value === tgt.threshold_id ? " selected" : ""}>${esc(o.label)}</option>`)
        .join("")}</select>`;
    } else if (tgt.source === "entity") {
      html += this._entField("ent", gi, ri, addr, key, tgt.entity, "點擊選擇 entity…");
    } else {
      // v0.22.0: literal target value — state suggestions when the condition's
      // sensor is a string-state domain entity.
      const tgSugg = this._stateSuggestions(sensor);
      const tgDlId = `dl-tg-${key}-${gi}-${ri}-${typeof addr === "string" ? addr.replace(/\./g, "_") : addr}`;
      html += `<input class="txt" data-act="c-val" data-t="${key}" data-gi="${gi}" data-i="${ri}" ${addrAttr} value="${esc(tgt.value)}" placeholder="值（數字或字串）"${tgSugg.length ? ` list="${tgDlId}"` : ""}>`;
      if (tgSugg.length) {
        html += `<datalist id="${tgDlId}">${tgSugg.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
      }
    }
    return html;
  }

  // ------------------------------------------------------------ 實體群組
  _renderEntityGroupsTab() {
    const egs = this._staged.entityGroups || [];
    const usage = entityGroupUsage(egs, this._staged.groups);
    const warnings = groupEmptyWarnings(this._staged);
    let html = `<div class="sec"><h3>實體群組（action 一次驅動多個 entity）<span style="flex:1"></span>
      <span class="muted">規則 action 選群組→引擎展開逐成員驅動</span>
      <button data-act="eg-add" class="btn">＋ 新增群組</button></h3>`;
    html += `<table class="ft"><thead><tr><th>別名</th><th>成員數</th><th>成員</th><th>引用規則</th><th></th></tr></thead><tbody>`;
    if (this._egEditing && this._egDraft) {
      const d = this._egDraft;
      const isNew = this._egEditing.mode === "new";
      const eiForErr = isNew ? -1 : this._egEditing.ei;
      const egErrs = this._errsAt((e) => e.scope === "entityGroup" && e.ei === eiForErr);
      html += `<tr${egErrs ? ' class="tr-invalid"' : ""}>
        <td><input style="width:150px" data-act="eg-name" value="${esc(d.name)}" placeholder="群組別名（例：全部上捲揚）">${this._errHint(egErrs)}
          <div class="muted audit" style="margin-top:2px">ID: ${esc(d.id)}</div></td>
        <td class="audit">${d.members.length}</td>
        <td colspan="2">${d.members.length
          ? d.members.map((m) => `<span class="eg-mem" title="${esc(m)}"><span>${esc(this._entLabelPlain(m))}</span><span class="ep-x" data-act="eg-member-del" data-m="${esc(m)}" title="移除">✕</span></span>`).join(" ")
          : `<span class="muted">尚未選成員</span>`}
          <button data-act="ep-open" data-kind="egmembers" data-gi="-1" data-i="-1" data-j="-1" data-ei="${eiForErr}" class="btn sec" style="margin-left:6px">＋ 選取成員</button></td>
        <td style="white-space:nowrap"><button data-act="eg-save" class="btn">儲存</button> <button data-act="eg-cancel" class="btn sec">取消</button></td>
      </tr>`;
    }
    egs.forEach((g, ei) => {
      if (this._egEditing && this._egEditing.mode === "edit" && this._egEditing.ei === ei) return;
      const n = normalizeEntityGroup(g);
      const refs = usage[n.id] || [];
      const empty = !n.members.length;
      const rowErrs = this._errsAt((e) => e.scope === "entityGroup" && e.ei === ei);
      const titleList = refs.map((r) => `${r.groupName}／${r.ruleName}`).join("、");
      html += `<tr${rowErrs ? ' class="tr-invalid"' : ""}>
        <td class="nm">${esc(n.name)}${empty ? ` <span class="badge cut" title="空群組——執行時記 no-members、不驅動任何 entity">⚠ 空</span>` : ""}${this._errHint(rowErrs)}</td>
        <td class="audit">${n.members.length}</td>
        <td>${n.members.length
          ? n.members.map((m) => `<span class="eg-mem" title="${esc(m)}">${esc(this._entLabelPlain(m))}</span>`).join(" ")
          : `<span class="audit">—</span>`}</td>
        <td${refs.length ? ` title="${esc(titleList)}"` : ""}>${refs.length
          ? `<span class="badge lane-c">${refs.length} 條規則</span>`
          : `<span class="audit">未被引用</span>`}</td>
        <td style="white-space:nowrap">
          <button data-act="eg-edit" data-ei="${ei}" class="btn sec">編輯</button>
          <button data-act="eg-del" data-ei="${ei}" class="btn danger">刪除</button></td>
      </tr>`;
    });
    if (!this._egEditing && !egs.length) {
      html += `<tr><td colspan="5" class="muted" style="padding:10px">尚無實體群組——按「＋ 新增群組」把數個 entity 定義成一個具名群組，規則 action 即可選該群組一次驅動全部成員。</td></tr>`;
    }
    html += `</tbody></table></div>`;
    if (warnings.length) {
      html += `<div class="row muted">⚠ ${warnings.map((w) => esc(w.text)).join("；")}</div>`;
    }
    return html;
  }

  _egPill(gid, gi, ri, j) {
    const egs = this._staged.entityGroups || [];
    const g = egs.find((x) => String((x || {}).id || "") === String(gid || ""));
    const attrs = `data-kind="actgroup" data-gi="${gi}" data-i="${ri}" data-j="${j}"`;
    if (!gid) {
      return `<span class="ep-pill ep-pill-empty" data-act="ep-open" ${attrs} title="點擊選擇實體群組"><span class="ep-ph">點擊選擇實體群組…</span></span>`;
    }
    if (!g) {
      return `<span class="ep-pill miss" data-act="ep-open" ${attrs} title="${esc(gid)}"><span class="ep-nm">⚠ 群組不存在</span><span class="ep-mono">${esc(gid)}</span></span>`;
    }
    const n = normalizeEntityGroup(g);
    const prev = n.members.slice(0, 3).map((m) => this._entLabelPlain(m)).join("、");
    const more = n.members.length > 3 ? ` 等${n.members.length}個` : "";
    return `<span class="ep-pill" data-act="ep-open" ${attrs} title="${esc(n.members.join("、"))}">`
      + `<span class="ep-ic">▦</span>`
      + `<span class="ep-nm">${esc(n.name)}</span>`
      + `<span class="ep-stb ${n.members.length ? "off" : "un"}">${n.members.length} 成員${n.members.length ? "" : "⚠"}</span>`
      + (prev ? `<span class="ep-mono">${esc(prev + more)}</span>` : "")
      + `<span class="ep-x" data-act="ep-clear" ${attrs} title="清除">✕</span></span>`;
  }

  // ---------------------------------------------------------------- 門檻值
  _renderThresholdsTab() {
    const mine = this._staged.thresholds.filter((t) => !t.adopted);
    const adopted = this._staged.thresholds.filter((t) => t.adopted);
    let html = `<div class="sec"><h3>引擎門檻值（內列直接編輯）<span style="flex:1"></span>
      <span class="muted">匯出＝產生 number entity（per-門檻 opt-in）</span>
      <button data-act="add-threshold" class="btn">＋ 新增門檻值</button></h3>`;
    html += `<table class="ft"><thead><tr><th>#</th><th>名稱</th><th>單位</th><th>值</th><th>最小</th><th>最大</th><th>Step</th><th>匯出</th><th>entity</th><th></th></tr></thead><tbody>`;
    mine.forEach((t, i) => {
      const ti = this._staged.thresholds.indexOf(t);
      const thErrs = this._errsAt((e) => e.ti === ti);
      html += `<tr${thErrs ? ' class="tr-invalid"' : ""}>
        <td class="audit">${i + 1}</td>
        <td><input style="width:140px" data-act="th-name" data-i="${i}" value="${esc(t.name)}" placeholder="名稱">${this._errHint(thErrs)}</td>
        <td><input style="width:58px" data-act="th-unit" data-i="${i}" value="${esc(t.unit)}" placeholder="單位"></td>
        <td><input class="num" type="number" step="any" data-act="th-value" data-i="${i}" value="${esc(t.value)}"></td>
        <td><input class="num" type="number" step="any" data-act="th-min" data-i="${i}" value="${esc(t.min)}"></td>
        <td><input class="num" type="number" step="any" data-act="th-max" data-i="${i}" value="${esc(t.max)}"></td>
        <td><input class="num" type="number" step="any" data-act="th-step" data-i="${i}" value="${esc(t.step)}"></td>
        <td><label class="sw"><input type="checkbox" data-act="th-export" data-i="${i}"${t.exported ? " checked" : ""}><span class="tr"></span></label></td>
        <td>${t.entity_id ? this._entLabel(t.entity_id) : `<span class="audit">${t.exported ? "（儲存後產生）" : "—"}</span>`}</td>
        <td><button data-act="th-del" data-i="${i}" class="btn danger">刪除</button></td>
      </tr>`;
    });
    if (!mine.length) {
      html += `<tr><td colspan="10" class="muted" style="padding:10px">尚無引擎門檻值——按「＋ 新增門檻值」開始。</td></tr>`;
    }
    html += `</tbody></table></div>`;
    if (adopted.length) {
      html += `<div class="sec"><h3>收編門檻值（rollup-causal）<span style="flex:1"></span>
        <span class="muted">值透過其自身的 number entity 寫入（服務端 clamp、options 為單一來源）</span></h3>`;
      html += `<table class="ft"><thead><tr><th>#</th><th>名稱</th><th>單位</th><th>值</th><th>範圍</th><th>number entity</th></tr></thead><tbody>`;
      adopted.forEach((t) => {
        const i = this._staged.thresholds.indexOf(t);
        const range = t.min != null && t.max != null ? `${t.min}～${t.max}` : "—";
        html += `<tr>
          <td class="audit">${i + 1}</td>
          <td>${esc(t.name)}</td>
          <td class="audit">${esc(t.unit || "")}</td>
          <td><input class="num" type="number" step="any" data-act="ad-value" data-i="${i}" value="${esc(t.value)}" ${t.entity_id ? "" : "disabled"}></td>
          <td class="audit">${esc(range)}</td>
          <td>${t.entity_id ? this._entLabel(t.entity_id) : `<span class="audit">—</span>`}</td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    }
    return html;
  }

  // ------------------------------------------------------------------ 紀錄
  /** v0.28.0: the filter/search predicate as a method — the pager handlers
   *  recompute the filtered list with it (single source of truth). */
  _recFilteredList() {
    const flt = this._recFilter;
    const q = this._recQuery;
    const thn = this._thrNames();
    return (this._records || []).filter((r) => {
      if (flt === "hits" && (r.cooldown_skipped || isCutoffRecord(r))) return false;
      if (flt === "cooldown" && !r.cooldown_skipped) return false;
      if (flt === "cutoff" && !isCutoffRecord(r)) return false;
      if (flt === "reassert" && !recordIsReassert(r)) return false;
      if (flt === "gated" && !recordIsGated(r)) return false;
      if (flt === "actions" && !(r.actions || []).length) return false;
      return recordMatchesQuery(r, q, thn);
    });
  }

  /** v0.28.0: after a page flip, bring the table's first row into view —
   *  the reader flips at the bottom of the table and should not have to
   *  scroll back up manually (same rAF pattern as _scrollTo). */
  _recScrollTop() {
    requestAnimationFrame(() => {
      this._el.querySelector("table.ft")?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  _renderRecordsTab() {
    const flt = this._recFilter;
    const q = this._recQuery;
    const thn = this._thrNames();
    const all = this._records || [];
    const list = this._recFilteredList();
    // v0.28.0: paginate the filtered list. The clamped page is written back
    // so a shrinking list (filter change / refresh) never strands the view.
    const pg = paginateList(list, this._recPage, this._recPageSize);
    this._recPage = pg.page;
    let html = `<div class="fbar">
      <button data-act="rec-filter" data-f="all" class="btn ${flt === "all" ? "" : "sec"}">全部</button>
      <button data-act="rec-filter" data-f="hits" class="btn ${flt === "hits" ? "" : "sec"}">命中</button>
      <button data-act="rec-filter" data-f="reassert" class="btn ${flt === "reassert" ? "" : "sec"}">補觸發</button>
      <button data-act="rec-filter" data-f="gated" class="btn ${flt === "gated" ? "" : "sec"}">僅記錄</button>
      <button data-act="rec-filter" data-f="cooldown" class="btn ${flt === "cooldown" ? "" : "sec"}">cooldown 抑制</button>
      <button data-act="rec-filter" data-f="cutoff" class="btn ${flt === "cutoff" ? "" : "sec"}">截止</button>
      <button data-act="rec-filter" data-f="actions" class="btn ${flt === "actions" ? "" : "sec"}">動作</button>
      <input data-act="rec-q" value="${esc(q)}" placeholder="搜尋：群組／規則／條件／動作／日期…" title="字串搜尋（不分大小寫）：比對群組、規則、條件快照、動作派工結果、補觸發／僅記錄標記與日期時間" style="width:250px">
      <span class="count" title="符合＝通過目前篩選／搜尋的筆數；載入＝從環形緩衝載入的筆數——不是頁碼">符合 ${list.length} / 載入 ${all.length} 筆</span>
      <button data-act="rec-refresh" class="btn sec">重新整理</button>
    </div>`;
    html += `<table class="ft"><thead><tr><th>#</th><th>日期</th><th>時間</th><th>群組／規則</th><th>研判</th><th>條件快照</th><th>動作（派工結果）</th></tr></thead><tbody>`;
    pg.items.forEach((r, i) => {
      const conds = (r.conditions || []).map((c) => `<div class="kv">${esc(fmtSnapshot(c, thn))}</div>`).join("");
      const isCut = isCutoffRecord(r);
      const badge = isCut
        ? `<span class="badge cut">截止</span>`
        : r.cooldown_skipped
          ? `<span class="badge stop">cooldown 跳過</span>`
          : `<span class="badge open">命中</span>`;
      // v0.27.0: category badges for non-normal fires (engine v0.14.0+
      // record_kind) — 補觸發 violet, 僅記錄 reuses the neutral svc style.
      const kindBadges =
        (recordIsReassert(r)
          ? `<span class="badge reassert" title="狀態感知補觸發（引擎 v0.13.0+）：條件仍成立、但驅動目標處於相反既定狀態——引擎依 cooldown 補償觸發。開關：引擎 Options 的 reassert_enabled（v0.14.0 起預設關閉，需手動開啟）">補觸發</span>`
          : "") +
        (recordIsGated(r)
          ? `<span class="badge svc" title="僅記錄（D5 或群組 auto_master 關閉）：這次觸發沒有派工，動作維持 record-only">僅記錄</span>`
          : "");
      const lane = `<span class="badge ${r.lane === "control" ? "lane-c" : "lane-j"}">${r.lane === "control" ? "控制" : "研判"}</span>` +
        (r.edge ? `<span class="badge svc">邊緣</span>` : "");
      const cutLine = isCut ? `<div class="kv" style="color:#ff9d9d">${esc(fmtCutoff(r.cutoff))}</div>` : "";
      const acts = (r.actions || []).length
        ? r.actions.map((a) => `<div class="kv">${esc(fmtActionStatus(a))}</div>`).join("")
        : r.cooldown_skipped
          ? `<span class="audit">—（cooldown 抑制）</span>`
          : `<span class="audit">—</span>`;
      html += `<tr class="${isCut ? "tr-cut" : ""}">
        <td class="audit" title="符合清單中的流水號（跨頁連續）">${pg.offset + i + 1}</td>
        <td class="audit" title="${esc(fmtDate(r.ts, true))}">${fmtDate(r.ts)}</td>
        <td class="audit">${this._fmtClock(r.ts)}${r.repeat_count > 1 ? ` <span class="badge lane-c" title="相同內容連續出現 ${r.repeat_count} 次（已聚合為一筆）">×${r.repeat_count}</span>` : ""}</td>
        <td class="nm">${esc(r.group || "")}／${esc(r.rule || r.rule_id)}</td>
        <td>${badge}${kindBadges} ${lane}</td>
        <td>${conds || cutLine || `<span class="audit">—</span>`}</td>
        <td>${acts}${cutLine}</td>
      </tr>`;
    });
    if (!list.length) {
      const qs = String(q || "").trim();
      const msg = !all.length
        ? "尚無紀錄——命中（含 cooldown 抑制與截止）會進入環形緩衝。"
        : qs
          ? `沒有符合「${esc(qs)}」的紀錄——換個關鍵字，或清除搜尋。`
          : "沒有符合目前類型的紀錄——切換回「全部」看看。";
      html += `<tr><td colspan="7" class="muted" style="padding:10px">${msg}</td></tr>`;
    }
    html += `</tbody></table>`;
    // v0.28.0: pager below the table — hidden when there is nothing to page.
    if (list.length) {
      const dis = (b) => (b ? " disabled" : "");
      html += `<div class="fbar recpager">
        <button data-act="rec-page" data-p="first" class="btn sec"${dis(pg.page <= 1)} title="第一頁">«</button>
        <button data-act="rec-page" data-p="prev" class="btn sec"${dis(pg.page <= 1)} title="上一頁">‹ 上一頁</button>
        <span class="pgnum">第 ${pg.page} / ${pg.pageCount} 頁</span>
        <button data-act="rec-page" data-p="next" class="btn sec"${dis(pg.page >= pg.pageCount)} title="下一頁">下一頁 ›</button>
        <button data-act="rec-page" data-p="last" class="btn sec"${dis(pg.page >= pg.pageCount)} title="最後頁">»</button>
        <label class="ck pgsize" title="每頁顯示筆數（個人偏好，存於本瀏覽器）">每頁
          <select data-act="rec-page-size">${REC_PAGE_SIZES.map((s) => `<option value="${s}"${s === pg.size ? " selected" : ""}>${s}</option>`).join("")}</select> 筆
        </label>
      </div>`;
    }
    return html;
  }

  // ------------------------------------------------------------------ 說明
  _renderAboutTab() {
    const refs = this._referencedSensors();
    let html = `<div class="sec"><h3>範本（一鍵產生規則骨架）</h3>`;
    html += `<div class="row">`;
    TEMPLATES.forEach((t) => {
      html += `<button data-act="tpl-add" data-key="${t.key}" class="btn sec" title="${esc(t.description)}">${esc(t.name)}</button>`;
    });
    html += `</div><div class="row muted">`;
    TEMPLATES.forEach((t) => {
      html += `<span style="margin-right:14px"><b>${esc(t.name)}</b>：${esc(t.description)}</span>`;
    });
    html += `</div></div>`;
    html += `<div class="sec"><h3>說明</h3><div class="doc"><ul>
      <li><strong>雙軌語義</strong>：控制軌（含驅動類動作）＝first-match 有序鏈，依驅動目標劃分（v0.7.0）——目標與先手勝出規則重疊（實體群組展開為成員比對）才標記為遮蔽；目標不相涉的規則同一輪可全部執行；研判軌（無驅動類動作）＝evaluate-all，全部命中都記錄＋發事件。</li>
      <li><strong>D5 驅動開關</strong>（entry 級，預設關）：關＝只研判＋記錄，驅動類動作顯示「僅記錄」；研判類動作（服務／事件）不受 D5 閘控。</li>
      <li><strong>群組自動控制</strong>（auto_master，決策6）：手動＝控制軌暫停（研判軌仍記錄）；模式切換永不立即驅動——下次評估才接手。整合同時投射每群組一個 switch entity（同一條語義、兩個表面）。</li>
      <li><strong>episode 鎖存</strong>：水位規則每個符合 episode 只 fire 一次，停止符合才 re-arm；邊緣規則每次穿越只 fire 一次。</li>
      <li><strong>持續時間／cooldown</strong>：條件持續 N 秒才驅動；cooldown＝動作最小間隔（預設 ${DEFAULT_COOLDOWN}s）。</li>
      <li><strong>最大運轉截止</strong>：引擎自己開始的運轉超過上限且條件仍成立→自動反向/停止＋截止記錄＋事件（絕不二次觸發）。</li>
      <li><strong>回授驗證</strong>：驅動後等待目標回報預期狀態（15s 窗口）；未確認只記錄「回授未確認」——絕不聲稱已停止。</li>
      <li><strong>獨佔</strong>：一個驅動目標只能被一個群組聲明——儲存時擋下衝突（claim_conflict）。</li>
      <li><strong>門檻值</strong>：三種來源（內部門檻值／外部 entity／固定值）；匯出＝per-門檻 opt-in，產生 number entity；收編（rollup-causal）門檻唯讀、值走其自身 entity。</li>
      <li><strong>動作資料佔位符</strong>：${PLACEHOLDER_KEYS.map((k) => `{${k}}`).join(" ")}——service_call／fire_event 的 data 模板，派工時自命中快照取值。</li>
      <li><strong>稽核</strong>：每次命中（含 cooldown 抑制、截止，並標註補觸發／僅記錄類別）進環形緩衝＋事件；記錄顯示派工結果（已執行／失敗／跳過）與回授狀態。</li>
      <li><strong>觸發類別標註</strong>（引擎 v0.14.0+）：研判欄會標註不同於正常觸發的類別——<b>補觸發</b>（條件仍成立、但驅動目標處於相反既定狀態，引擎依 cooldown 補償觸發；開關在引擎 Options 的 reassert_enabled，v0.14.0 起預設關閉、需手動開啟）與<b>僅記錄</b>（D5 或群組 auto_master 關閉時，觸發成立但不派工）。可用「補觸發」「僅記錄」過濾器或相同關鍵字搜尋。</li>
      <li><strong>紀錄分頁</strong>（v0.28.0）：紀錄以每頁 20／50／100 筆分頁顯示——每頁筆數是個人偏好（存於本瀏覽器），頁碼僅本次工作階段有效（緩衝會隨新紀錄變動，存的頁碼會指到不同內容）。表格下方「« ‹ 下一頁 › »」翻頁；「#」欄是符合清單中的流水號、跨頁連續。計數「符合 X / 載入 Y 筆」＝通過篩選的筆數／已載入的紀錄數，不是頁碼。</li>
      <li><strong>規則引用感測器</strong>：${refs.length ? refs.map((r) => this._entLabel(r)).join("、") : "（尚無）"}</li>
      <li><strong>Entity 顯示</strong>：規則中的 entity 以 friendly name 顯示（entity_id 收在 tooltip）；頁首「ID 附註」「狀態徽章」為兩個獨立開關，可疊加顯示，個人偏好存於瀏覽器（localStorage），全站預設由卡片設定 entity_detail_id／entity_detail_state 決定；entity 不存在時一律顯示 ID＋⚠，永不空白。</li>
      <li><strong>群組收合</strong>：規則鏈分頁每個群組標題最左側的 ▼／▶ 按鈕可收合／展開該群組的規則表（省畫面空間）；收合狀態以群組 id 存於本瀏覽器（個人偏好，與 ID 附註／狀態徽章同類）。收合中的群組仍可在標題列拖放規則（附加到末尾、自動展開）。收合純屬檢視偏好，不影響規則資料與派工。</li>
      <li><strong>逐列插入與黏性標題</strong>：規則鏈分頁每列最後的「＋」按鈕在該列正下方插入新規則並自動打開編輯器——規則順序即防火牆優先權（關在前、開啟次之、半開在後），插入位置就是優先權位置，不必捲回標題列用「＋規則」附加到末尾再拖曳定位；群組標題列（＋規則、插入範本、Dry-run、刪除群組）在捲動該群組時黏頂固定，表頭欄名列黏在其正下方。</li>
      <li><strong>Entity 選擇器</strong>：感測器、動作目標與比較目標欄位以 pill 顯示（網域圖示＋名稱＋ID＋狀態徽章，✕ 一鍵清除）；點擊 pill 開啟選取窗——可用中文名稱或 entity_id 搜尋（比對結果高亮）、領域 chips 附數量、依網域分組並置頂最近使用；↑↓ 移動、Enter 選定、Esc 關閉；選取窗底部「⌨ 手動輸入 entity_id」保留自由輸入。總覽查詢欄維持文字輸入＋▾。</li>
      <li><strong>實體群組</strong>：action 可選一個實體群組取代單一目標——引擎展開後逐成員驅動（一個 action 一個 step，紀錄顯示 n/N 與逐成員回授）。全部成員回授達標才算確認；on_failure 為群組層級（失敗即停＝首個失敗後其餘成員跳過）；delay_after 整組完成後只套一次；空群組記錄 no-members、不驅動（警告徽章）；獨佔（one-target-one-group）在成員層級成立；被規則引用的群組無法刪除（group_in_use＋引用清單）。</li>
      <li><strong>儲存</strong>＝entity_group_save＋thresholds_save＋group_delete＋entity_group_delete＋group_save 整份原子寫（實體群組先存，規則引用驗證在群組存在後才跑）；存檔不觸發動作（避免 surprise-fire）；Dry-run 永不驅動。</li>
    </ul></div></div>`;
    // v0.9.2: version info — card version (build-injected) + engine version
    // (backend storage_health.engine_version, v0.6.2+).
    const cv = typeof __CARD_VERSION__ !== "undefined" ? String(__CARD_VERSION__) : "?";
    const ev = String((this._storageHealth || {}).engine_version || "未知（後端需 v0.6.2+）");
    html += `<div class="sec"><h3>版本資訊</h3><div class="row muted">卡片 v${esc(cv)} ・ 引擎 v${esc(ev)}</div></div>`;
    return html;
  }

  _renderFooter() {
    // v0.9.2: Uninus copyright notice — always visible at the card bottom.
    return `<div style="margin-top:16px;padding-top:8px;border-top:1px solid var(--divider-color,rgba(135,131,120,0.35));text-align:center;font-size:11px;opacity:0.62">© 合一智聯科技 Uninus ・ 版權所有 All rights reserved</div>`;
  }

  _referencedSensors() {
    const s = new Set();
    const walk = (node) => {
      if (!node) return;
      if (Array.isArray(node.children)) {
        node.children.forEach(walk);
        return;
      }
      if (node.sensor) s.add(node.sensor);
      const targets = node.kind === "band" ? [node.low, node.high]
        : node.kind === "compare" ? [node.target] : [];
      for (const t of targets) if (t && t.entity) s.add(t.entity);
    };
    this._staged.groups.forEach((g) =>
      (g.rules || []).forEach((r) => walk(r.conditions)));
    return [...s].sort();
  }

  // ------------------------------------------------------------- 匯出／匯入
  _renderDataTab() {
    // v0.9.0: 資料 tab — export/import + backup + restore sections.
    // v0.25.0: + operation audit (the engine's ops ring, read-only).
    return this._renderIoPanel() + this._renderBackupPanel() +
      this._renderRestorePanel() + this._renderAuditPanel();
  }

  _renderAuditPanel() {
    // v0.25.0: operation audit — every state-changing WS operation the
    // engine recorded (who/when/what/result, including refused attempts).
    // Read-only; the ring lives engine-side (500 entries, survives
    // replace-import, rides backups; restore rewinds it to the backup).
    const ops = this._ops || [];
    const shown = ops.slice(0, this._opsShown || 20);
    let html = `<div class="sec"><h3>操作稽核</h3>`;
    html += `<div class="row"><span class="muted">記錄每一次狀態變更的 WS 操作（含被拒絕的嘗試）——只讀、最新優先；環容量 500，替換匯入與備份還原皆保留。</span></div>`;
    if (!ops.length) {
      html += `<div class="row"><span class="muted">（尚無操作紀錄——v0.11.0 起的操作會進入此環；自備份還原會回到備份時點。）</span></div>`;
    } else {
      html += `<table class="ft"><thead><tr><th>時間</th><th>操作者</th><th>操作</th><th>結果</th><th>摘要</th><th>版本</th></tr></thead><tbody>`;
      shown.forEach((r) => {
        const isErr = opIsError(r);
        html += `<tr>
          <td class="audit" title="${esc(fmtDate(r.ts, true))}">${esc(fmtDate(r.ts))} ${esc(this._fmtClock(r.ts))}</td>
          <td class="audit">${esc(fmtOpUser(r))}</td>
          <td>${esc(opLabel(r.op))}</td>
          <td>${isErr ? `<span class="badge stop" title="${esc(String(r.error || ""))}">失敗：${esc(String(r.error || "?"))}</span>` : `<span class="badge open">成功</span>`}</td>
          <td class="audit">${esc(fmtOpDetail(r, (this._staged && this._staged.thresholds) || [])) || "—"}</td>
          <td class="muted">${esc(String(r.card_version || "")) || "—"}</td>
        </tr>`;
      });
      html += `</tbody></table>`;
      html += `<div class="row"><span class="count">${shown.length} / ${ops.length} 筆</span>`;
      if (ops.length > shown.length) {
        html += `<button data-act="ops-more" class="btn sec">顯示更多（剩 ${ops.length - shown.length} 筆）</button>`;
      }
      html += `<button data-act="ops-refresh" class="btn sec">重新整理</button></div>`;
    }
    html += `</div>`;
    return html;
  }

  _renderRestorePanel() {
    // v0.9.2: restore（還原）— pick a whole-machine backup file, review the
    // summary, type RESTORE to confirm. Destructive: replaces ALL state.
    let html = `<div class="sec"><h3>還原（從備份檔）</h3>`;
    html += `<div class="row"><span class="muted">選擇整機備份檔（.json）——還原將<strong>覆蓋目前所有設定</strong>，此操作無法復原。</span></div>`;
    html += `<div class="row"><input type="file" accept=".json,application/json" data-act="restore-file"></div>`;
    if (this._restoreErr) {
      html += `<div class="err">${esc(this._restoreErr)}</div>`;
    }
    if (this._restoreSummary) {
      const sm = this._restoreSummary;
      html += `<div class="row"><span class="muted">備份內容：${sm.groups} 個群組・${sm.thresholds} 個門檻值・${sm.entity_groups} 個實體群組・${sm.records} 筆紀錄（storage 版本 ${esc(String(sm.version))}）</span></div>`;
      html += `<div class="row"><span class="muted">輸入 <b>RESTORE</b> 以確認還原：</span>` +
        `<input type="text" data-act="restore-confirm" value="${esc(this._restoreConfirmText)}" placeholder="RESTORE" autocomplete="off" style="width:130px">` +
        `<button data-act="restore-go" class="btn"${this._restoreConfirmText === "RESTORE" && !this._restoreBusy ? "" : " disabled"}>${this._restoreBusy ? "還原中…" : "確認還原"}</button></div>`;
    }
    html += `</div>`;
    return html;
  }

  async _loadBackupList() {
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    try {
      const res = await this._hass.connection.sendMessagePromise({
        type: D + "backup_list", entry_id: entryId,
      });
      this._backupFiles = (res && res.files) || [];
    } catch {
      this._backupFiles = [];
    }
  }

  async _refreshDataTab() {
    await this._loadBackupOptions();
    await this._loadBackupList();
    this._render();
  }

  async _loadBackupOptions() {
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    try {
      // config_entries REST/WS do NOT expose options in this HA version —
      // but storage_health carries the live backup option values (the
      // runtime reads entry.options), so fetch it fresh on open. Without
      // this, the form would show defaults and a bare Save would silently
      // reset the real options (field-found in v0.8.0).
      const h = await this._hass.connection.sendMessagePromise({
        type: D + "storage_health", entry_id: entryId,
      });
      this._storageHealth = h;
      if (h.backup_interval_minutes === undefined) {
        this._backupForm = null;
        this._backupLoadErr = "後端不支援備份設定——需整合 v0.5.0+";
        return;
      }
      this._backupLoadErr = "";
      this._backupForm = {
        enabled: Boolean(h.backup_enabled),
        interval: Number(h.backup_interval_minutes) || 360,
        keep: Number(h.backup_keep) || 5,
        dir: String(h.backup_dir || "backups/uninus_greenhouse_rule_engine"),
      };
    } catch (e) {
      this._backupForm = null;
      this._backupLoadErr = String((e && e.message) || e);
    }
  }

  _renderBackupPanel() {
    // v0.9.1: the v0.8 _backupOpen guard was stale (_backupOpen removed in
    // v0.9.0) — !undefined short-circuited the section to "" and the whole
    // backup UI never rendered in the 資料 tab (field-caught).
    const h = this._storageHealth || {};
    let html = `<div class="sec"><h3>自動備份</h3>`;
    html += `<div class="row"><span class="muted">狀態</span>` +
      `<span class="chip ${h.backup_enabled ? "on" : ""}">${h.backup_enabled ? "已啟用" : "未啟用"}</span>` +
      `<span class="muted">備份檔：${h.backup_files == null ? 0 : h.backup_files} 組</span>` +
      `<span style="flex:1"></span>` +
      `<button data-act="backup-now" class="btn sec">立即備份</button></div>` +
      `<div class="row"><span class="muted" style="flex-basis:100%">上次備份：${h.last_backup && h.last_backup.path ? esc(String(h.last_backup.path).split(/[\\/]/).pop()) : "無"}</span></div>`;
    if (this._backupLoadErr) {
      html += `<div class="err">讀取設定失敗：${esc(this._backupLoadErr)}</div></div>`;
      return html;
    }
    const f = this._backupForm;
    if (!f) {
      html += `<div class="row"><span class="muted">載入中…</span></div></div>`;
      return html;
    }
    html += `<div class="row">` +
      `<label class="ck"><input type="checkbox" data-act="backup-enabled"${f.enabled ? " checked" : ""}>啟用自動備份</label>` +
      `<label class="ck">週期（分鐘）<input type="number" data-act="backup-interval" value="${esc(String(f.interval))}" min="1" max="10080" step="1" style="width:90px"></label>` +
      `<label class="ck">保留組數<input type="number" data-act="backup-keep" value="${esc(String(f.keep))}" min="1" max="50" step="1" style="width:70px"></label>` +
      `<span style="flex-basis:100%"></span>` +
      `<label class="ck" style="flex-basis:100%">目錄<input type="text" data-act="backup-dir" value="${esc(f.dir)}" style="flex:1"></label>` +
      `</div>`;
    html += `<div class="row"><span class="muted">與整合「設定」頁寫入同一組 entry options（D5 開關保留）；degraded 狀態永不備份；週期為純間隔（重啟不補備份）。</span></div>`;
    html += `<div class="row"><span style="flex:1"></span>` +
      `<button data-act="backup-cancel" class="btn sec">取消</button>` +
      `<button data-act="backup-save" class="btn"${this._backupSaving ? " disabled" : ""}>${this._backupSaving ? "儲存中…" : "儲存"}</button>` +
      `</div>`;
    // Download list (backend v0.6.0): this entry's backup files, newest
    // first — each downloads through the card (WS → Blob → browser save).
    const files = this._backupFiles || [];
    html += `<div class="row"><span class="muted">備份檔（最新優先，點「下載」存到瀏覽器）</span></div>`;
    if (!files.length) {
      html += `<div class="row"><span class="muted">（尚無備份檔）</span></div>`;
    }
    for (const row of files) {
      const kb = row.size ? `${(row.size / 1024).toFixed(1)} KB` : "";
      html += `<div class="row"><span class="muted" style="flex:1">${esc(row.name)}</span>` +
        `<span class="muted">${kb}</span>` +
        `<button data-act="backup-download" data-name="${esc(row.name)}" class="btn sec">下載</button></div>`;
    }
    html += `</div>`;
    return html;
  }

  _renderIoPanel() {
    const groups = this._staged.groups || [];
    const customEmpty = this._ioScope === "custom" && !this._ioCustomIds.length;
    const oneEmpty = this._ioScope === "one" && !this._ioGroup;
    let html = `<div class="sec"><h3>匯出／匯入</h3>`;
    html += `<div class="row"><span class="muted">匯出範圍</span>`;
    for (const [key, label] of [["all", "全部群組"], ["one", "單一群組"], ["custom", "自訂勾選"], ["thonly", "僅門檻值"]]) {
      html += `<label class="ck"><input type="radio" name="io-scope" data-act="io-scope" value="${key}"${this._ioScope === key ? " checked" : ""}>${label}</label>`;
    }
    if (this._ioScope === "one") {
      html += `<select data-act="io-group">${groups.map((g) => `<option value="${esc(g.id)}"${g.id === this._ioGroup ? " selected" : ""}>${esc(g.name || "（未命名）")}（${(g.rules || []).length} 條規則）</option>`).join("")}</select>`;
    }
    if (this._ioScope === "custom") {
      html += `<span style="flex-basis:100%"></span>`;
      if (!groups.length) html += `<span class="muted">尚無群組可勾選。</span>`;
      groups.forEach((g) => {
        html += `<label class="ck"><input type="checkbox" data-act="io-custom" value="${esc(g.id)}"${this._ioCustomIds.includes(g.id) ? " checked" : ""}>${esc(g.name || "（未命名）")}（${(g.rules || []).length} 條規則）</label>`;
      });
    }
    html += `</div>`;
    const thOnly = this._ioScope === "thonly";
    html += `<div class="row"><span class="muted">門檻值</span>`;
    for (const [key, label] of [["all", "全部"], ["referenced", "僅選中群組引用"], ["none", "不匯出"]]) {
      // 僅門檻值 mode exports thresholds only — the mode radios are moot
      // (forced to 全部), so they render disabled rather than lying.
      const thChecked = (thOnly ? "all" : this._ioThresholdMode) === key ? " checked" : "";
      const thDis = thOnly ? " disabled" : "";
      html += `<label class="ck"><input type="radio" name="io-thmode" data-act="io-thmode" value="${key}"${thChecked}${thDis}>${label}</label>`;
    }
    html += `<span style="flex:1"></span><button data-act="io-export" class="btn"${customEmpty || oneEmpty ? " disabled" : ""}>匯出 JSON</button></div>`;
    html += `<div class="row muted">匯出取自伺服器目前狀態，未儲存的變更不會包含。「僅門檻值」只匯出全部門檻值、不含群組；檔案一律附實體群組（匯入依 id 合併）。門檻值選「僅選中群組引用」時，未被引用的門檻不會保留。</div>`;
    html += `<div class="row">
      <button data-act="io-pick" class="btn sec">選擇匯入檔案…</button>
      <input type="file" accept=".json,application/json" style="display:none" data-act="io-file">
      <span class="muted">匯入預覽後選擇「替換整份」或「合併」。</span>
    </div>`;
    // v0.12.0: paste-based import — the file picker alone forced users to
    // save an envelope to disk first (field report: 「哪裡來的匯入面板?」—
    // the panel existed but had no paste surface). Same preview flow;
    // paste defaults to MERGE so the quick path is never destructive.
    html += `<div class="row" style="display:block">
      <span class="muted">或貼上 JSON（引擎匯出封裝）——按「預覽匯入（貼上）」後選擇方式；貼上預設「合併」，保留現有群組。</span>
      <textarea class="json-area" data-act="io-paste" style="min-height:110px" spellcheck="false" placeholder="貼上引擎匯出封裝 JSON…">${esc(this._ioPasteText || "")}</textarea>
      <div><button data-act="io-paste-go" class="btn sec">預覽匯入（貼上）</button></div>
    </div>`;
    const imp = this._ioImport;
    if (imp) {
      html += `<div class="row muted">預覽：${imp.groups} 群組・${imp.rules} 規則・${imp.thresholds} 門檻值（來源：${esc(imp.source || "?")}）${imp.partial ? "・部分匯出檔" : ""}</div>`;
      if (imp.partial && (imp.mode || "replace") === "replace") {
        html += `<div class="err">部分匯入檔以「替換」匯入將刪除檔案未包含的群組／門檻值；建議改用「合併」。</div>`;
      }
      (imp.warnings || []).forEach((w) => (html += `<div class="err">警告：${esc(w)}</div>`));
      // v0.24.0: replace is one-click destructive — show the overwrite count
      // and require the typed REPLACE token (mirrors the restore flow);
      // merge (routine upsert) needs neither.
      const gate = replaceImportGate(imp.mode, this._ioReplaceConfirm);
      if (gate.requires) {
        const curG = (this._staged.groups || []).length;
        const curT = (this._staged.thresholds || []).length;
        html += `<div class="err">替換將以這份 envelope 覆蓋整個引擎：目前 ${curG} 個群組・${curT} 個門檻值將被取代（實體群組與紀錄保留）。此操作無法復原。</div>`;
        html += `<div class="row"><span class="muted">輸入 <b>${REPLACE_CONFIRM_TOKEN}</b> 以確認替換匯入：</span>` +
          `<input type="text" data-act="io-replace-confirm" value="${esc(this._ioReplaceConfirm)}" placeholder="${REPLACE_CONFIRM_TOKEN}" autocomplete="off" style="width:130px"></div>`;
      }
      html += `<div class="row"><span class="muted">匯入方式</span>`;
      for (const [key, label] of [["replace", "替換整份"], ["merge", "合併（依 id 新增或覆蓋）"]]) {
        html += `<label class="ck"><input type="radio" name="io-mode" data-act="io-mode" value="${key}"${(imp.mode || "replace") === key ? " checked" : ""}>${label}</label>`;
      }
      html += `<span style="flex:1"></span><button data-act="io-import" class="btn"${gate.ok ? "" : " disabled"}>確認匯入（${(imp.mode || "replace") === "merge" ? "合併" : "替換"}）</button><button data-act="io-cancel" class="btn sec">取消</button></div>`;
    }
    html += `</div>`;
    return html;
  }

  async _exportBundle() {
    const entryId = this._entryId;
    if (!entryId || !this._hass) return;
    if (this._ioScope === "one" && !this._ioGroup) {
      this._notice = "請先選擇要匯出的群組。";
      this._render();
      return;
    }
    if (this._ioScope === "custom" && !this._ioCustomIds.length) {
      this._notice = "請至少勾選一個群組。";
      this._render();
      return;
    }
    try {
      const groupIds = this._ioScope === "all" ? undefined
        : this._ioScope === "thonly" ? [] // empty list = zero groups (partial)
        : this._ioScope === "one" ? [this._ioGroup] : [...this._ioCustomIds];
      const bundle = await this._hass.connection.sendMessagePromise({
        type: D + "engine_export", entry_id: entryId,
        ...(groupIds ? { group_ids: groupIds } : {}),
        threshold_mode: this._ioScope === "thonly" ? "all" : this._ioThresholdMode,
      });
      const title = (this._entries || []).find((e) => e.entry_id === entryId);
      const partial = bundle.partial || groupIds || this._ioThresholdMode !== "all";
      const name = `${(title && title.title) || "entry"}_engine${partial ? "_partial" : ""}_${this._fmtStamp()}.json`;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this._notice = `已匯出 ${name}（${(bundle.groups || []).length} 群組・${(bundle.thresholds || []).length} 門檻值）。`;
    } catch (e) {
      this._notice = "匯出失敗：" + ((e && e.message) || String(e));
    }
    this._render();
  }

  /** Bundle shape validation + preview stats shared by the file and the
   *  paste import paths (v0.12.0). mode: file imports keep the historic
   *  "replace" default; paste imports pass "merge" (destructive replace is
   *  an explicit choice on the quick path). */
  _previewImportBundle(bundle, source, mode) {
    if (!bundle || !Array.isArray(bundle.groups) || !Array.isArray(bundle.thresholds)) {
      return {
        groups: 0, rules: 0, thresholds: 0,
        warnings: ["內容缺少 groups／thresholds 陣列——非本產品 envelope。"],
      };
    }
    const thIds = new Set(
      bundle.thresholds.map((t) => t && t.id).filter(Boolean));
    const warnings = [];
    const states = (this._hass && this._hass.states) || {};
    const unknown = new Set();
    const dangling = new Set();
    let ruleCount = 0;
    const walk = (n) => {
      if (!n) return;
      if (Array.isArray(n.children)) { n.children.forEach(walk); return; }
      if (n.sensor && !states[n.sensor]) unknown.add(n.sensor);
      const targets = n.kind === "band" ? [n.low, n.high]
        : n.kind === "compare" ? [n.target] : [];
      for (const t of targets || []) {
        if (t && t.entity && !states[t.entity]) unknown.add(t.entity);
        if (t && t.threshold_id && !thIds.has(t.threshold_id)) dangling.add(t.threshold_id);
      }
    };
    for (const g of bundle.groups) {
      for (const r of g.rules || []) {
        ruleCount += 1;
        walk(r.conditions);
      }
    }
    if (unknown.size) warnings.push("感測器／entity 不存在於本 instance：" + [...unknown].join("、"));
    if (dangling.size) warnings.push("門檻引用懸空：" + [...dangling].join("、"));
    return {
      bundle, groups: bundle.groups.length, rules: ruleCount,
      thresholds: bundle.thresholds.length, partial: !!bundle.partial,
      mode: mode || "replace",
      source, warnings,
    };
  }

  _readImportFile(node) {
    const file = node.files && node.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const bundle = JSON.parse(String(reader.result));
        this._ioImport = this._previewImportBundle(
          bundle, (bundle && bundle.source_entry) || file.name, "replace");
      } catch (e) {
        this._ioImport = {
          groups: 0, rules: 0, thresholds: 0,
          warnings: ["JSON 解析失敗：" + ((e && e.message) || String(e))],
        };
      }
      this._render();
    };
    reader.readAsText(file);
  }

  async _importBundle() {
    const imp = this._ioImport;
    const entryId = this._entryId;
    if (!imp || !imp.bundle || !entryId || !this._hass) return;
    // v0.24.0: defense in depth — the confirm button is already disabled
    // until the typed token matches; never send an unconfirmed replace.
    if (!replaceImportGate(imp.mode, this._ioReplaceConfirm).ok) return;
    try {
      await this._hass.connection.sendMessagePromise({
        type: D + "engine_import", entry_id: entryId, payload: imp.bundle,
        card_version: CARD_VERSION,
        mode: imp.mode || "replace",
      });
      const mode = imp.mode || "replace";
      this._ioImport = null;
      this._ioOpen = false;
      this._ioPasteText = ""; // v0.12.1: successful import clears the box
      this._ioReplaceConfirm = ""; // v0.24.0: typed token resets with the flow
      await this._loadState();
      this._notice = mode === "merge"
        ? `已合併匯入：${imp.groups} 群組・${imp.thresholds} 門檻值（依 id 新增或覆蓋，其餘保留）。`
        : `已匯入：${imp.groups} 群組・${imp.thresholds} 門檻值（整份替換）。`;
    } catch (e) {
      const msg = (e && e.message) || String(e);
      this._notice = e && e.code === "claim_conflict"
        ? "匯入失敗——envelope 內有跨群組驅動目標衝突。"
        : "匯入失敗：" + msg;
    }
    this._render();
  }

  // ---------------------------------------------------------- bind
  _bind() {
    const root = this.shadowRoot;
    const G = (node) => this._staged.groups[Number(node.getAttribute("data-gi") || -1)];
    const R = (node) => { const g = G(node); return g ? g.rules[Number(node.getAttribute("data-i") || -1)] : null; };
    // v0.19.0: svc-ins chips are re-created IN PLACE by the debounced
    // service-field hint refresh — delegate their clicks on the persistent
    // .rc element so replacement nodes stay live (per-node binding would
    // orphan them; the switch below must NOT also handle "svc-ins" or the
    // default case leaves them to this listener alone).
    if (!this._svcInsBound) {
      this._svcInsBound = true;
      this._el.addEventListener("click", (ev) => {
        const chip = ev.target && ev.target.closest
          ? ev.target.closest('[data-act="svc-ins"]')
          : null;
        if (chip) this._onSvcInsClick(chip);
      });
    }
    // v0.20.0: 測試/實測 buttons and their panel controls are re-created
    // IN PLACE (the button-zone refresh and the fire-panel poll patch
    // replace nodes) — delegate all tf-* clicks on the persistent .rc
    // element. The switch below must NOT handle tf-* acts (default case
    // leaves them to this listener alone).
    if (!this._tfBound) {
      this._tfBound = true;
      this._el.addEventListener("click", (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest("[data-act^='tf-']")
          : null;
        if (!btn || btn.disabled) return;
        const act = btn.getAttribute("data-act");
        const ruleId = btn.getAttribute("data-rule") || "";
        if (act === "tf-dry" || act === "tf-fire" || act === "tf-fire-again") {
          if (act === "tf-dry") this._tfDryTest(ruleId);
          else this._tfFireAsk(ruleId);
        } else if (act === "tf-dry-close") {
          this._dryPanel = null;
          this._render();
        } else if (act === "tf-fire-close") {
          this._fireStopTimers();
          this._fire = null;
          this._render();
        }
      });
    }
    root.querySelectorAll("[data-act]").forEach((node) => {
      const act = node.getAttribute("data-act");
      const noRerenderInput = () => {
        this._dirty = true;
        // v0.7.2: input edits bypass _markDirty (focus-preserving partial
        // re-render) — arm the auto-save debounce here too, or name/condition/
        // threshold typing would never trigger it (field-found in v0.7.1).
        this._scheduleAutoSave();
        const sv = this._el.querySelector('[data-act="save"]');
        if (sv) sv.textContent = "儲存 ●";
        // v0.20.0: typing dirties the open rule — flip its 測試/實測
        // buttons to disabled at once (decision ③), no re-render.
        this._refreshTestBtns();
      };
      switch (act) {
        case "tab":
          node.addEventListener("click", () => {
            this._tab = node.getAttribute("data-tab") || "overview";
            // v0.17.1: persist the explicit tab choice — a browser reload keeps it.
            try { localStorage.setItem(TAB_KEY, this._tab); } catch { /* ignore */ }
            this._render();
            if (this._tab === "data") this._refreshDataTab();
          });
          break;
        case "goto-error": {
          node.addEventListener("click", () => {
            const ti = node.getAttribute("data-ti");
            if (ti !== null && ti !== "") {
              this._tab = "thresholds";
              this._scrollTo = { ti: Number(ti) };
            } else {
              const gi = Number(node.getAttribute("data-gi"));
              const ri = Number(node.getAttribute("data-ri"));
              const rule = (this._staged.groups[gi] || {}).rules?.[ri];
              if (rule) this._openRule = rule._seq;
              this._tab = "rules";
              this._scrollTo = { gi, ri };
            }
            this._render();
          });
          break;
        }
        case "ep-open":
          node.addEventListener("click", () => {
            // v0.16.0: addr = data-path (condition fields, string) or data-j
            // (action fields, number) — the picker round-trips either.
            const addr = node.getAttribute("data-path") != null
              ? node.getAttribute("data-path")
              : Number(node.getAttribute("data-j"));
            const key = `${node.getAttribute("data-kind")}:${node.getAttribute("data-gi")}:${node.getAttribute("data-i")}:${addr}:${node.getAttribute("data-t") || ""}`;
            if (this._picker && `${this._picker.kind}:${this._picker.gi}:${this._picker.ri}:${this._picker.addr}:${this._picker.t || ""}` === key) {
              this._closePicker();
              return;
            }
            const picker = {
              kind: node.getAttribute("data-kind"),
              gi: Number(node.getAttribute("data-gi")),
              ri: Number(node.getAttribute("data-i")),
              addr: addr,
              t: node.getAttribute("data-t") || "",
              ei: Number(node.getAttribute("data-ei") || -1),
              query: "", domain: "all", act: "",
              sel: new Set(),
            };
            if (picker.kind === "egmembers" && this._egDraft) {
              picker.sel = new Set(this._egDraft.members || []);
            }
            this._picker = picker;
            this._renderPicker();
          });
          break;
        case "ep-clear":
          node.addEventListener("click", (ev) => {
            ev.stopPropagation();
            // v0.16.0: addr = data-path (condition) or data-j (action).
            this._stageEnt(node.getAttribute("data-kind"),
              Number(node.getAttribute("data-gi")), Number(node.getAttribute("data-i")),
              node.getAttribute("data-path") != null
                ? node.getAttribute("data-path")
                : Number(node.getAttribute("data-j")),
              node.getAttribute("data-t") || "", "");
            this._manualEnt = null;
            this._markDirty();
          });
          break;
        case "ep-manual": {
          const kind = node.getAttribute("data-kind");
          const gi = Number(node.getAttribute("data-gi"));
          const ri = Number(node.getAttribute("data-i"));
          // v0.16.0: addr = data-path (condition) or data-j (action).
          const addr = node.getAttribute("data-path") != null
            ? node.getAttribute("data-path")
            : Number(node.getAttribute("data-j"));
          const t = node.getAttribute("data-t") || "";
          const key = `${kind}:${gi}:${ri}:${addr}:${t}`;
          node.addEventListener("input", () => {
            this._stageEnt(kind, gi, ri, addr, t, node.value.trim());
            noRerenderInput();
          });
          node.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") { ev.preventDefault(); this._manualEnt = null; this._applySmartDefault(kind, gi, ri, addr, t); this._markDirty(); }
            else if (ev.key === "Escape") {
              ev.preventDefault();
              this._stageEnt(kind, gi, ri, addr, t, this._manualPrev);
              this._manualEnt = null;
              this._render();
            }
          });
          node.addEventListener("blur", () => {
            if (this._manualEnt !== key) return;
            setTimeout(() => {
              if (this._manualEnt !== key) return;
              this._manualEnt = null;
              if (!this._picker) this._render();
            }, 0);
          });
          break;
        }
        case "eg-add":
          node.addEventListener("click", () => {
            this._egEditing = { mode: "new" };
            this._egDraft = { id: newEntityGroupId(), name: "", members: [] };
            this._render();
          });
          break;
        case "eg-edit": {
          node.addEventListener("click", () => {
            const ei = Number(node.getAttribute("data-ei"));
            const g = (this._staged.entityGroups || [])[ei];
            if (!g) return;
            this._egEditing = { mode: "edit", ei };
            this._egDraft = normalizeEntityGroup(g);
            this._render();
          });
          break;
        }
        case "eg-cancel":
          node.addEventListener("click", () => {
            this._egEditing = null;
            this._egDraft = null;
            this._render();
          });
          break;
        case "eg-save": {
          node.addEventListener("click", () => {
            const d = normalizeEntityGroup(this._egDraft);
            if (!this._staged.entityGroups) this._staged.entityGroups = [];
            if (this._egEditing && this._egEditing.mode === "edit") {
              this._staged.entityGroups[this._egEditing.ei] = d;
            } else {
              this._staged.entityGroups.push(d);
            }
            this._egEditing = null;
            this._egDraft = null;
            this._markDirty();
          });
          break;
        }
        case "eg-name":
          node.addEventListener("input", () => {
            if (this._egDraft) this._egDraft.name = node.value;
            noRerenderInput();
          });
          break;
        case "eg-member-del":
          node.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const m = node.getAttribute("data-m");
            if (this._egDraft) {
              this._egDraft.members = (this._egDraft.members || []).filter((x) => x !== m);
            }
            this._render();
          });
          break;
        case "eg-del": {
          node.addEventListener("click", () => {
            const ei = Number(node.getAttribute("data-ei"));
            const g = (this._staged.entityGroups || [])[ei];
            if (!g) return;
            const n = normalizeEntityGroup(g);
            const usage = entityGroupUsage(this._staged.entityGroups || [], this._staged.groups);
            const refs = usage[n.id] || [];
            if (refs.length) {
              this._notice = `「${n.name || n.id}」仍被 ${refs.length} 條規則引用：${refs.map((r) => `${r.groupName}／${r.ruleName}`).join("、")}——請先移除引用。`;
              this._render();
              return;
            }
            this._deletedEntityGroups.push(n.id);
            this._staged.entityGroups.splice(ei, 1);
            this._markDirty();
          });
          break;
        }
        case "a-tmode":
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            const a = r.actions[Number(node.getAttribute("data-j"))];
            const mode = node.getAttribute("data-mode");
            if (mode === "group") {
              a.target = ""; // mutual exclusion (★1)
              a._tmode = "group";
            } else {
              a.group = "";
              a._tmode = "entity";
            }
            this._markDirty();
          });
          break;
        // ---- v0.10.0 JSON editing mode ----
        case "r-jsonmode":
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            const mode = node.getAttribute("data-mode");
            if (mode === "json" && !r._jsonMode) {
              // Entering JSON mode: snapshot the rule's save payload.
              // Pure view-state switch — content unchanged, so no dirty.
              r._jsonMode = true;
              r._jsonText = ruleToJsonText(r);
              r._jsonError = "";
              this._render();
            } else if (mode === "form" && r._jsonMode) {
              if (r._jsonError) return; // hold: the error hint is on screen
              r._jsonMode = false;
              r._jsonText = "";
              r._jsonError = "";
              this._render();
            }
          });
          break;
        case "r-json-reload":
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            r._jsonText = ruleToJsonText(r);
            r._jsonError = "";
            this._render();
          });
          break;
        case "r-json":
          node.addEventListener("input", () => {
            const r = R(node);
            if (!r) return;
            r._jsonText = node.value;
            const res = ruleFromJson(r, node.value);
            const hint = this._el.querySelector("[data-jerr]");
            if (res.ok) {
              Object.assign(r, res.rule);
              r._jsonError = "";
              if (hint) { hint.textContent = ""; hint.style.display = "none"; }
              // Quiet dirty + auto-save arm — no re-render, the textarea
              // keeps focus and caret (same contract as v0.7.2 inputs).
              noRerenderInput();
            } else if (res.kind === "envelope" || res.kind === "group") {
              // v0.13.0 auto-handoff: this editor is per-rule, but the
              // pasted payload is entry-scoped. Instead of a dead-end
              // error, carry it to the 資料 tab's import panel — pre-filled
              // in the sticky paste box; group payloads are wrapped into a
              // valid envelope first. Editor state (open flag, pasted text,
              // error hint) is preserved for when the user comes back.
              r._jsonError = res.error;
              const wrapped = res.kind === "group"
                ? {format: "uninus_greenhouse_rule_engine.rules", version: 1,
                   groups: [res.payload], thresholds: []}
                : res.payload;
              this._ioPasteText = JSON.stringify(wrapped, null, 2);
              this._tab = "data";
              this._notice = res.kind === "group"
                ? "偵測到群組載荷——已包裝成可匯入的封裝並放入「資料」分頁的貼上框，按「預覽匯入（貼上）」繼續。"
                : "偵測到匯出封裝——已放入「資料」分頁的貼上框，按「預覽匯入（貼上）」繼續。";
              this._render();
            } else {
              r._jsonError = res.error;
              if (hint) { hint.textContent = `⚠ ${res.error}`; hint.style.display = ""; }
              // The staged rule keeps the last valid state; no auto-save is
              // armed for broken text (nothing new to save until it parses).
            }
          });
          break;
        case "pick-entry":
          node.addEventListener("change", () => {
            this._config = {...this._config, entry_id: node.value};
            this._dispatchConfig();
            this._loadState();
          });
          break;
        case "toggle-d5":
          node.addEventListener("click", () => this._toggleActuation());
          break;
        case "ent-detail-id":
          node.addEventListener("change", () => this._setEntDetail("id", node.checked));
          break;
        case "ent-detail-state":
          node.addEventListener("change", () => this._setEntDetail("state", node.checked));
          break;
        case "autosave-toggle":
          node.addEventListener("change", () => {
            try {
              localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(node.checked));
            } catch { /* storage blocked */ }
            if (node.checked) this._scheduleAutoSave();
            else if (this._autoSaveTimer) {
              clearTimeout(this._autoSaveTimer);
              this._autoSaveTimer = null;
            }
            this._render();
          });
          break;
        case "backup-cancel":
          node.addEventListener("click", () => {
            // Discard form edits: reload the live values.
            this._refreshDataTab();
          });
          break;
        case "backup-now":
          node.addEventListener("click", async () => {
            const entryId = this._entryId;
            if (!entryId || !this._hass) return;
            try {
              const res = await this._hass.connection.sendMessagePromise({
                type: D + "backup_now", entry_id: entryId,
                card_version: CARD_VERSION,
              });
              if (res && res.ok) {
                this._notice = `已立即備份：${String(res.path || "").split(/[\\/]/).pop()}。`;
              } else {
                this._notice = "立即備份跳過——儲存降級中（先修復儲存異常）";
              }
            } catch (e) {
              this._notice = "立即備份失敗：" + String((e && e.message) || e);
            }
            await this._refreshDataTab();
          });
          break;
        case "backup-download":
          node.addEventListener("click", async () => {
            const name = node.getAttribute("data-name");
            const entryId = this._entryId;
            if (!name || !entryId || !this._hass) return;
            try {
              const res = await this._hass.connection.sendMessagePromise({
                type: D + "backup_download", entry_id: entryId, name,
              });
              const blob = new Blob([res.content], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = name;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            } catch (e) {
              this._notice = "下載失敗：" + String((e && e.message) || e);
              this._render();
            }
          });
          break;
        case "backup-enabled":
          node.addEventListener("change", () => {
            if (this._backupForm) this._backupForm.enabled = node.checked;
          });
          break;
        case "backup-interval":
          node.addEventListener("input", () => {
            if (this._backupForm) this._backupForm.interval = node.value;
          });
          break;
        case "backup-keep":
          node.addEventListener("input", () => {
            if (this._backupForm) this._backupForm.keep = node.value;
          });
          break;
        case "backup-dir":
          node.addEventListener("input", () => {
            if (this._backupForm) this._backupForm.dir = node.value;
          });
          break;
        case "restore-file":
          node.addEventListener("change", () => {
            const file = node.files && node.files[0];
            this._restoreErr = "";
            this._restoreSummary = null;
            this._restoreFile = null;
            this._restoreConfirmText = "";
            if (!file) { this._render(); return; }
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const payload = JSON.parse(reader.result);
                if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
                  throw new Error("不是有效的備份物件");
                }
                if (payload.version === undefined) {
                  throw new Error("缺少 version 欄位");
                }
                const grp = payload.groups && typeof payload.groups === "object"
                  ? Object.keys(payload.groups).length : 0;
                const thr = Array.isArray(payload.thresholds) ? payload.thresholds.length : 0;
                const eg = payload.entity_groups && typeof payload.entity_groups === "object"
                  ? Object.keys(payload.entity_groups).length : 0;
                const rec = Array.isArray(payload.records) ? payload.records.length : 0;
                this._restoreFile = payload;
                this._restoreSummary = {
                  groups: grp, thresholds: thr, entity_groups: eg,
                  records: rec, version: payload.version,
                };
              } catch (e) {
                this._restoreErr = "備份檔解析失敗：" + String((e && e.message) || e);
              }
              this._render();
            };
            reader.onerror = () => {
              this._restoreErr = "讀取檔案失敗";
              this._render();
            };
            reader.readAsText(file);
          });
          break;
        case "restore-confirm":
          node.addEventListener("input", () => {
            this._restoreConfirmText = node.value;
            const btn = this._el.querySelector('[data-act="restore-go"]');
            if (btn) {
              btn.disabled = this._restoreConfirmText !== "RESTORE" || this._restoreBusy;
            }
          });
          break;
        case "restore-go":
          node.addEventListener("click", async () => {
            if (this._restoreConfirmText !== "RESTORE" || this._restoreBusy ||
                !this._restoreFile) return;
            this._restoreBusy = true;
            this._render();
            try {
              const res = await this._hass.connection.sendMessagePromise({
                type: D + "engine_restore",
                entry_id: this._entryId,
                card_version: CARD_VERSION,
                payload: this._restoreFile,
              });
              this._notice = `已還原：${res.groups} 個群組・${res.thresholds} 個門檻值・${res.entity_groups} 個實體群組。`;
              this._restoreFile = null;
              this._restoreSummary = null;
              this._restoreConfirmText = "";
              this._restoreErr = "";
              await this._loadState();
            } catch (e) {
              this._restoreErr = "還原失敗：" + String((e && (e.message) || e.code) || e);
            }
            this._restoreBusy = false;
            this._render();
          });
          break;
        case "backup-save":
          node.addEventListener("click", async () => {
            const f = this._backupForm;
            const entryId = this._entryId;
            if (!f || !entryId || !this._hass || this._backupSaving) return;
            this._backupSaving = true;
            this._render();
            try {
              // Same path as the native options flow — one source of truth;
              // actuation_enabled rides along so the D5 switch survives.
              const flow = await this._hass.callApi(
                "post", "config/config_entries/options/flow", { handler: entryId });
              await this._hass.callApi(
                "post", `config/config_entries/options/flow/${flow.flow_id}`, {
                  // D5 rides along from the live groups_list value — the
                  // options flow replaces the whole options dict.
                  actuation_enabled: Boolean(this._actuation),
                  backup_enabled: !!f.enabled,
                  backup_interval_minutes: Number(f.interval) || 360,
                  backup_keep: Number(f.keep) || 5,
                  backup_dir: String(f.dir || "").trim() ||
                    "backups/uninus_greenhouse_rule_engine",
                });
              await this._loadState();
              this._notice = "備份設定已儲存。";
            } catch (e) {
              this._notice = "儲存失敗：" + String((e && e.message) || e);
            }
            this._backupSaving = false;
            await this._refreshDataTab();
          });
          break;
        case "reload":
          node.addEventListener("click", () => this._loadEntries());
          break;
        case "save":
          node.addEventListener("click", () => this._save());
          break;
        case "add-group":
          node.addEventListener("click", () => {
            const g = emptyGroup();
            g.name = "新群組";
            this._staged.groups = this._staged.groups.concat([g]);
            this._tab = "rules";
            this._markDirty();
          });
          break;
        case "g-name":
          node.addEventListener("input", () => { G(node).name = node.value; noRerenderInput(); });
          break;
        case "g-enabled":
          node.addEventListener("change", () => { G(node).enabled = node.checked; this._markDirty(); });
          break;
        case "g-auto":
          node.addEventListener("change", () => { G(node).auto_master = node.checked; this._markDirty(); });
          break;
        case "g-lock":
          // v0.18.0: group freeze. The toggle itself always works — it is the
          // unlock path. Locking also closes any editor open inside the group.
          node.addEventListener("click", () => {
            const g = G(node);
            if (!g) return;
            g.locked = !g.locked;
            if (g.locked && (g.rules || []).some((x) => x._seq === this._openRule)) {
              this._openRule = null; // freeze closes the open editor too
            }
            this._notice = g.locked
              ? `「${g.name || "未命名"}」已鎖定——規則無法編輯、順序無法拖曳、無法新增刪除（按儲存或等自動儲存生效）`
              : `「${g.name || "未命名"}」已解鎖`;
            this._markDirty();
          });
          break;
        case "g-del":
          node.addEventListener("click", () => {
            const g = G(node);
            if (!g) return;
            if (g.locked) { // v0.18.0
              this._notice = `「${g.name || "未命名"}」已鎖定——先解鎖才能刪除群組`;
              this._render();
              return;
            }
            // v0.18.3: two-step delete confirmation — the first click arms
            // this row's button for a 5s window; only a second click inside
            // the window deletes. Armed by row index: brand-new groups can
            // lack an id, and the window is short.
            const gi = Number(node.getAttribute("data-gi"));
            const armed = this._gDelArmId === gi && Date.now() < this._gDelArmUntil;
            if (!armed) {
              this._gDelArmId = gi;
              this._gDelArmUntil = Date.now() + 5000;
              this._notice = `再按一次「⚠ 確認刪除？」才會刪除群組「${g.name || "未命名"}」（5 秒視窗，逾時自動取消）`;
              this._render();
              clearTimeout(this._gDelArmTimer);
              this._gDelArmTimer = setTimeout(() => {
                this._gDelArmId = null;
                this._gDelArmUntil = 0;
                this._render();
              }, 5300);
              return;
            }
            this._gDelArmId = null;
            this._gDelArmUntil = 0;
            clearTimeout(this._gDelArmTimer);
            if (g.id) this._deletedGroups.push(g.id);
            this._staged.groups = this._staged.groups.filter((x) => x !== g);
            this._notice = `已刪除群組「${g.name || "未命名"}」——按儲存或等自動儲存生效。`;
            this._markDirty();
          });
          break;
        case "g-tpl":
          node.addEventListener("change", () => { this._tplKey = node.value; });
          break;
        case "g-tpl-add": {
          node.addEventListener("click", () => {
            const g = G(node);
            const tpl = templateToGroup(this._tplKey);
            if (!g || !tpl) return;
            tpl.rules.forEach((r) => g.rules.push(r));
            this._notice = `已插入範本「${tpl.name}」的 ${tpl.rules.length} 條規則——填好感測器／門檻／目標後儲存。`;
            this._markDirty();
          });
          break;
        }
        case "demand-arm":
          node.addEventListener("click", () => this._demandRearm(node.getAttribute("data-target"), true));
          break;
        case "demand-disarm":
          node.addEventListener("click", () => this._demandRearm(node.getAttribute("data-target"), false));
          break;
        case "add-rule":
          node.addEventListener("click", () => {
            const g = G(node);
            if (!g) return;
            if (g.locked) { // v0.18.0
              this._notice = `「${g.name || "未命名"}」已鎖定——無法新增規則`;
              this._render();
              return;
            }
            const r = emptyRule();
            r._open = true;
            this._openRule = r._seq;
            g.rules.push(r);
            this._markDirty();
          });
          break;
        case "row-open":
          node.addEventListener("click", () => {
            const g0 = G(node);
            if (g0 && g0.locked) { // v0.18.0: frozen group — editor stays shut
              this._notice = `「${g0.name || "未命名"}」已鎖定——先點表頭「解鎖」才能編輯`;
              this._render();
              return;
            }
            const r = R(node);
            const wasOpen = this._openRule === r._seq;
            this._openRule = this._openRule === r._seq ? null : r._seq;
            // v0.16.1: closing the editor restores the base auto-save delay —
            // re-arm any pending save with it (this toggle doesn't _markDirty).
            if (wasOpen && this._openRule == null) this._scheduleAutoSave();
            this._render();
          });
          break;
        case "row-on":
          node.addEventListener("change", () => { R(node).enabled = node.checked; this._markDirty(); });
          break;
        case "rule-del":
          node.addEventListener("click", () => {
            const g = G(node);
            const r = R(node);
            if (!g || !r) return;
            if (g.locked) { // v0.18.0
              this._notice = `「${g.name || "未命名"}」已鎖定——無法刪除規則`;
              this._render();
              return;
            }
            g.rules = g.rules.filter((x) => x !== r);
            if (this._openRule === r._seq) this._openRule = null;
            this._markDirty();
          });
          break;
        case "rule-dup":
          node.addEventListener("click", () => {
            const g = G(node);
            const r = R(node);
            if (!g || !r) return;
            if (g.locked) { // v0.18.0
              this._notice = `「${g.name || "未命名"}」已鎖定——無法複製規則`;
              this._render();
              return;
            }
            const copy = duplicateRule(r);
            const base = `${r.name || "規則"}（複製）`;
            let name = base;
            let n = 2;
            while (g.rules.some((x) => (x.name || "") === name)) {
              name = `${base}${n}`;
              n += 1;
            }
            copy.name = name;
            g.rules.splice(g.rules.indexOf(r) + 1, 0, copy);
            this._openRule = copy._seq;
            this._markDirty();
          });
          break;
        case "rule-add-after":
          // v0.15.3: per-row insert — the new rule lands directly below the
          // clicked row. Order is the firewall priority (close before
          // half-open, open before half-open), so the insert position is
          // functional, not just convenient; the editor opens and the view
          // scrolls to the new row (reuses the _scrollTo {gi, ri} path).
          node.addEventListener("click", () => {
            const g = G(node);
            const src = R(node);
            if (!g || !src) return;
            if (g.locked) { // v0.18.0
              this._notice = `「${g.name || "未命名"}」已鎖定——無法插入新規則`;
              this._render();
              return;
            }
            const r = emptyRule();
            r._open = true;
            this._openRule = r._seq;
            g.rules.splice(g.rules.indexOf(src) + 1, 0, r);
            this._scrollTo = { gi: Number(node.getAttribute("data-gi")), ri: g.rules.indexOf(r) };
            this._markDirty();
          });
          break;
        case "rule-head": {
          const gi = Number(node.getAttribute("data-gi") || -1);
          const i = Number(node.getAttribute("data-i") || -1);
          node.addEventListener("dragstart", (ev) => this._onDragStart(gi, i, ev));
          node.addEventListener("dragover", (ev) => this._onDragOver(gi, i, ev));
          node.addEventListener("dragleave", () => { this._dragOver = null; });
          node.addEventListener("drop", (ev) => this._onDrop(gi, i, ev));
          node.addEventListener("dragend", () => this._resetDrag());
          this._armRowDrag(node); // v0.17.2
          break;
        }
        case "rule-drop": {
          // v0.14.1: empty-group placeholder row as drop target (append).
          const gi = Number(node.getAttribute("data-gi") || -1);
          node.addEventListener("dragover", (ev) => {
            if (this._dragGroup == null) return;
            ev.preventDefault();
            node.classList.add("drag-over");
          });
          node.addEventListener("dragleave", () => node.classList.remove("drag-over"));
          node.addEventListener("drop", (ev) => {
            ev.preventDefault();
            node.classList.remove("drag-over");
            this._dropAppendTo(gi);
            this._resetDrag();
          });
          break;
        }
        case "g-collapse": {
          // v0.15.0: fold/unfold this group's rule table (view preference).
          const gi = Number(node.getAttribute("data-gi") || -1);
          node.addEventListener("click", () => this._toggleCollapse(gi));
          break;
        }
        case "g-head": {
          // v0.14.0: the group header is a drop target that appends the
          // dragged rule to the END of this group. (v0.14.1: empty groups
          // also expose the placeholder row as a drop target — rule-drop.)
          const gi = Number(node.getAttribute("data-gi") || -1);
          node.addEventListener("dragover", (ev) => {
            if (this._dragGroup == null) return;
            ev.preventDefault();
            node.classList.add("ghead-over");
          });
          node.addEventListener("dragleave", () => node.classList.remove("ghead-over"));
          node.addEventListener("drop", (ev) => {
            ev.preventDefault();
            node.classList.remove("ghead-over");
            this._dropAppendTo(gi);
            this._resetDrag();
          });
          break;
        }
        case "dry-run":
          node.addEventListener("click", () => this._dryRun(Number(node.getAttribute("data-gi"))));
          break;
        case "q":
          node.addEventListener("input", () => {
            this._q = node.value;
            this._refocus = "q";
            this._render();
          });
          break;
        case "fstate":
          node.addEventListener("change", () => { this._fstate = node.value; this._render(); });
          break;
        case "sq":
          node.addEventListener("input", () => {
            this._sensorQuery = node.value;
            this._refocus = "sq";
            this._render();
          });
          break;
        // --- rule editor fields
        case "r-name":
          node.addEventListener("input", () => { R(node).name = node.value; noRerenderInput(); });
          break;
        case "r-enabled":
          node.addEventListener("change", () => { R(node).enabled = node.checked; this._markDirty(); });
          break;
        case "r-trigger":
          node.addEventListener("change", () => {
            const r = R(node);
            r.trigger = node.value;
            if (node.value !== "edge") r.edge_direction = "";
            this._markDirty();
          });
          break;
        case "r-edge":
          node.addEventListener("change", () => { R(node).edge_direction = node.value; this._markDirty(); });
          break;
        case "r-duration":
          node.addEventListener("input", () => { R(node).duration_seconds = node.value; noRerenderInput(); });
          break;
        case "r-cooldown":
          node.addEventListener("input", () => { R(node).cooldown = node.value; noRerenderInput(); });
          break;
        case "r-maxrt":
          node.addEventListener("input", () => {
            R(node).max_runtime_seconds = node.value === "" ? null : Number(node.value);
            noRerenderInput();
          });
          break;
        case "r-sourceloss":
          node.addEventListener("change", () => { R(node).source_loss = node.value; this._markDirty(); });
          break;
        case "c-logic":
          // v0.16.0: root AND nested groups share this handler — data-path
          // absent = root; present = the group at that path.
          node.addEventListener("change", () => {
            const r = R(node);
            if (!r) return;
            const p = node.getAttribute("data-path");
            const g = p == null ? r.conditions : condAtPath(r.conditions, _parsePath(p));
            if (!g || !Array.isArray(g.children)) return;
            g.logic = node.value === "any" ? "any" : "all";
            this._markDirty();
          });
          break;
        case "c-add": {
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            const kind = node.getAttribute("data-kind") || "compare";
            const fresh = kind === "band" ? emptyBandCondition()
              : kind === "state" ? emptyStateCondition()
                : kind === "attribute" ? emptyAttributeCondition() : emptyCondition();
            const p = node.getAttribute("data-path");
            const g = p == null ? r.conditions : condAtPath(r.conditions, _parsePath(p));
            if (!g || !Array.isArray(g.children)) return;
            g.children.push(fresh);
            this._markDirty();
          });
          break;
        }
        case "c-add-group": {
          // v0.16.0: insert a nested group pre-seeded with one compare leaf —
          // an empty group would immediately fail validation (dead end).
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            const p = node.getAttribute("data-path");
            const path = _parsePath(p);
            if (path.length >= 7) return; // groups live at path length <= 7 (validateCond errors at depth >= 8)
            const g = p == null ? r.conditions : condAtPath(r.conditions, path);
            if (!g || !Array.isArray(g.children)) return;
            g.children.push({ logic: "all", children: [emptyCondition()] });
            this._markDirty();
          });
          break;
        }
        case "c-kind":
          node.addEventListener("change", () => {
            const r = R(node);
            if (!r) return;
            const path = _parsePath(node.getAttribute("data-path"));
            const old = condAtPath(r.conditions, path);
            if (!old) return;
            const kind = node.value;
            const fresh = kind === "band" ? emptyBandCondition()
              : kind === "state" ? emptyStateCondition()
                : kind === "attribute" ? emptyAttributeCondition() : emptyCondition();
            fresh.sensor = old.sensor || "";
            fresh._seq = old._seq;
            const parent = condParentAt(r.conditions, path);
            const idx = path[path.length - 1];
            if (parent && Array.isArray(parent.children) && idx >= 0 && idx < parent.children.length) {
              parent.children[idx] = fresh;
              this._markDirty();
            }
          });
          break;
        case "c-op":
          node.addEventListener("change", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            c.op = node.value;
            this._markDirty();
          });
          break;
        case "c-zone":
          node.addEventListener("change", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            c.zone = node.value;
            this._markDirty();
          });
          break;
        case "c-src": {
          node.addEventListener("change", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            const key = node.getAttribute("data-t") || "target";
            const fresh = { source: node.value, threshold_id: "", entity: "", value: "" };
            if (key === "low") c.low = fresh;
            else if (key === "high") c.high = fresh;
            else c.target = fresh;
            this._markDirty();
          });
          break;
        }
        case "c-th":
          node.addEventListener("change", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            const key = node.getAttribute("data-t") || "target";
            const slot = key === "low" ? "low" : key === "high" ? "high" : "target";
            if (!c[slot]) return;
            c[slot].threshold_id = node.value;
            this._markDirty();
          });
          break;
        case "c-val":
          node.addEventListener("input", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            const key = node.getAttribute("data-t");
            if (key) {
              const slot = key === "low" ? "low" : key === "high" ? "high" : "target";
              if (!c[slot]) return;
              c[slot].value = node.value;
            } else {
              c.value = node.value;
            }
            noRerenderInput();
          });
          break;
        case "c-attr":
          // v0.23.0: attribute-name field of attribute conditions —
          // plain text input, no re-render while typing.
          node.addEventListener("input", () => {
            const r = R(node);
            const c = r && condAtPath(r.conditions, _parsePath(node.getAttribute("data-path")));
            if (!c) return;
            c.attr = node.value;
            noRerenderInput();
          });
          break;
        case "c-del":
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r) return;
            removeCondAt(r.conditions, _parsePath(node.getAttribute("data-path")));
            this._markDirty();
          });
          break;
        // --- action fields
        case "a-add":
          node.addEventListener("click", () => {
            R(node).actions.push(emptyAction());
            this._markDirty();
          });
          break;
        case "a-del":
          node.addEventListener("click", () => {
            const r = R(node);
            const j = Number(node.getAttribute("data-j"));
            r.actions = r.actions.filter((_, k) => k !== j);
            this._markDirty();
          });
          break;
        case "a-kind":
          node.addEventListener("change", () => {
            const r = R(node);
            // v0.15.2: reset the action's data on kind switch — fields left
            // by the previous kind are invisible in the form but used to
            // persist into the saved payload (position=50 residue on
            // cover_open). Only the new kind's own fields survive.
            resetActionDataForKind(
              r.actions[Number(node.getAttribute("data-j"))], node.value);
            this._markDirty();
          });
          break;
        case "a-service":
          node.addEventListener("input", () => {
            const r = R(node);
            const j = Number(node.getAttribute("data-j"));
            r.actions[j].service = node.value;
            noRerenderInput();
            // v0.19.0: debounced targeted refresh of the hint row — a full
            // re-render would drop focus from this input mid-typing. Re-resolve
            // the staged action inside the timer (the captured reference may
            // be stale after an auto-save re-sync replaced the arrays).
            const gi = Number(node.getAttribute("data-gi"));
            const ri = Number(node.getAttribute("data-i"));
            clearTimeout(this._svcHintTimer);
            this._svcHintTimer = setTimeout(() => {
              const g2 = this._staged.groups[gi];
              const a = g2 && g2.rules[ri] && g2.rules[ri].actions[j];
              const box = this._el.querySelector(`[data-svc-hints="${gi}:${ri}:${j}"]`);
              if (box && a) box.innerHTML = this._svcHintsHtml(a, gi, ri, j);
            }, 350);
          });
          break;
        case "a-event":
          node.addEventListener("input", () => {
            R(node).actions[Number(node.getAttribute("data-j"))].event_type = node.value;
            noRerenderInput();
          });
          break;
        case "a-pos":
          node.addEventListener("input", () => {
            const a = R(node).actions[Number(node.getAttribute("data-j"))];
            a.data = {...(a.data || {}), position: node.value === "" ? "" : Number(node.value)};
            noRerenderInput();
          });
          break;
        case "a-delay":
          node.addEventListener("input", () => {
            R(node).actions[Number(node.getAttribute("data-j"))].delay_after = node.value;
            noRerenderInput();
          });
          break;
        case "a-ofail":
          node.addEventListener("change", () => {
            R(node).actions[Number(node.getAttribute("data-j"))].on_failure = node.value;
            this._markDirty();
          });
          break;
        case "a-data":
          node.addEventListener("input", () => {
            R(node).actions[Number(node.getAttribute("data-j"))].data = parseDataLines(node.value);
            noRerenderInput();
          });
          break;
        // --- thresholds
        case "add-threshold":
          node.addEventListener("click", () => {
            this._staged.thresholds = this._staged.thresholds.concat([emptyThreshold()]);
            this._markDirty();
          });
          break;
        case "th-del": {
          node.addEventListener("click", () => {
            // indexes on the row are positions in the FILTERED (non-adopted)
            // list — map back to the staged array.
            const t = this._staged.thresholds.filter((x) => !x.adopted)[Number(node.getAttribute("data-i"))];
            if (!t) return;
            // v0.18.1: a threshold referenced by any rule condition cannot be
            // deleted (mirror of the eg-del guard) — deleting it would leave
            // dangling threshold_id references behind.
            const usage = thresholdUsage(this._staged.thresholds, this._staged.groups);
            const refs = usage[t.id] || [];
            if (refs.length) {
              const rules = [...new Set(refs.map((x) => `${x.groupName}／${x.ruleName}`))];
              this._notice = `「${t.name || t.id}」仍被 ${rules.length} 條規則引用：${rules.join("、")}——請先移除引用。`;
              this._render();
              return;
            }
            this._staged.thresholds = this._staged.thresholds.filter((x) => x !== t);
            this._markDirty();
          });
          break;
        }
        case "th-name": case "th-unit": case "th-value":
        case "th-min": case "th-max": case "th-step": {
          const key = {"th-name": "name", "th-unit": "unit", "th-value": "value", "th-min": "min", "th-max": "max", "th-step": "step"}[act];
          node.addEventListener("input", () => {
            const t = this._staged.thresholds.filter((x) => !x.adopted)[Number(node.getAttribute("data-i"))];
            if (t) t[key] = node.value;
            noRerenderInput();
          });
          break;
        }
        case "th-export":
          node.addEventListener("change", () => {
            const t = this._staged.thresholds.filter((x) => !x.adopted)[Number(node.getAttribute("data-i"))];
            if (t) t.exported = node.checked;
            this._markDirty();
          });
          break;
        case "ad-value":
          node.addEventListener("change", () =>
            this._saveAdoptedValue(Number(node.getAttribute("data-i")), node.value));
          break;
        // --- records
        case "rec-filter":
          node.addEventListener("click", () => {
            this._recFilter = node.getAttribute("data-f") || "all";
            this._recPage = 1; // v0.28.0: a new filter restarts pagination
            this._render();
          });
          break;
        case "rec-q": {
          // v0.26.0: records string search. IME-safe: while a composition
          // is in flight (zh-Hant input is the primary use here) the
          // re-render is skipped — it would destroy the composing input —
          // and applied once on compositionend. _refocus restores focus
          // and the caret (same pattern as the 規則鏈 -filter box).
          const applyRecQ = () => {
            this._recQuery = node.value;
            this._recPage = 1; // v0.28.0: a new query restarts pagination
            this._refocus = "recq";
            this._render();
          };
          node.addEventListener("input", (ev) => {
            if (ev.isComposing) return;
            applyRecQ();
          });
          node.addEventListener("compositionend", applyRecQ);
          break;
        }
        case "rec-refresh":
          node.addEventListener("click", () => this._loadState());
          break;
        // v0.28.0: records pagination. The page number is session state and
        // the clamped value is re-rendered, so out-of-range clicks are safe.
        case "rec-page":
          node.addEventListener("click", () => {
            if (node.disabled) return;
            const cur = paginateList(this._recFilteredList(), this._recPage, this._recPageSize);
            const p = node.getAttribute("data-p");
            if (p === "first") this._recPage = 1;
            else if (p === "prev") this._recPage = cur.page - 1;
            else if (p === "next") this._recPage = cur.page + 1;
            else if (p === "last") this._recPage = cur.pageCount;
            this._render();
            this._recScrollTop();
          });
          break;
        case "rec-page-size":
          node.addEventListener("change", () => {
            this._recPageSize = recPageSizeFromSaved(node.value);
            this._recPage = 1;
            try { localStorage.setItem(REC_PAGE_SIZE_KEY, String(this._recPageSize)); } catch { /* ignore */ }
            this._render();
            this._recScrollTop();
          });
          break;
        // --- io
        case "io-scope":
          node.addEventListener("change", () => {
            this._ioScope = node.value;
            if (this._ioScope === "custom" && !this._ioCustomIds.length) {
              this._ioCustomIds = (this._staged.groups || []).map((g) => g.id);
            }
            if (this._ioScope === "one" && !this._ioGroup && this._staged.groups?.length) {
              this._ioGroup = this._staged.groups[0].id;
            }
            this._render();
          });
          break;
        case "io-group":
          node.addEventListener("change", () => { this._ioGroup = node.value; this._render(); });
          break;
        case "io-custom":
          node.addEventListener("change", () => {
            this._ioCustomIds = this._ioCustomIds.filter((id) => id !== node.value);
            if (node.checked) this._ioCustomIds.push(node.value);
            this._render();
          });
          break;
        case "io-thmode":
          node.addEventListener("change", () => { this._ioThresholdMode = node.value; this._render(); });
          break;
        case "io-mode":
          node.addEventListener("change", () => {
            if (this._ioImport) this._ioImport.mode = node.value;
            this._ioReplaceConfirm = ""; // v0.24.0: mode switch restarts the gate
            this._render();
          });
          break;
        case "io-replace-confirm":
          // v0.24.0: targeted button update only — a full re-render would
          // destroy the input's focus mid-typing (card discipline).
          node.addEventListener("input", () => {
            this._ioReplaceConfirm = node.value;
            const btn = this._el.querySelector('[data-act="io-import"]');
            if (btn) {
              btn.disabled = !replaceImportGate(
                this._ioImport && this._ioImport.mode, this._ioReplaceConfirm).ok;
            }
          });
          break;
        case "io-export":
          node.addEventListener("click", () => this._exportBundle());
          break;
        case "io-pick":
          node.addEventListener("click", () => {
            const f = this._el.querySelector('[data-act="io-file"]');
            if (f) f.click();
          });
          break;
        case "io-file":
          node.addEventListener("change", () => this._readImportFile(node));
          break;
        case "io-import":
          node.addEventListener("click", () => this._importBundle());
          break;
        case "io-cancel":
          node.addEventListener("click", () => {
            this._ioImport = null;
            this._ioReplaceConfirm = ""; // v0.24.0
            this._render();
          });
          break;
        case "ops-more":
          node.addEventListener("click", () => {
            this._opsShown = (this._opsShown || 20) + 50; // v0.25.0
            this._render();
          });
          break;
        case "ops-refresh":
          node.addEventListener("click", async () => {
            try {
              const res = await this._hass.connection.sendMessagePromise({
                type: D + "ops_list", entry_id: this._entryId, limit: 500,
              });
              this._ops = (res && res.ops) || [];
            } catch (e) {
              /* keep the stale list when the fetch fails */
            }
            this._render();
          });
          break;
        case "io-paste-go":
          // v0.12.0: paste-based import preview — same flow as the file
          // path (stats + warnings + mode radios + confirm), merge default.
          node.addEventListener("click", () => {
            const ta = this._el.querySelector('[data-act="io-paste"]');
            const text = ta ? String(ta.value || "").trim() : "";
            // v0.12.1: keep the pasted text sticky across the preview
            // re-render (and on parse failure, so it can be fixed in place).
            this._ioPasteText = text;
            if (!text) {
              this._notice = "請先貼上要匯入的 JSON。";
              this._render();
              return;
            }
            let bundle;
            try {
              bundle = JSON.parse(text);
            } catch (e) {
              this._ioImport = {
                groups: 0, rules: 0, thresholds: 0,
                warnings: ["JSON 解析失敗：" + ((e && e.message) || String(e))],
              };
              this._render();
              return;
            }
            this._ioImport = this._previewImportBundle(bundle, "貼上", "merge");
            this._render();
          });
          break;
        // --- about / templates / m8
        case "tpl-add":
          node.addEventListener("click", () => {
            const g = templateToGroup(node.getAttribute("data-key"));
            if (!g) return;
            this._staged.groups = this._staged.groups.concat([g]);
            this._tab = "rules";
            this._notice = `已新增範本群組「${g.name}」——填好感測器／門檻／目標後儲存。`;
            this._markDirty();
          });
          break;
        // --- condition moves (v0.17.0)
        case "cond-up":
        case "cond-down": {
          node.addEventListener("click", () => {
            const r = R(node);
            if (!r || !r.conditions) return;
            const path = _parsePath(node.getAttribute("data-path"));
            const parent = condParentAt(r.conditions, path);
            if (!parent || !Array.isArray(parent.children)) return;
            const idx = path[path.length - 1];
            const to = act === "cond-up" ? idx - 1 : idx + 1;
            if (to < 0 || to >= parent.children.length) return;
            if (moveCondAt(r.conditions, path, path.slice(0, -1), to)) this._markDirty();
          });
          break;
        }
        case "cond-move": {
          node.addEventListener("click", () => {
            const gi = Number(node.getAttribute("data-gi"));
            const ri = Number(node.getAttribute("data-i"));
            const path = _parsePath(node.getAttribute("data-path"));
            const m = this._condMoveMenu;
            this._condMoveMenu = (m && m.gi === gi && m.ri === ri && _pathsEq(m.path, path))
              ? null : { gi, ri, path };
            this._render();
          });
          break;
        }
        case "cond-mv": {
          node.addEventListener("click", () => {
            const r = R(node);
            const m = this._condMoveMenu;
            if (!r || !r.conditions || !m) return;
            const toPath = _parsePath(node.getAttribute("data-path"));
            const g = toPath.length ? condAtPath(r.conditions, toPath) : r.conditions;
            if (!g || !Array.isArray(g.children)) return;
            this._condMoveMenu = null;
            if (moveCondAt(r.conditions, m.path, toPath, g.children.length)) this._markDirty();
            else this._render();
          });
          break;
        }
        case "cond-mv-cancel": {
          node.addEventListener("click", () => {
            this._condMoveMenu = null;
            this._render();
          });
          break;
        }
        default:
          break;
      }
    });
    // v0.17.0: condition drag & drop — rows and the root drop area carry
    // data-condrow / data-condroot (not data-act), so bind them in a second
    // pass (same state-based pattern as the rule-row drag).
    this._el.querySelectorAll("[data-condrow]").forEach((node) => {
      const gi = Number(node.getAttribute("data-gi"));
      const ri = Number(node.getAttribute("data-i"));
      node.addEventListener("dragstart", (ev) => this._onCondDragStart(node, gi, ri, ev));
      node.addEventListener("dragover", (ev) => this._onCondDragOver(node, gi, ri, ev));
      node.addEventListener("drop", (ev) => this._onCondDropRow(node, gi, ri, ev));
      node.addEventListener("dragend", () => this._resetCondDrag());
      this._armRowDrag(node); // v0.17.2
    });
    this._el.querySelectorAll("[data-condroot]").forEach((node) => {
      const gi = Number(node.getAttribute("data-gi"));
      const ri = Number(node.getAttribute("data-i"));
      node.addEventListener("dragover", (ev) => this._onCondRootDragOver(node, gi, ri, ev));
      node.addEventListener("drop", (ev) => this._onCondRootDrop(node, gi, ri, ev));
    });
  }

  _stageEnt(kind, gi, ri, addr, t, value) {
    const r = this._staged.groups[gi]?.rules[ri];
    if (!r) return;
    if (kind === "sensor" || kind === "ent") {
      // v0.16.0: condition fields carry a path (string, nested-aware);
      // a legacy numeric addr still resolves through the flat children array.
      const c = typeof addr === "string"
        ? condAtPath(r.conditions, _parsePath(addr))
        : r.conditions.children[addr];
      if (!c) return;
      if (kind === "sensor") { c.sensor = value; return; }
      const slot = t === "low" ? "low" : t === "high" ? "high" : "target";
      if (c[slot]) c[slot].entity = value;
      return;
    }
    const j = addr;
    if (kind === "actgroup") {
      r.actions[j].group = value;
      r.actions[j].target = ""; // mutual exclusion (★1)
      r.actions[j]._tmode = "group";
    } else {
      r.actions[j].target = value;
      r.actions[j].group = ""; // mutual exclusion (★1)
      r.actions[j]._tmode = "entity";
    }
  }

  _loadRecents() {
    try {
      const raw = localStorage.getItem(ecRecentsKey());
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  }

  _pushRecent(id) {
    if (!id) return;
    try {
      localStorage.setItem(ecRecentsKey(), JSON.stringify(epPushRecent(this._loadRecents(), id)));
    } catch { /* storage blocked (private mode etc.) */ }
  }

  // ------------------------------------------------ v0.19.0 service picker
  // 呼叫服務 assistance — catalog rebuilt from the LIVE hass.services
  // registry on every call (read-only; zero engine changes). svcCatalog
  // accepts both the plain domain map (HA 2026.12+) and the older
  // `.domains` wrapper, and skips malformed entries.

  _svcCatalog() {
    return svcCatalog(this._hass && this._hass.services);
  }

  _loadSvcRecents() {
    try {
      const raw = localStorage.getItem(ecSvcRecentsKey());
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  }

  _pushSvcRecent(id) {
    if (!id) return;
    try {
      localStorage.setItem(ecSvcRecentsKey(), JSON.stringify(epPushRecent(this._loadSvcRecents(), id)));
    } catch { /* storage blocked (private mode etc.) */ }
  }

  // Delegated svc-ins chip click (see _bind): known-field / placeholder chip
  // → insert into the action's data textarea at the caret. Targeted DOM
  // update only — the staged data re-parses from the textarea (same contract
  // as the a-data input handler), so serialization is untouched. All chip
  // content was escaped at render time (card-wide innerHTML contract).
  _onSvcInsClick(chip) {
    const gi = Number(chip.getAttribute("data-gi"));
    const ri = Number(chip.getAttribute("data-i"));
    const j = Number(chip.getAttribute("data-j"));
    const g = this._staged.groups[gi];
    const r = g && g.rules[ri];
    if (!r || !r.actions[j]) return;
    const ta = this._el.querySelector(
      `[data-act="a-data"][data-gi="${gi}"][data-i="${ri}"][data-j="${j}"]`);
    if (!ta) return;
    const key = chip.getAttribute("data-ins-key");
    const res = key != null && key !== ""
      ? svcInsertKeyAtCursor(ta.value, ta.selectionStart, ta.selectionEnd, key)
      : svcInsertAtCursor(ta.value, ta.selectionStart, ta.selectionEnd,
          chip.getAttribute("data-ins-text") || "");
    ta.value = res.text;
    r.actions[j].data = parseDataLines(ta.value);
    // Same dirty + auto-save + save-button contract as noRerenderInput in
    // _bind (the delegated listener lives outside that closure).
    this._dirty = true;
    this._scheduleAutoSave();
    const sv = this._el.querySelector('[data-act="save"]');
    if (sv) sv.textContent = "儲存 ●";
    ta.focus();
    ta.setSelectionRange(res.start, res.end);
  }

  // Hint row above the service_call data textarea: known-field chips (click
  // inserts `key=`), placeholder chips, or the degraded states — unknown
  // service (amber warning, NON-blocking: the integration may load later),
  // no field metadata (note line), registry not loaded yet (neutral).
  // All dynamic values pass through esc() (card-wide innerHTML contract).
  _svcHintsHtml(a, gi, ri, j) {
    const svc = String((a && a.service) || "").trim();
    const cat = this._svcCatalog();
    const attrs = `data-gi="${gi}" data-i="${ri}" data-j="${j}"`;
    let html = "";
    if (!svc) {
      html += `<div class="svc-chip-row"><span class="muted">選擇服務後，此處會列出它的已知欄位（點擊插入）。</span></div>`;
    } else if (!cat || !Object.keys(cat).length) {
      html += `<div class="svc-chip-row"><span class="svc-note">（服務註冊表尚未載入——欄位提示暫不可用）</span></div>`;
    } else {
      const e = svcFind(cat, svc);
      if (!e) {
        // Format-invalid ids are owned by the save-time validation error —
        // don't double up; only well-formed but unknown ids get the warning.
        if (/^[a-z0-9_]+\.[a-z0-9_]+$/.test(svc)) {
          html += `<div class="svc-warn">⚠ 未在目前服務註冊表找到——若提供此服務的整合尚未載入，呼叫會失敗。格式合法、可儲存（不阻擋）。</div>`;
        }
      } else if (!e.fields.length) {
        html += `<div class="svc-chip-row"><span class="svc-note">此服務未發布欄位中繼資料——資料仍可自由輸入。</span></div>`;
      } else {
        const chips = e.fields.map((f) => {
          const tip = [f.required ? "必填" : "", f.example ? `範例：${f.example}` : "", f.description]
            .filter(Boolean).join(" · ");
          return `<button type="button" class="svc-fchip${f.required ? " req" : ""}" data-act="svc-ins" data-ins-key="${esc(f.key)}" ${attrs} title="${esc(tip)}">${esc(f.key)}${f.required ? "*" : ""}</button>`;
        }).join("");
        html += `<div class="svc-chip-row"><span class="lbl">已知欄位（點擊插入 key=）：</span>${chips}</div>`;
      }
    }
    const ph = PLACEHOLDER_KEYS.map((k) =>
      `<button type="button" class="ph-chip" data-act="svc-ins" data-ins-text="{${esc(k)}}" ${attrs} title="插入 {${esc(k)}}">{${esc(k)}}</button>`).join("");
    html += `<div class="svc-chip-row"><span class="lbl">佔位符（點擊插入遊標處）：</span>${ph}</div>`;
    return html;
  }

  _renderSvcPicker() {
    const p = this._picker;
    const anchor = this._el.querySelector(
      `[data-act="ep-open"][data-kind="svc"][data-gi="${p.gi}"][data-i="${p.ri}"][data-j="${p.addr}"]`);
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const cat = this._svcCatalog();
    const total = svcFlat(cat).length;
    const backdrop = document.createElement("div");
    backdrop.className = "ep-backdrop";
    backdrop.addEventListener("click", () => this._closePicker());
    const pop = document.createElement("div");
    pop.className = "ep-pop";
    const chips = [`<button type="button" class="ep-chip${p.domain === "all" ? " on" : ""}" data-ep-domain="all">全部 ${total}</button>`];
    for (const dc of svcDomainChips(cat)) {
      chips.push(`<button type="button" class="ep-chip${p.domain === dc.domain ? " on" : ""}" data-ep-domain="${esc(dc.domain)}">${esc(dc.domain)} ${dc.count}</button>`);
    }
    // The service input is already free-text editable — the footer is a
    // keyboard hint, not a 手動輸入 link (entity-picker pattern, adapted).
    pop.innerHTML = `<input class="ep-search" data-ep="search" placeholder="搜尋服務…（如：notify、line、message）" value="${esc(p.query)}">
      <div class="ep-chips hscroll">${chips.join("")}</div><div class="ep-list"></div>
      <div class="ep-foot">↑↓ 選擇 ・ Enter 確認 ・ Esc 關閉 ・ 輸入框本就可直接手動輸入</div>`;
    this.shadowRoot.appendChild(backdrop);
    this.shadowRoot.appendChild(pop);
    const search = pop.querySelector('[data-ep="search"]');
    search.addEventListener("input", () => { p.query = search.value; p.act = ""; this._renderSvcPickerList(pop); });
    search.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { this._closePicker(); return; }
      const rows = [...pop.querySelectorAll("[data-ep-pick]")];
      if (!rows.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        let i = rows.findIndex((r) => r.getAttribute("data-ep-pick") === p.act);
        i = ev.key === "ArrowDown" ? (i + 1) % rows.length : (i <= 0 ? rows.length - 1 : i - 1);
        p.act = rows[i].getAttribute("data-ep-pick");
        rows.forEach((r) => r.classList.toggle("act", r.getAttribute("data-ep-pick") === p.act));
        rows[i].scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        const pickId = rows.some((r) => r.getAttribute("data-ep-pick") === p.act)
          ? p.act
          : rows[0].getAttribute("data-ep-pick");
        this._pickerPickSvc(pickId);
      }
    });
    pop.querySelectorAll("[data-ep-domain]").forEach((btn) =>
      // Route through _renderPicker so the stale backdrop/pop is removed
      // first (same as the entity picker's chip handler) — calling
      // _renderSvcPicker directly would stack duplicate popups.
      btn.addEventListener("click", () => { p.domain = btn.getAttribute("data-ep-domain"); this._renderPicker(); }));
    this._renderSvcPickerList(pop);
    // Position AFTER the content exists (same discipline as the entity
    // picker — measure the real popup height, flip on viewport overflow).
    const popH = pop.offsetHeight || 440;
    const top = rect.bottom + popH + 8 > window.innerHeight
      ? Math.max(8, rect.top - popH - 4)
      : rect.bottom + 4;
    pop.style.top = top + "px";
    pop.style.left = Math.min(rect.left, window.innerWidth - 442) + "px";
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  }

  _renderSvcPickerList(pop) {
    const p = this._picker;
    const listEl = pop.querySelector(".ep-list");
    if (!p || !listEl) return;
    const cat = this._svcCatalog();
    let cands = svcCandidates(cat, p.query);
    if (p.domain && p.domain !== "all") cands = cands.filter((c) => c.domain === p.domain);
    const current = this._pickerSvcCurrent();
    const q = String(p.query || "").trim();
    const mark = (text) => {
      const t = String(text == null ? "" : text);
      if (!q) return esc(t);
      const i = t.toLowerCase().indexOf(q.toLowerCase());
      if (i < 0) return esc(t);
      return `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + q.length))}</mark>${esc(t.slice(i + q.length))}`;
    };
    const rowHtml = (c) => {
      const sub = svcRowSub(c);
      const badge = c.fields.length
        ? `<span class="ep-stb">${c.fields.length} 欄位</span>`
        : `<span class="ep-stb dim">無欄位中繼資料</span>`;
      const resp = c.responseRequired
        ? `<span class="ep-stb resp" title="此服務聲明必須回應；引擎目前不擷取回應內容">需回應</span>`
        : "";
      return `<button type="button" class="ep-row svc${c.id === current ? " current" : ""}${c.id === p.act ? " act" : ""}" data-ep-pick="${esc(c.id)}">`
        + `<span class="ep-ic">⚙</span>`
        + `<span class="ep-tx"><span class="ep-n">${mark(c.id)}</span>${sub ? `<span class="ep-i">${mark(sub)}</span>` : ""}</span>`
        + resp + badge + `</button>`;
    };
    const grouped = p.domain === "all" && !q;
    let html = "";
    let shown = 0;
    if (grouped) {
      const byId = new Map(cands.map((c) => [c.id, c]));
      const rec = this._loadSvcRecents().map((id) => byId.get(id)).filter(Boolean);
      if (rec.length) {
        html += `<div class="ep-gh">最近使用</div>`;
        for (const c of rec) { if (shown >= 200) break; html += rowHtml(c); shown += 1; }
      }
      // Domain groups in count-desc order; recents also remain inside their
      // own domain group (same fidelity rule as the entity picker).
      for (const dc of svcDomainChips(cat)) {
        const inDom = cands.filter((c) => c.domain === dc.domain);
        if (!inDom.length) continue;
        html += `<div class="ep-gh">${esc(dc.domain)}（${inDom.length}）</div>`;
        for (const c of inDom) { if (shown >= 200) break; html += rowHtml(c); shown += 1; }
      }
    } else {
      for (const c of cands) { if (shown >= 200) break; html += rowHtml(c); shown += 1; }
    }
    if (!shown) {
      html = `<div class="ep-empty">沒有符合的服務——輸入框仍可手動填 domain.name。</div>`;
    } else if (cands.length > shown) {
      html += `<div class="ep-empty">還有 ${cands.length - shown} 個——請縮小搜尋範圍。</div>`;
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll("[data-ep-pick]").forEach((row) =>
      row.addEventListener("click", () => this._pickerPickSvc(row.getAttribute("data-ep-pick"))));
  }

  _pickerSvcCurrent() {
    const p = this._picker;
    if (!p) return "";
    const g = this._staged.groups[p.gi];
    const r = g && g.rules[p.ri];
    return (r && r.actions[p.addr] && r.actions[p.addr].service) || "";
  }

  _pickerPickSvc(id) {
    const p = this._picker;
    if (!p) return;
    const g = this._staged.groups[p.gi];
    const r = g && g.rules[p.ri];
    if (!r || !r.actions[p.addr]) return;
    r.actions[p.addr].service = id;
    this._pushSvcRecent(id);
    this._closePicker();
    // Explicit pick → full re-render is fine (same as an entity pick): the
    // hint row's field chips must follow the newly selected service.
    this._markDirty();
  }

  // 方案1 field: pill (domain icon + name + mono id + state chip + ✕ clear),
  // manual entity_id input, or clickable placeholder — per approved mockup.
  _entField(kind, gi, ri, addr, t, value, placeholder) {
    // addr: number = flat index (actions → data-j); string = condition path
    // (dot-joined child indices → data-path, v0.16.0 nested editing).
    const isPath = typeof addr === "string";
    const key = `${kind}:${gi}:${ri}:${addr}:${t || ""}`;
    const attrs = `data-kind="${kind}" data-gi="${gi}" data-i="${ri}" ${isPath ? `data-path="${addr}"` : `data-j="${addr}"`}${t ? ` data-t="${t}"` : ""}`;
    if (this._manualEnt === key) {
      return `<input class="txt ep-manual" data-act="ep-manual" ${attrs} value="${esc(value)}" placeholder="entity_id（Enter 確認・Esc 取消）">`;
    }
    if (!value) {
      return `<span class="ep-pill ep-pill-empty" data-act="ep-open" ${attrs} title="${esc(placeholder)}"><span class="ep-ph">${esc(placeholder)}</span></span>`;
    }
    const st = this._hass?.states?.[value] || null;
    const domain = String(value).split(".")[0];
    const chip = st ? epStateChip(st.state) : { cls: "un", text: "?" };
    const unit = st?.attributes?.unit_of_measurement ? ` ${st.attributes.unit_of_measurement}` : "";
    const name = st ? (st.attributes?.friendly_name || value) : value;
    const miss = !st;
    return `<span class="ep-pill${miss ? " miss" : ""}" data-act="ep-open" ${attrs} title="${esc(value)}">`
      + `<span class="ep-ic ${esc(domain)}">${epDomainIcon(domain)}</span>`
      + `<span class="ep-nm">${miss ? "⚠ " : ""}${esc(name)}</span>`
      + `<span class="ep-mono">${esc(value)}</span>`
      + `<span class="ep-stb ${chip.cls}">${esc(chip.text)}${esc(unit)}</span>`
      + `<span class="ep-x" data-act="ep-clear" ${attrs} title="清除">✕</span></span>`;
  }

  _closePicker() {
    this._picker = null;
    this.shadowRoot.querySelectorAll(".ep-backdrop, .ep-pop").forEach((n) => n.remove());
  }

  _pickerCurrentValue() {
    const p = this._picker;
    if (!p) return "";
    if (p.kind === "query") return ""; // free-text query — no single current value
    const g = this._staged.groups[p.gi];
    if (!g) return "";
    const r = g.rules[p.ri];
    if (!r) return "";
    if (p.kind === "sensor" || p.kind === "ent") {
      // v0.16.0: condition fields are path-addressed (nested-aware).
      const c = typeof p.addr === "string"
        ? condAtPath(r.conditions, _parsePath(p.addr))
        : r.conditions.children[p.addr];
      if (!c) return "";
      if (p.kind === "sensor") return c.sensor || "";
      const slot = p.t === "low" ? "low" : p.t === "high" ? "high" : "target";
      return c[slot]?.entity || "";
    }
    return r.actions[p.addr]?.target || "";
  }

  _renderPicker() {
    this.shadowRoot.querySelectorAll(".ep-backdrop, .ep-pop").forEach((n) => n.remove());
    const p = this._picker;
    if (!p) return;
    // v0.19.0: the service picker is registry-fed (hass.services) with its
    // own row shape — separate render path; the entity path stays untouched.
    if (p.kind === "svc") { this._renderSvcPicker(); return; }
    const addrSel = typeof p.addr === "string" ? `[data-path="${p.addr}"]` : `[data-j="${p.addr}"]`;
    const anchor = this._el.querySelector(
      `[data-act="ep-open"][data-kind="${p.kind}"][data-gi="${p.gi}"][data-i="${p.ri}"]${addrSel}${p.t ? `[data-t="${p.t}"]` : ""}`);
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const domains = (p.kind === "act" || p.kind === "egmembers") ? ACT_PICKER_DOMAINS
      : p.kind === "query" || p.kind === "actgroup" ? [] : CONDITION_PICKER_DOMAINS;
    const all = entityCandidates(this._hass?.states || {}, domains, "");
    const counts = new Map();
    for (const c of all) counts.set(c.domain, (counts.get(c.domain) || 0) + 1);
    const present = [
      ...domains.filter((d) => counts.has(d)),
      ...[...counts.keys()].filter((d) => !domains.includes(d)).sort(),
    ];
    const backdrop = document.createElement("div");
    backdrop.className = "ep-backdrop";
    backdrop.addEventListener("click", () => this._closePicker());
    const pop = document.createElement("div");
    pop.className = "ep-pop";
    const chipHtml = (d, n, label) =>
      `<button type="button" class="ep-chip${p.domain === d ? " on" : ""}" data-ep-domain="${esc(d)}">${esc(label)} ${n}</button>`;
    const chips = [];
    if (p.kind !== "actgroup") {
      chips.push(chipHtml("all", all.length, "全部"));
      for (const d of present) chips.push(chipHtml(d, counts.get(d), epDomainLabel(d).split("・")[0]));
    }
    const foot = p.kind === "query" || p.kind === "actgroup"
      ? ""
      : p.kind === "egmembers"
        ? `<div class="ep-foot"><input class="ep-manual-in" data-ep="eg-manual" placeholder="手動輸入 entity_id，Enter 加入所選"><span style="flex:1"></span><button type="button" class="btn" data-ep="eg-commit">新增所選（${p.sel.size}）</button></div>`
        : `<div class="ep-foot"><a data-ep="manual">⌨ 手動輸入 entity_id</a></div>`;
    pop.innerHTML = `<input class="ep-search" data-ep="search" placeholder="搜尋名稱或 ID…（如：北1、rain、bei）" value="${esc(p.query)}">
      <div class="ep-chips">${chips.join("")}</div><div class="ep-list"></div>${foot}`;
    this.shadowRoot.appendChild(backdrop);
    this.shadowRoot.appendChild(pop);
    const search = pop.querySelector('[data-ep="search"]');
    search.addEventListener("input", () => { p.query = search.value; p.act = ""; this._renderPickerList(pop); });
    search.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { this._closePicker(); return; }
      const rows = [...pop.querySelectorAll("[data-ep-pick]")];
      if (!rows.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        let i = rows.findIndex((r) => r.getAttribute("data-ep-pick") === p.act);
        i = ev.key === "ArrowDown"
          ? (i + 1) % rows.length
          : (i <= 0 ? rows.length - 1 : i - 1);
        p.act = rows[i].getAttribute("data-ep-pick");
        rows.forEach((r) => r.classList.toggle("act", r.getAttribute("data-ep-pick") === p.act));
        rows[i].scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        const pickId = rows.some((r) => r.getAttribute("data-ep-pick") === p.act)
          ? p.act
          : rows[0].getAttribute("data-ep-pick");
        this._pickerPick(pickId);
      }
    });
    pop.querySelectorAll("[data-ep-domain]").forEach((btn) =>
      btn.addEventListener("click", () => { p.domain = btn.getAttribute("data-ep-domain"); this._renderPicker(); }));
    const man = pop.querySelector('[data-ep="manual"]');
    if (man) man.addEventListener("click", () => {
      this._manualPrev = this._pickerCurrentValue();
      this._manualEnt = `${p.kind}:${p.gi}:${p.ri}:${p.addr}:${p.t || ""}`;
      this._closePicker();
      this._render();
      const addrSel = typeof p.addr === "string" ? `[data-path="${p.addr}"]` : `[data-j="${p.addr}"]`;
      const inp = this._el.querySelector(
        `[data-act="ep-manual"][data-kind="${p.kind}"][data-gi="${p.gi}"][data-i="${p.ri}"]${addrSel}${p.t ? `[data-t="${p.t}"]` : ""}`);
      if (inp) { inp.focus(); inp.select(); }
    });
    const egMan = pop.querySelector('[data-ep="eg-manual"]');
    if (egMan) egMan.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      const v = String(egMan.value || "").trim();
      if (v) {
        p.sel.add(v);
        egMan.value = "";
        this._renderPickerList(pop);
        this._updateEgCommit(pop);
      }
    });
    const egCommit = pop.querySelector('[data-ep="eg-commit"]');
    if (egCommit) egCommit.addEventListener("click", () => this._commitEgMembers());
    this._renderPickerList(pop);
    // Position AFTER the content exists: measure the real popup height — the
    // group picker is far shorter than the entity list, and the old fixed
    // POP_H flip heuristic sent it hundreds of px above its anchor whenever
    // the anchor sat in the viewport's bottom band (user report v0.5.1).
    const popH = pop.offsetHeight || 440;
    const top = rect.bottom + popH + 8 > window.innerHeight
      ? Math.max(8, rect.top - popH - 4)
      : rect.bottom + 4;
    pop.style.top = top + "px";
    pop.style.left = Math.min(rect.left, window.innerWidth - 442) + "px";
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  }

  _renderPickerList(pop) {
    const p = this._picker;
    const listEl = pop.querySelector(".ep-list");
    if (!p || !listEl) return;
    if (p.kind === "actgroup") { this._renderGroupPickerList(pop, listEl); return; }
    const domains = (p.kind === "act" || p.kind === "egmembers") ? ACT_PICKER_DOMAINS
      : p.kind === "query" ? [] : CONDITION_PICKER_DOMAINS;
    let cands = entityCandidates(this._hass?.states || {}, domains, p.query);
    if (p.domain && p.domain !== "all") cands = cands.filter((c) => c.domain === p.domain);
    const current = this._pickerCurrentValue();
    const q = String(p.query || "").trim();
    const mark = (text) => {
      const t = String(text == null ? "" : text);
      if (!q) return esc(t);
      const i = t.toLowerCase().indexOf(q.toLowerCase());
      if (i < 0) return esc(t);
      return `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + q.length))}</mark>${esc(t.slice(i + q.length))}`;
    };
    const rowHtml = (c) => {
      const chip = epStateChip(c.state);
      const unit = c.unit ? ` ${esc(c.unit)}` : "";
      const stb = chip.text ? `<span class="ep-stb ${chip.cls}">${esc(chip.text)}${unit}</span>` : "";
      const selMark = p.kind === "egmembers"
        ? `<span class="ep-selmark">${p.sel.has(c.id) ? "✓" : "＋"}</span>`
        : "";
      return `<button type="button" class="ep-row${c.id === current ? " current" : ""}${c.id === p.act ? " act" : ""}" data-ep-pick="${esc(c.id)}">`
        + selMark
        + `<span class="ep-ic ${esc(c.domain)}">${epDomainIcon(c.domain)}</span>`
        + `<span class="ep-tx"><span class="ep-n">${mark(c.name)}</span><span class="ep-i">${mark(c.id)}</span></span>`
        + stb + `</button>`;
    };
    const grouped = p.domain === "all";
    const recents = grouped && !q ? this._loadRecents() : [];
    const secs = epSectionize(cands, recents, domains, grouped);
    let html = "";
    let shown = 0;
    for (const sec of secs) {
      if (shown >= 200) break;
      if (sec.header) html += `<div class="ep-gh">${esc(sec.header)}</div>`;
      for (const c of sec.items) {
        if (shown >= 200) break;
        html += rowHtml(c);
        shown += 1;
      }
    }
    if (!shown) {
      html = p.kind === "query"
        ? `<div class="ep-empty">沒有符合的 entity。</div>`
        : `<div class="ep-empty">沒有符合的 entity——可按下方「手動輸入」直接填 ID。</div>`;
    } else if (cands.length > shown) {
      html += `<div class="ep-empty">還有 ${cands.length - shown} 個——請縮小搜尋範圍。</div>`;
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll("[data-ep-pick]").forEach((row) =>
      row.addEventListener("click", () => this._pickerPick(row.getAttribute("data-ep-pick"))));
  }

  _pickerPick(id) {
    const p = this._picker;
    if (!p) return;
    if (p.kind === "query") {
      // Overview query field: writing the id re-runs the impact filter.
      this._sensorQuery = id;
      this._render();
      return;
    }
    if (p.kind === "egmembers") {
      // Multi-select mode: toggle within the session; commit via footer.
      if (p.sel.has(id)) p.sel.delete(id); else p.sel.add(id);
      const pop = this.shadowRoot.querySelector(".ep-pop");
      if (pop) { this._renderPickerList(pop); this._updateEgCommit(pop); }
      return;
    }
    this._stageEnt(p.kind, p.gi, p.ri, p.addr, p.t, id);
    // v0.22.0: smart default — a string-state sensor on the untouched
    // numeric-default condition (compare+gt) flips to state+eq (decision C).
    this._applySmartDefault(p.kind, p.gi, p.ri, p.addr, p.t);
    this._pushRecent(id);
    this._manualEnt = null;
    this._markDirty();
  }

  _renderGroupPickerList(pop, listEl) {
    const p = this._picker;
    const egs = (this._staged.entityGroups || []).map(normalizeEntityGroup);
    const q = String(p.query || "").trim().toLowerCase();
    const rows = egs.filter((g) =>
      !q || g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q));
    let html = "";
    for (const g of rows) {
      const prev = g.members.slice(0, 3).map((m) => this._entLabelPlain(m)).join("、");
      const more = g.members.length > 3 ? ` 等${g.members.length}個` : "";
      const empty = !g.members.length;
      html += `<button type="button" class="ep-row" data-ep-gpick="${esc(g.id)}">`
        + `<span class="ep-ic">▦</span>`
        + `<span class="ep-tx"><span class="ep-n">${esc(g.name || g.id)}</span><span class="ep-i">${esc(g.id)}</span></span>`
        + `<span class="ep-stb ${empty ? "un" : "off"}">${g.members.length} 成員${empty ? " ⚠" : ""}</span>`
        + (prev ? `<span class="ep-mono">${esc(prev + more)}</span>` : "")
        + `</button>`;
    }
    if (!rows.length) {
      html = `<div class="ep-empty">沒有符合的實體群組——可先到「實體群組」分頁建立。</div>`;
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll("[data-ep-gpick]").forEach((row) =>
      row.addEventListener("click", () => this._pickerPickGroup(row.getAttribute("data-ep-gpick"))));
  }

  _pickerPickGroup(gid) {
    const p = this._picker;
    if (!p) return;
    this._stageEnt("actgroup", p.gi, p.ri, p.addr, p.t, gid);
    this._manualEnt = null;
    this._markDirty();
  }

  _updateEgCommit(pop) {
    const p = this._picker;
    const btn = pop && pop.querySelector('[data-ep="eg-commit"]');
    if (p && btn) btn.textContent = `新增所選（${p.sel.size}）`;
  }

  _commitEgMembers() {
    const p = this._picker;
    if (!p || !this._egDraft) { this._closePicker(); return; }
    for (const id of p.sel) {
      if (!this._egDraft.members.includes(id)) this._egDraft.members.push(id);
    }
    this._closePicker();
    this._render();
  }

  _dispatchConfig() {
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this._config },
        bubbles: true,
        composed: true,
      })
    );
  }
}