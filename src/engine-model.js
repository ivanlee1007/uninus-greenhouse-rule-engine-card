// UNiNUS Greenhouse Rule Engine — card model (M3).
//
// Pure logic for the rule-engine management card: group/rule/threshold row
// manipulation, WS payload ↔ editor row mapping (engine wire format:
// condition TREES {logic, children}, three target sources — internal
// threshold / external entity / literal — export-flag thresholds, adopted
// read-only surfaces, action sequences with gates), client-side
// pre-validation mirroring rules.py, dry-run hit and record formatting,
// and the four verified templates. No DOM, no hass — unit-tested in
// tests/engine-model.test.js.

export const CARD_TYPE = "uninus-greenhouse-rule-engine-card";
export const WS_PREFIX = "uninus_greenhouse_rule_engine/";

// ---------------------------------------------------------------- constants

export const OPS = ["gt", "lt", "ge", "le", "eq", "ne"];
export const OP_LABELS = {
  gt: "大於 >",
  lt: "小於 <",
  ge: "大於等於 ≥",
  le: "小於等於 ≤",
  eq: "等於 =",
  ne: "不等於 ≠",
};
export const STATE_OPS = ["eq", "ne"];
export const LOGICS = ["all", "any"];
export const LOGIC_LABELS = {
  all: "全部條件成立 (all)",
  any: "任一條件成立 (any)",
};
export const CONDITION_KINDS = ["compare", "band", "state", "attribute"];
export const CONDITION_LABELS = {
  compare: "數值比較",
  band: "區間",
  state: "狀態",
  attribute: "屬性比較",
};
export const BAND_ZONES = ["below", "in", "above"];
export const BAND_ZONE_LABELS = {
  below: "低於下界",
  in: "介於區間內",
  above: "高於上界",
};
export const TARGET_SOURCES = ["threshold", "entity", "literal"];
export const TARGET_SOURCE_LABELS = {
  threshold: "內部門檻值",
  entity: "外部 entity",
  literal: "固定值",
};
export const TRIGGERS = ["level", "edge"];
export const TRIGGER_LABELS = {
  level: "水位（符合即算）",
  edge: "邊緣（穿越瞬間）",
};
export const EDGE_DIRECTIONS = ["rising", "falling"];
export const EDGE_LABELS = {rising: "上升穿越", falling: "下降穿越"};
export const ACTION_KINDS = [
  "cover_open", "cover_close", "cover_stop", "cover_set_position",
  "device_turn_on", "device_turn_off", "device_toggle",
  "shared_demand_on", "shared_demand_off",
  "service_call", "fire_event",
];
export const ACTION_LABELS = {
  cover_open: "開啟 cover",
  cover_close: "關閉 cover",
  cover_stop: "停止 cover",
  cover_set_position: "設定 cover 位置",
  device_turn_on: "開啟設備",
  device_turn_off: "關閉設備",
  device_toggle: "切換設備",
  shared_demand_on: "共用需求 ON",
  shared_demand_off: "共用需求 OFF",
  service_call: "呼叫服務",
  fire_event: "觸發事件",
};
// Drives a physical entity — the control-lane classification and the
// D5/auto_master gating key off this set (integration const.py twin).
export const ACTUATION_KINDS = [
  "cover_open", "cover_close", "cover_stop", "cover_set_position",
  "device_turn_on", "device_turn_off", "device_toggle",
  "shared_demand_on", "shared_demand_off",
];
export const ON_FAILURE_MODES = ["stop", "continue"];
export const ON_FAILURE_LABELS = {stop: "失敗即停", continue: "失敗仍繼續"};
export const SOURCE_LOSS_POLICIES = ["hold", "stop", "alarm"];
export const SOURCE_LOSS_LABELS = {
  hold: "保持最後值",
  stop: "停止驅動",
  alarm: "觸發告警",
};
export const DEFAULT_COOLDOWN = 180;
export const WIDE_MIN = -1000000;
export const WIDE_MAX = 1000000;
export const STATUS_LABELS = {
  executed: "已執行",
  failed: "失敗",
  skipped: "跳過",
  pending: "等待中",
  "record-only": "僅記錄",
};
export const FEEDBACK_LABELS = {
  confirmed: "回授確認",
  unconfirmed: "回授未確認",
  pending: "回授等待",
};
export const LANE_LABELS = {control: "控制", judgment: "研判"};
// Placeholders allowed inside service_call / fire_event data templates
// (integration const.py PLACEHOLDER_KEYS twin).
export const PLACEHOLDER_KEYS = [
  "sensor", "value", "current", "threshold", "unit",
  "direction", "state", "rule", "group", "time",
];

// ------------------------------------------------------------------- config

export function normalizeCardConfig(config) {
  const cfg = config && typeof config === "object" ? config : {};
  return {
    type: cfg.type || CARD_TYPE,
    entry_id: typeof cfg.entry_id === "string" ? cfg.entry_id : "",
    entry_title: typeof cfg.entry_title === "string" ? cfg.entry_title : "",
    // Entity display detail (site-wide defaults; personal toggles live in
    // localStorage and win when present). Both default off = compact mode
    // (friendly name only, entity_id in the tooltip).
    entity_detail_id: cfg.entity_detail_id === true,
    entity_detail_state: cfg.entity_detail_state === true,
    // Auto-save site default (v0.7.0); personal toggles live in
    // localStorage and win when present.
    auto_save: cfg.auto_save === true,
  };
}

// Official HA convention: the stub must NOT carry a `type` —
// getCardStubConfig() starts from {type: 'custom:<tag>'} (it prepends the
// prefix itself) and spreads this stub over it, so an unprefixed `type`
// here would overwrite the correct prefixed type and the picked config
// would fail Lovelace validation ("Unknown type").
export function getStubCardConfig() {
  return {};
}

// ---------------------------------------------------------------- factories

let _seq = 0;
function nextSeq() {
  _seq += 1;
  return _seq;
}

export function emptyGroup() {
  return {
    id: "", // empty = new; server assigns
    name: "",
    enabled: true,
    auto_master: true,
    locked: false, // v0.18.0: group freeze flag — persisted, UI-guarded
    rules: [],
    _open: false,
    _seq: nextSeq(),
  };
}

export function emptyRule() {
  return {
    id: "",
    name: "",
    enabled: true,
    trigger: "level",
    edge_direction: "",
    duration_seconds: 0,
    cooldown: DEFAULT_COOLDOWN,
    max_runtime_seconds: null, // null = no cutoff tracking
    source_loss: "hold",
    conditions: {logic: "all", children: [emptyCondition()]},
    actions: [],
    _open: false,
    _seq: nextSeq(),
  };
}

export function emptyTarget() {
  return {source: "threshold", threshold_id: "", entity: "", value: ""};
}

export function emptyCondition() {
  return {
    kind: "compare",
    sensor: "",
    op: "gt",
    target: emptyTarget(),
    _seq: nextSeq(),
  };
}

export function emptyBandCondition() {
  return {
    kind: "band",
    sensor: "",
    zone: "in",
    low: emptyTarget(),
    high: emptyTarget(),
    _seq: nextSeq(),
  };
}

export function emptyStateCondition() {
  return {
    kind: "state",
    sensor: "",
    op: "eq",
    value: "", // state values are always strings on the wire
    _seq: nextSeq(),
  };
}

export function emptyAttributeCondition() {
  return {
    kind: "attribute",
    sensor: "",
    attr: "",
    op: "lt",
    target: emptyTarget(),
    _seq: nextSeq(),
  };
}

export function emptyAction() {
  return {
    kind: "device_turn_on",
    target: "",
    group: "",
    service: "",
    event_type: "",
    data: {},
    delay_after: 0,
    on_failure: "stop",
    _seq: nextSeq(),
  };
}

export function emptyThreshold() {
  return {
    id: "",
    name: "",
    unit: "",
    value: 0,
    min: WIDE_MIN,
    max: WIDE_MAX,
    step: 0.1,
    exported: false, // decision 2: opt-in; exporting creates a number entity
    entity_id: "", // server-owned — never sent back
    adopted: false, // adopted from rollup-causal — read-only surface
    engine_owned: false,
    _seq: nextSeq(),
  };
}

/** Move an item from→to in a list (drag reorder). Returns a new list. */
export function moveItem(list, from, to) {
  const out = list.slice();
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) {
    return out;
  }
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

/** v0.14.0: re-parent one rule from one group to another (cross-group
 *  drag). Returns a NEW groups array, or null for a no-op / invalid move
 *  (same group — callers reorder within a group via moveItem — missing
 *  group, or out-of-range source index). The rule object moves verbatim:
 *  its id (episode and fire-history identity) is kept, and toIndex is
 *  clamped to the target's length (pass length to append). */
export function moveRuleAcrossGroups(groups, fromGi, fromIndex, toGi, toIndex) {
  if (fromGi === toGi) return null;
  const from = groups[fromGi];
  const to = groups[toGi];
  if (!from || !to) return null;
  const fromRules = from.rules || [];
  if (fromIndex < 0 || fromIndex >= fromRules.length) return null;
  const toRules = (to.rules || []).slice();
  const at = Math.max(0, Math.min(toIndex, toRules.length));
  const nextFrom = fromRules.slice();
  const [rule] = nextFrom.splice(fromIndex, 1);
  toRules.splice(at, 0, rule);
  const out = groups.slice();
  out[fromGi] = Object.assign({}, from, {rules: nextFrom});
  out[toGi] = Object.assign({}, to, {rules: toRules});
  return out;
}

// ------------------------------------------------------------- save mapping

function coerceValue(raw) {
  const asNumber = Number(raw);
  const isNumber =
    raw !== "" && raw !== null && raw !== undefined && !Number.isNaN(asNumber);
  return isNumber ? asNumber : String(raw ?? "");
}

function targetToSave(t) {
  if (!t) return {value: ""};
  if (t.source === "threshold") return {threshold_id: t.threshold_id || ""};
  if (t.source === "entity") return {entity: t.entity || ""};
  return {value: coerceValue(t.value)};
}

function dataToSave(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (v === "" || v === null || v === undefined) continue;
    out[k] = v;
  }
  return out;
}

export function nodeToSave(node) {
  const src = node && typeof node === "object" ? node : {};
  return {
    logic: src.logic === "any" ? "any" : "all",
    children: (src.children || []).map(condToSave),
  };
}

export function condToSave(cond) {
  const c = cond && typeof cond === "object" ? cond : {};
  // v0.11.0: nested condition group — serialize recursively (mirror of
  // condFromWs); _seq and other UI-only fields never ride out.
  if (Array.isArray(c.children)) {
    return {
      logic: c.logic === "any" ? "any" : "all",
      children: c.children.map(condToSave),
    };
  }
  if (c.kind === "band") {
    return {
      kind: "band",
      sensor: c.sensor || "",
      zone: BAND_ZONES.includes(c.zone) ? c.zone : "in",
      low: targetToSave(c.low),
      high: targetToSave(c.high),
    };
  }
  if (c.kind === "state") {
    return {
      kind: "state",
      sensor: c.sensor || "",
      op: STATE_OPS.includes(c.op) ? c.op : "eq",
      value: String(c.value ?? ""),
    };
  }
  if (c.kind === "attribute") {
    return {
      kind: "attribute",
      sensor: c.sensor || "",
      attr: String(c.attr || ""),
      op: OPS.includes(c.op) ? c.op : "lt",
      target: targetToSave(c.target),
    };
  }
  return {
    kind: "compare",
    sensor: c.sensor || "",
    op: OPS.includes(c.op) ? c.op : "gt",
    target: targetToSave(c.target),
  };
}

export function actionToSave(a) {
  const action = a && typeof a === "object" ? a : {};
  const payload = {kind: action.kind};
  if (ACTUATION_KINDS.includes(action.kind)) {
    payload.target = action.target || "";
    const grp = String(action.group || "").trim();
    if (grp) payload.group = grp;
  }
  if (action.kind === "cover_set_position") {
    payload.data = {position: Number((action.data || {}).position) || 0};
  } else if (action.kind === "service_call") {
    payload.service = action.service || "";
    payload.data = dataToSave(action.data);
  } else if (action.kind === "fire_event") {
    payload.event_type = action.event_type || "";
    payload.data = dataToSave(action.data);
  }
  // v0.15.2: kinds that don't use data never emit a `data` key — stale
  // fields left by a previous kind (e.g. position=50 after switching from
  // cover_set_position) can no longer leak into the saved payload; the
  // engine defaults a missing data to {}.
  const delay = Number(action.delay_after) || 0;
  if (delay > 0) payload.delay_after = delay;
  if (action.on_failure === "continue") payload.on_failure = "continue";
  return payload;
}

// v0.15.2: changing an action's kind resets its data. Each kind renders
// only its own inputs, so fields left by the previous kind are invisible
// in the form yet used to persist into the saved payload (position=50
// residue on cover_open after switching from cover_set_position). Only
// cover_set_position keeps a numeric position across the switch; every
// other kind starts clean.
export function resetActionDataForKind(action, kind) {
  if (!action || typeof action !== "object") return action;
  action.kind = kind;
  if (kind === "cover_set_position") {
    const p = action.data && typeof action.data.position === "number"
      ? action.data.position : undefined;
    action.data = p === undefined ? {} : {position: p};
  } else {
    action.data = {};
  }
  return action;
}

/** Editor row → WS save payload (rule). New rules omit id (server assigns). */
// v0.16.0: path-addressed condition-tree helpers. A path is an array of
// child indices from the rule's root condition group ([] = root). The form
// editor addresses nested leaves/groups by path so nested groups are fully
// form-editable (no more JSON-only dead end). Mutations are in place — the
// card mutates staged rules everywhere; callers re-render after.
export function condAtPath(root, path) {
  let node = root;
  for (const idx of path || []) {
    if (!node || !Array.isArray(node.children)) return null;
    node = node.children[idx];
  }
  return node && typeof node === "object" ? node : null;
}

export function condParentAt(root, path) {
  const p = Array.isArray(path) ? path : [];
  return p.length ? condAtPath(root, p.slice(0, -1)) : root;
}

export function insertCondAt(root, path, node) {
  const g = (path && path.length) ? condAtPath(root, path) : root;
  if (!g || !Array.isArray(g.children)) return false;
  g.children.push(node);
  return true;
}

export function removeCondAt(root, path) {
  const p = Array.isArray(path) ? path : [];
  if (!p.length) return false;
  const parent = condParentAt(root, p);
  const idx = p[p.length - 1];
  if (!parent || !Array.isArray(parent.children)) return false;
  if (!(idx >= 0 && idx < parent.children.length)) return false;
  parent.children.splice(idx, 1);
  return true;
}

// v0.17.0: drag & drop / button moves for the condition tree. Depth cap
// mirrors validateCond: a GROUP at path length >= 8 is an engine error, so a
// group may only live at path length <= 7; leaves are uncapped.
export function condSubtreeGroupRelDepth(node) {
  if (!node || !Array.isArray(node.children)) return 0;
  let max = 0;
  for (const ch of node.children) {
    if (ch && Array.isArray(ch.children)) {
      max = Math.max(max, 1 + condSubtreeGroupRelDepth(ch));
    }
  }
  return max;
}

// Legality check shared by moveCondAt and the editor's move menu: source
// exists (non-root), target parent exists, no cycle (the target parent must
// not be the node itself or one of its descendants), depth cap respected.
export function canMoveCondTo(root, fromPath, toParentPath) {
  const fp = Array.isArray(fromPath) ? fromPath : [];
  if (!fp.length) return false;
  const node = condAtPath(root, fp);
  if (!node || typeof node !== "object") return false;
  const fromParent = condParentAt(root, fp);
  if (!fromParent || !Array.isArray(fromParent.children)) return false;
  const T = Array.isArray(toParentPath) ? toParentPath : [];
  // Cycle guard: T must not be fp itself or a path inside the dragged subtree.
  if (T.length >= fp.length && fp.every((x, i) => x === T[i])) return false;
  const toParent = T.length ? condAtPath(root, T) : root;
  if (!toParent || !Array.isArray(toParent.children)) return false;
  // Depth cap: groups live at path length <= 7 (validateCond errors at d >= 8).
  if (Array.isArray(node.children)) {
    if (T.length + 1 + condSubtreeGroupRelDepth(node) > 7) return false;
  }
  return true;
}

// Move the condition node at fromPath so it becomes the child at toIndex of
// the group at toParentPath ([] = root). Same-parent reorders follow the
// moveItem convention (to = the index of the row being dropped on); drops
// on a group row pass its children length (append). Mutates in place like
// the other cond helpers; returns true when the tree changed.
export function moveCondAt(root, fromPath, toParentPath, toIndex) {
  const fp = Array.isArray(fromPath) ? fromPath : [];
  if (!canMoveCondTo(root, fp, toParentPath)) return false;
  const node = condAtPath(root, fp);
  const fromParent = condParentAt(root, fp);
  const fromIdx = fp[fp.length - 1];
  const T = Array.isArray(toParentPath) ? toParentPath : [];
  const toParent = T.length ? condAtPath(root, T) : root;
  const toIdx = Number(toIndex);
  if (toParent === fromParent) {
    if (!Number.isInteger(toIdx) || toIdx < 0 || toIdx >= toParent.children.length) return false;
    if (toIdx === fromIdx) return false;
    toParent.children = moveItem(toParent.children, fromIdx, toIdx);
    return true;
  }
  const clamped = Number.isInteger(toIdx) ? Math.max(0, Math.min(toIdx, toParent.children.length)) : toParent.children.length;
  removeCondAt(root, fp);
  toParent.children.splice(clamped, 0, node);
  return true;
}

export function ruleToSave(rule) {
  const r = rule && typeof rule === "object" ? rule : {};
  const payload = {
    name: r.name || "",
    enabled: r.enabled !== false,
    trigger: TRIGGERS.includes(r.trigger) ? r.trigger : "level",
    edge_direction:
      r.trigger === "edge"
        ? (EDGE_DIRECTIONS.includes(r.edge_direction) ? r.edge_direction : "rising")
        : "",
    duration_seconds: Number(r.duration_seconds) || 0,
    cooldown: Number(r.cooldown) || 0,
    conditions: nodeToSave(r.conditions),
    actions: (r.actions || []).map(actionToSave),
  };
  const mr = r.max_runtime_seconds;
  if (mr !== null && mr !== undefined && mr !== "" && Number(mr) > 0) {
    payload.max_runtime_seconds = Number(mr);
  }
  if (SOURCE_LOSS_POLICIES.includes(r.source_loss)) {
    payload.source_loss = r.source_loss;
  }
  if (r.id) payload.id = r.id;
  return payload;
}

/** Editor row → WS save payload (group). New groups omit id. */
export function groupToSave(group) {
  const g = group && typeof group === "object" ? group : {};
  const payload = {
    name: g.name || "",
    enabled: g.enabled !== false,
    auto_master: g.auto_master !== false,
    locked: g.locked === true, // v0.18.0: group freeze flag
    rules: (g.rules || []).map(ruleToSave),
  };
  if (g.id) payload.id = g.id;
  return payload;
}

/** Editor row → WS save payload (threshold). entity_id is server-owned —
 *  it is NEVER sent back (a round-trip that omits it keeps the binding). */
export function thresholdToSave(item) {
  const t = item && typeof item === "object" ? item : {};
  const payload = {
    name: t.name || "",
    unit: t.unit || "",
    value: Number(t.value),
    min: Number(t.min),
    max: Number(t.max),
    step: Number(t.step),
    exported: !!t.exported,
  };
  if (t.id) payload.id = t.id;
  return payload;
}

// --------------------------------------------------------------- WS mapping

function targetFromWs(t) {
  const raw = t && typeof t === "object" ? t : {};
  if (raw.threshold_id) {
    return {source: "threshold", threshold_id: raw.threshold_id, entity: "", value: ""};
  }
  if (raw.entity) {
    return {source: "entity", threshold_id: "", entity: raw.entity, value: ""};
  }
  return {
    source: "literal",
    threshold_id: "",
    entity: "",
    value: raw.value !== null && raw.value !== undefined ? String(raw.value) : "",
  };
}

export function nodeFromWs(raw) {
  const node = raw && typeof raw === "object" ? raw : {};
  return {
    logic: node.logic === "any" ? "any" : "all",
    children: (node.children || []).map(condFromWs),
  };
}

export function condFromWs(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  // v0.11.0: nested condition group — the engine's ConditionGroup
  // (validate_node/evaluate_node recurse; children are Conditions or
  // further groups). Preserved structurally: the form renders it read-only,
  // JSON mode edits it, saves round-trip it untouched. Before this the
  // group fell through to the compare branch and was mangled into an
  // empty-sensor compare row.
  if (Array.isArray(c.children)) {
    return {
      logic: c.logic === "any" ? "any" : "all",
      children: c.children.map(condFromWs),
      _seq: nextSeq(),
    };
  }
  if (c.kind === "band") {
    return {
      kind: "band",
      sensor: c.sensor || "",
      zone: BAND_ZONES.includes(c.zone) ? c.zone : "in",
      low: targetFromWs(c.low),
      high: targetFromWs(c.high),
      _seq: nextSeq(),
    };
  }
  if (c.kind === "state") {
    return {
      kind: "state",
      sensor: c.sensor || "",
      op: STATE_OPS.includes(c.op) ? c.op : "eq",
      value: c.value !== null && c.value !== undefined ? String(c.value) : "",
      _seq: nextSeq(),
    };
  }
  if (c.kind === "attribute") {
    return {
      kind: "attribute",
      sensor: c.sensor || "",
      attr: c.attr !== null && c.attr !== undefined ? String(c.attr) : "",
      op: OPS.includes(c.op) ? c.op : "lt",
      target: targetFromWs(c.target),
      _seq: nextSeq(),
    };
  }
  return {
    kind: "compare",
    sensor: c.sensor || "",
    op: OPS.includes(c.op) ? c.op : "gt",
    target: targetFromWs(c.target),
    _seq: nextSeq(),
  };
}

export function actionFromWs(raw) {
  const a = raw && typeof raw === "object" ? raw : {};
  return {
    kind: ACTION_KINDS.includes(a.kind) ? a.kind : "device_turn_on",
    target: a.target || "",
    group: a.group || "",
    service: a.service || "",
    event_type: a.event_type || "",
    data: a.data && typeof a.data === "object" ? {...a.data} : {},
    delay_after: Number(a.delay_after) || 0,
    on_failure: a.on_failure === "continue" ? "continue" : "stop",
    _seq: nextSeq(),
  };
}

/** Deep copy of a rule row for the 複製 button (v0.6.0): fresh identity
 *  (the server assigns a new id on save — ruleToSave omits an empty id) and
 *  a fresh _seq for the editor; structuredClone keeps conditions/actions
 *  fully independent of the original. */
export function duplicateRule(rule) {
  const c = structuredClone(rule && typeof rule === "object" ? rule : {});
  c.id = "";
  c._seq = nextSeq();
  // v0.10.0: the copy opens in FORM mode — JSON editing-mode UI state (and
  // any text carrying the original's id) must not ride along.
  c._jsonMode = false;
  c._jsonText = "";
  c._jsonError = "";
  return c;
}

/** Semantic identity for the duplicate guard: the save payload minus name
 *  and id — two rules that would save identically apart from their labels
 *  are duplicates, whatever they are called. */
export function ruleIdentity(rule) {
  const payload = ruleToSave(rule);
  delete payload.name;
  delete payload.id;
  return JSON.stringify(payload);
}

/** WS rule payload → editor row (adds UI-only fields). */
export function ruleFromWs(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    id: r.id || "",
    name: r.name || "",
    enabled: r.enabled !== false,
    trigger: TRIGGERS.includes(r.trigger) ? r.trigger : "level",
    edge_direction: r.edge_direction || "",
    duration_seconds: Number(r.duration_seconds) || 0,
    cooldown: r.cooldown !== null && r.cooldown !== undefined
      ? Number(r.cooldown)
      : DEFAULT_COOLDOWN,
    max_runtime_seconds: r.max_runtime_seconds !== null && r.max_runtime_seconds !== undefined
      ? Number(r.max_runtime_seconds)
      : null,
    source_loss: SOURCE_LOSS_POLICIES.includes(r.source_loss) ? r.source_loss : "hold",
    conditions: nodeFromWs(r.conditions),
    actions: (r.actions || []).map(actionFromWs),
    _open: false,
    _seq: nextSeq(),
  };
}

/** Staged rule → JSON text for the JSON editing mode (v0.10.0): the very
 *  save payload the server receives — what you see is what gets saved.
 *  UI-only fields (_seq/_open/…) never appear; ruleToSave drops them. */
export function ruleToJsonText(rule) {
  return JSON.stringify(ruleToSave(rule), null, 2);
}

/** JSON text → staged rule row (v0.10.0 JSON editing mode).
 *
 *  The parsed object passes through ruleFromWs, so the editor state stays
 *  whitelisted: unknown or UI-only keys in the text never reach staged
 *  state. The row's _seq is preserved so the open editor and event
 *  delegation keep pointing at the same row after the merge. Returns
 *  {ok:true, rule} on success, {ok:false, error} on syntax or shape
 *  failure — the caller keeps the last valid rule when ok is false. */
export function ruleFromJson(rule, text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return {ok: false, kind: "syntax", error: `JSON 語法錯誤：${e && e.message ? e.message : e}`};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {ok: false, kind: "shape", error: "JSON 必須是規則物件（{…}），不接受陣列或純量"};
  }
  // v0.11.1 shape guard: this editor takes ONE rule object. Pasting a full
  // export envelope or a group payload used to pass the ruleFromWs whitelist
  // and silently produce an empty rule — no error, no visible effect (the
  // user's field report). Fail loudly and point at the right surface.
  // v0.13.0: rejections carry `kind` (+ `payload` for the handoff-able
  // kinds) so the card can route envelope/group pastes to the import panel
  // instead of leaving a dead-end error.
  if (parsed.format === "uninus_greenhouse_rule_engine.rules" ||
      parsed.version !== undefined ||
      (Array.isArray(parsed.groups) && parsed.thresholds !== undefined)) {
    return {ok: false, kind: "envelope", payload: parsed,
      error: "這是引擎匯出封裝（format／version／groups）——此處只接受單條規則物件；整份封裝請到「資料」分頁的「匯出／匯入」區：可貼上或選檔案，選「合併」保留現有群組"};
  }
  if (Array.isArray(parsed.rules)) {
    return {ok: false, kind: "group", payload: parsed,
      error: "這是群組載荷（含 rules 陣列）——此處只接受單條規則物件；群組請用「資料」分頁的「匯出／匯入」區"};
  }
  const RULE_KEYS = ["name", "enabled", "trigger", "edge_direction",
    "duration_seconds", "cooldown", "max_runtime_seconds", "source_loss",
    "conditions", "actions", "id"];
  if (!RULE_KEYS.some((k) => parsed[k] !== undefined)) {
    return {ok: false, kind: "no-fields", error: "JSON 不包含規則欄位（name／conditions／actions…）——請貼上單條規則物件"};
  }
  const fresh = ruleFromWs(parsed);
  if (rule && rule._seq !== undefined) fresh._seq = rule._seq;
  return {ok: true, rule: fresh};
}

/** v0.24.0: replace-import confirmation gate — mirrors the restore flow's
 *  typed token. 「替換整份」makes the envelope the whole engine (one-click
 *  destructive; production incident 2026-12-25), so replace requires typing
 *  REPLACE before the confirm button enables; merge (routine upsert) needs
 *  no confirmation. Exact match, case-sensitive, no trimming — same rule
 *  as restore's RESTORE. */
export const REPLACE_CONFIRM_TOKEN = "REPLACE";
export function replaceImportGate(mode, confirmText) {
  const requires = (mode || "replace") === "replace";
  return {requires, ok: !requires || String(confirmText ?? "") === REPLACE_CONFIRM_TOKEN};
}

/** v0.25.0: operation-audit display helpers — the 資料 tab 操作稽核 section
 *  renders the engine's ops ring (who did what, when, with what result;
 *  rows arrive newest-first from `ops_list`). Pure formatting only. */
export const AUDIT_OP_LABELS = {
  group_save: "群組儲存",
  group_delete: "群組刪除",
  entity_group_save: "實體群組儲存",
  entity_group_delete: "實體群組刪除",
  group_set: "群組開關",
  thresholds_save: "門檻值儲存",
  thresholds_set_value: "門檻值變更",
  engine_import: "匯入",
  engine_restore: "還原",
  storage_reset: "儲存降級重置",
  demand_rearm: "共用需求武裝",
  rule_test_fire: "實測",
  backup_now: "立即備份",
};

export function opLabel(op) {
  return AUDIT_OP_LABELS[op] || String(op || "?");
}

export function fmtOpUser(rec) {
  const r = rec || {};
  return String(r.user_name || r.user_id || "—");
}

export function opIsError(rec) {
  return String((rec || {}).result || "") !== "ok";
}

/** One-line bounded summary of an audit entry's detail. `thresholds`
 *  (staged rows) resolves threshold ids to display names when present.
 *  Unknown ops fall back to `k=v` pairs — bounded by the engine's own
 *  detail discipline (counts, names, ids; never full rule JSON). */
export function fmtOpDetail(rec, thresholds) {
  const r = rec || {};
  const d = r.detail && typeof r.detail === "object" ? r.detail : {};
  const op = String(r.op || "");
  const parts = [];
  if (op === "engine_import") {
    parts.push(d.mode === "merge" ? "合併" : "替換");
    parts.push(`${d.groups ?? 0} 群組・${d.rules ?? 0} 規則・${d.thresholds ?? 0} 門檻`);
  } else if (op === "engine_restore") {
    parts.push(`${d.groups ?? 0} 群組・${d.thresholds ?? 0} 門檻・${d.entity_groups ?? 0} 實體群組・${d.records ?? 0} 筆紀錄`);
  } else if (op === "group_save" || op === "entity_group_save") {
    if (d.name) parts.push(String(d.name));
    if (d.rules !== undefined) parts.push(`${d.rules} 規則`);
    if (d.members !== undefined) parts.push(`${d.members} 成員`);
    if (d.new) parts.push("新群組");
    if (d.group_id) parts.push(String(d.group_id));
  } else if (op === "group_delete" || op === "entity_group_delete") {
    if (d.name) parts.push(String(d.name));
    if (d.group_id) parts.push(String(d.group_id));
  } else if (op === "group_set") {
    if (d.group_id) parts.push(String(d.group_id));
    if (d.enabled !== undefined && d.enabled !== null) parts.push(d.enabled ? "啟用" : "停用");
    if (d.auto_master !== undefined && d.auto_master !== null) parts.push(d.auto_master ? "自動控制開" : "自動控制關");
  } else if (op === "thresholds_save") {
    parts.push(`${d.count ?? 0} 筆門檻`);
  } else if (op === "thresholds_set_value") {
    const row = (thresholds || []).find((t) => t && t.id === d.threshold_id);
    const label = row && row.name ? String(row.name) : String(d.threshold_id || "");
    parts.push(label ? `${label} → ${d.value ?? ""}` : `→ ${d.value ?? ""}`);
  } else if (op === "demand_rearm") {
    if (d.target) parts.push(String(d.target));
    parts.push(d.armed ? "武裝" : "解除武裝");
  } else if (op === "rule_test_fire") {
    if (d.rule_id) parts.push(String(d.rule_id));
  } else if (op === "backup_now") {
    parts.push(d.written ? `已寫入（保留 ${d.kept ?? 0}）` : "跳過（降級）");
  } else {
    for (const [k, v] of Object.entries(d)) parts.push(`${k}=${v}`);
  }
  return parts.filter((p) => p !== "" && p !== undefined && p !== null).join("・");
}

/** WS group payload (groups_list row, incl. runtime/matched maps) → editor row. */
export function groupFromWs(raw) {
  const g = raw && typeof raw === "object" ? raw : {};
  return {
    id: g.id || "",
    name: g.name || "",
    enabled: g.enabled !== false,
    auto_master: g.auto_master !== false,
    locked: g.locked === true, // v0.18.0: group freeze flag
    rules: (g.rules || []).map(ruleFromWs),
    runtime: g.runtime && typeof g.runtime === "object" ? g.runtime : {},
    matched: g.matched && typeof g.matched === "object" ? g.matched : {},
    _open: false,
    _seq: nextSeq(),
  };
}

export function thresholdFromWs(raw) {
  const t = raw && typeof raw === "object" ? raw : {};
  return {
    id: t.id || "",
    name: t.name || "",
    unit: t.unit || "",
    value: Number(t.value) || 0,
    min: t.min !== null && t.min !== undefined ? Number(t.min) : WIDE_MIN,
    max: t.max !== null && t.max !== undefined ? Number(t.max) : WIDE_MAX,
    step: t.step !== null && t.step !== undefined ? Number(t.step) : 0.1,
    exported: !!t.exported,
    entity_id: t.entity_id || "",
    adopted: !!t.adopted,
    engine_owned: !!t.engine_owned,
    _seq: nextSeq(),
  };
}

/** Select options for condition target pickers (internal thresholds only —
 *  external entities and literals are free-text on the row). */
export function thresholdSelectOptions(thresholds) {
  return (thresholds || []).map((t) => ({
    value: t.id,
    label: t.name + (t.unit ? `（${t.unit}）` : ""),
    adopted: !!t.adopted,
  }));
}

// -------------------------------------------------------------- validation

function validateTarget(t, tag, errors, loc) {
  if (!t) {
    errors.push({ ...loc, field: "target", text: `${tag}：缺少目標` });
    return;
  }
  if (t.source === "threshold" && !String(t.threshold_id || "").trim()) {
    errors.push({ ...loc, field: "threshold_id", text: `${tag}：請選擇門檻值` });
  }
  if (t.source === "entity" && !String(t.entity || "").trim()) {
    errors.push({ ...loc, field: "entity", text: `${tag}：請填 entity id` });
  }
  if (t.source === "literal" && (t.value === "" || t.value === null || t.value === undefined)) {
    errors.push({ ...loc, field: "value", text: `${tag}：請填值或改選門檻值／entity` });
  }
}

// ---------- v0.22.0: condition kind ↔ sensor domain compatibility ----------
// cover/switch/fan/light/input_boolean/binary_sensor/input_select report
// STRING states (open/closed, on/off, …). The engine's compare path coerces
// the current state with float() for numeric targets and never matches
// ordering ops over strings — a numeric condition on a string-state entity
// is a silently dead rule (records never fire), the same failure family as
// the v0.21.0 action incident. Decision B (2026-12-25): hard block at save,
// live inline hint in the editor (same pure function, single source).
// Deliberately narrow: sensor/input_number domains are untouched (their
// state type is unknown — a sensor may be numeric OR string), eq/ne with an
// entity target passes (statically undecidable), unknown domains pass.

/**
 * Condition kind↔sensor-domain compatibility. Returns null when compatible
 * or not checkable; otherwise {field, text} (text goes after the tag colon;
 * the fixed tail groups repeats in the vsum summary).
 */
export function conditionDomainMismatch(c) {
  if (!c || Array.isArray(c.children)) return null;
  const sensor = String(c.sensor || "").trim();
  if (!sensor) return null;
  const dom = sensor.split(".")[0];
  if (!STRING_STATE_DOMAINS.includes(dom)) return null;
  const kind = c.kind || "compare";
  // state: eq/ne strings — always meaningful. attribute (engine v0.9.0):
  // reads a NUMERIC attribute — ordering ops are the point, never flag.
  if (kind === "state" || kind === "attribute") return null;
  if (kind === "band") {
    return {
      field: "conditions",
      text: `區間條件僅適用數值狀態實體——${dom} 的狀態是字串，引擎恆不命中；請改用「狀態」類型（等於／不等於）`,
    };
  }
  const op = c.op;
  const t = c.target || {};
  if (op === "gt" || op === "lt" || op === "ge" || op === "le") {
    return {
      field: "op",
      text: `大於／小於類運算不適用 ${dom} 字串狀態（引擎恆不命中）；請改用「等於／不等於」＋狀態值，或改選「狀態」類型`,
    };
  }
  if (t.source === "threshold") {
    return {
      field: "target",
      text: `門檻值是數字——與 ${dom} 字串狀態比較恆不命中；請改用固定值（狀態字串）或「狀態」類型`,
    };
  }
  if (t.source === "literal") {
    const v = String(t.value == null ? "" : t.value).trim();
    if (v !== "" && !Number.isNaN(Number(v))) {
      return {
        field: "value",
        text: `固定值是數字——與 ${dom} 字串狀態比較恆不命中；請填狀態字串（如 open／on）`,
      };
    }
  }
  return null; // eq/ne + string literal, or entity target (undecidable)
}

/**
 * v0.22.0 smart default (decision C): when the sensor is a string-state
 * domain entity and the condition still sits on its untouched numeric
 * default (compare + gt + empty threshold target), flip it to state + eq —
 * the only meaningful pairing out of the box. Returns a new object or null.
 * A real threshold / touched op means deliberate config — leave it alone
 * (the guard's live hint guides the fix instead).
 */
export function smartDefaultCondition(c) {
  if (!c || Array.isArray(c.children)) return null;
  if (c.kind !== "compare" || c.op !== "gt") return null;
  const sensor = String(c.sensor || "").trim();
  if (!sensor) return null;
  const dom = sensor.split(".")[0];
  if (!STRING_STATE_DOMAINS.includes(dom)) return null;
  const t = c.target || {};
  const untouched = t.source === "threshold" && !String(t.threshold_id || "").trim();
  if (!untouched) return null;
  return { ...c, kind: "state", op: "eq", value: "" };
}

function validateCond(c, tag, errors, loc, depth) {
  const d = depth || 0;
  // v0.11.0: nested condition group — mirrors rules.py validate_node:
  // logic must be all/any, at least one child, recurse with the engine's
  // depth cap (MAX_CONDITION_DEPTH = 8). Errors keep the top-level loc
  // (rule granularity for jump-to-error); the tag carries the path.
  if (Array.isArray((c || {}).children)) {
    if (d >= 8) {
      errors.push({ ...loc, field: "conditions", text: `${tag}：條件樹過深（上限 8 層）` });
      return;
    }
    if (!LOGICS.includes(c.logic)) {
      errors.push({ ...loc, field: "logic", text: `${tag}：群組邏輯僅限 全部／任一` });
    }
    if (!c.children.length) {
      errors.push({ ...loc, field: "conditions", text: `${tag}：群組至少需要一個條件` });
      return;
    }
    // v0.16.0: errors carry the full child-index path (ciPath) so the form
    // editor can badge the exact nested leaf/group, not just the top level.
    c.children.forEach((ch, ci) =>
      validateCond(ch, `${tag} › 群組內 #${ci + 1}`, errors,
        { ...loc, ciPath: [...(loc.ciPath || []), ci] }, d + 1));
    return;
  }
  if (!String((c || {}).sensor || "").trim()) {
    errors.push({ ...loc, field: "sensor", text: `${tag}：感測器必填` });
    return;
  }
  if (c.kind === "band") {
    if (!BAND_ZONES.includes(c.zone)) errors.push({ ...loc, field: "zone", text: `${tag}：區間位置無效` });
    validateTarget(c.low, `${tag} 下界`, errors, { ...loc, field: "low" });
    validateTarget(c.high, `${tag} 上界`, errors, { ...loc, field: "high" });
    // v0.22.0: string-state domain + band = dead condition (hard block).
    const mmBand = conditionDomainMismatch(c);
    if (mmBand) errors.push({ ...loc, field: mmBand.field, text: `${tag}：${mmBand.text}` });
    return;
  }
  if (c.kind === "state") {
    if (!STATE_OPS.includes(c.op)) errors.push({ ...loc, field: "op", text: `${tag}：狀態運算子僅限 ＝／≠` });
    if (c.value === "" || c.value === null || c.value === undefined) {
      errors.push({ ...loc, field: "value", text: `${tag}：請填狀態值` });
    }
    return;
  }
  if (c.kind === "attribute") {
    // v0.23.0: numeric-attribute condition (engine v0.9.0). Decision B:
    // threshold/literal numeric targets only — entity targets rejected.
    if (!String(c.attr || "").trim()) {
      errors.push({ ...loc, field: "attr", text: `${tag}：請填屬性名（如 position）` });
    }
    if (!OPS.includes(c.op)) errors.push({ ...loc, field: "op", text: `${tag}：運算子無效` });
    const t = c.target || {};
    if (t.source === "entity") {
      errors.push({ ...loc, field: "target", text: `${tag}：屬性條件目標僅限門檻值／固定值數值——entity 目標不支援` });
    } else if (t.source === "threshold" && !String(t.threshold_id || "").trim()) {
      errors.push({ ...loc, field: "threshold_id", text: `${tag}：請選擇門檻值` });
    } else if (t.source === "literal") {
      const v = String(t.value == null ? "" : t.value).trim();
      if (v === "") {
        errors.push({ ...loc, field: "value", text: `${tag}：請填數值` });
      } else if (Number.isNaN(Number(v))) {
        errors.push({ ...loc, field: "value", text: `${tag}：屬性條件目標必須是數值` });
      }
    } else if (!t.source) {
      errors.push({ ...loc, field: "target", text: `${tag}：缺少目標` });
    }
    return;
  }
  if (!OPS.includes(c.op)) errors.push({ ...loc, field: "op", text: `${tag}：運算子無效` });
  validateTarget(c.target, `${tag} 目標`, errors, { ...loc, field: "target" });
  // v0.22.0: kind↔domain compatibility for compare conditions (decision B
  // hard-block) — string-state domains only support eq/ne + string targets.
  const mm = conditionDomainMismatch(c);
  if (mm) errors.push({ ...loc, field: mm.field, text: `${tag}：${mm.text}` });
}

function validateNode(node, tag, errors, loc) {
  const children = (node && node.children) || [];
  if (!children.length) errors.push({ ...loc, field: "conditions", text: `${tag}：至少需要一個條件` });
  children.forEach((c, ci) => validateCond(c, `${tag} 條件 #${ci + 1}`, errors, { ...loc, ci, ciPath: [ci] }));
}

// ---------- v0.21.0: action kind ↔ target domain compatibility ----------
// homeassistant.turn_on/turn_off/toggle do not drive cover.* targets — the
// current core silently no-ops them (system_log warning "does not support
// entities cover.X"; no exception reaches the engine), and cover services
// do not drive non-cover targets. A saved rule with a mismatched pair
// records executed forever (feedback waits for a state the target's domain
// never reports) without ever moving the device — the production
// 開啟外遮陰(1區) incident (2026-12-25): every recorded fire was
// executed+unconfirmed while the shade stayed closed. Card-side guard per
// the 2026-12-25 deliberation (decision A hard-block, B any-member); the
// engine dispatch path is unchanged (an engine-side twin is a v0.9 candidate).
const COVER_ACTION_KINDS = [
  "cover_open", "cover_close", "cover_stop", "cover_set_position",
];
const DEVICE_ACTION_KINDS = [
  "device_turn_on", "device_turn_off", "device_toggle",
];

/** entity_id → domain prefix; "" when unparseable (no dot). */
function targetDomain(entityId) {
  const s = String(entityId || "");
  const i = s.indexOf(".");
  return i > 0 ? s.slice(0, i) : "";
}

/**
 * Kind↔target compatibility for one staged action. Returns null when
 * compatible or not checkable; otherwise {field, text} — the card renders
 * text after the location tag, and summarizeValidation groups on the part
 * after the last "：" (fixed tails group repeats; the production incident's
 * two actions collapse into one ×2 row).
 * - device_* on cover.* → error (core no-op — the incident class)
 * - cover_* on non-cover → error (cover services do not drive those)
 * - shared_demand_* → exempt (the demand path routes by domain:
 *   demand_drive_service maps cover → open_cover/close_cover)
 * - group actions → members expand; ANY bad member = error (decision B)
 * - existence is NOT checked (targets may be created later; unknown or
 *   unparseable domains never flag — false positives are worse here)
 */
export function actionTargetMismatch(a, egMembers) {
  if (!a) return null;
  const kind = String(a.kind || "");
  const isCoverKind = COVER_ACTION_KINDS.includes(kind);
  const isDeviceKind = DEVICE_ACTION_KINDS.includes(kind);
  if (!isCoverKind && !isDeviceKind) return null; // demand/service/event exempt
  const label = ACTION_LABELS[kind] || kind;
  const bad = (ent) => {
    const dom = targetDomain(ent);
    if (!dom) return false;
    return isCoverKind ? dom !== "cover" : dom === "cover";
  };
  const target = String(a.target || "").trim();
  if (target) {
    if (!bad(target)) return null;
    if (isDeviceKind) {
      const fix = kind === "device_turn_on"
        ? "請改用「開啟 cover」（cover_open）"
        : kind === "device_turn_off"
          ? "請改用「關閉 cover」（cover_close）"
          : "cover 無切換對應——請拆成「開啟 cover」／「關閉 cover」兩條規則";
      return {
        field: "target",
        text: `${label} 對 ${targetDomain(target)} 實體是 no-op（HA 核心靜默忽略、設備永不動作、回授永 unconfirmed）；${fix}`,
      };
    }
    return {
      field: "target",
      text: `${label} 只能驅動 cover 實體（目前目標 ${target} 派工時不會有任何動作）；請改選 cover 目標或改用設備動作`,
    };
  }
  const grp = String(a.group || "").trim();
  if (grp && egMembers instanceof Map) {
    const bads = (egMembers.get(grp) || []).filter(bad);
    if (bads.length) {
      const why = isDeviceKind
        ? "turn 類服務對 cover 成員是 no-op"
        : "cover 動作無法驅動非 cover 成員";
      return {
        field: "group",
        text: `實體群組「${grp}」成員 ${bads.join("、")} 不相容（${why}）；請改選全相容群組或拆分`,
      };
    }
  }
  return null;
}

function validateAction(a, tag, errors, loc, egIds, egMembers) {
  if (!ACTION_KINDS.includes(a.kind)) {
    errors.push({ ...loc, field: "kind", text: `${tag}：動作類型無效` });
    return;
  }
  const grp = String(a.group || "").trim();
  if (ACTUATION_KINDS.includes(a.kind)) {
    const hasTarget = !!String(a.target || "").trim();
    if (!hasTarget && !grp) {
      errors.push({ ...loc, field: "target", text: `${tag}：請填目標 entity 或選實體群組` });
    }
    if (hasTarget && grp) {
      errors.push({ ...loc, field: "group", text: `${tag}：entity 與群組互斥——只能選一種` });
    }
    if (grp) {
      if (!GROUP_ID_RE.test(grp)) {
        errors.push({ ...loc, field: "group", text: `${tag}：群組 ID 格式無效（小寫英數字／底線）` });
      }
      if (egIds && !egIds.has(grp)) {
        errors.push({ ...loc, field: "group", text: `${tag}：實體群組「${grp}」不存在——請先建立或改選` });
      }
    }
  } else if (grp) {
    errors.push({ ...loc, field: "group", text: `${tag}：此動作類型不支援實體群組` });
  }
  if (a.kind === "service_call" &&
      !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(String(a.service || ""))) {
    errors.push({ ...loc, field: "service", text: `${tag}：服務須為 domain.name 格式` });
  }
  if (a.kind === "fire_event" && !/^[a-z0-9_]+$/.test(String(a.event_type || ""))) {
    errors.push({ ...loc, field: "event_type", text: `${tag}：事件類型須為小寫英數字` });
  }
  if (a.kind === "cover_set_position") {
    const pos = Number((a.data || {}).position);
    if (Number.isNaN(pos) || pos < 0 || pos > 100) {
      errors.push({ ...loc, field: "position", text: `${tag}：position 須為 0–100` });
    }
  }
  if (!(Number(a.delay_after) >= 0)) errors.push({ ...loc, field: "delay_after", text: `${tag}：delay_after 不得為負` });
  if (!ON_FAILURE_MODES.includes(a.on_failure)) {
    errors.push({ ...loc, field: "on_failure", text: `${tag}：on_failure 無效` });
  }
  // v0.21.0: kind↔target domain compatibility (decision A hard-block,
  // decision B any-member) — the production 開啟外遮陰 incident class.
  const mm = actionTargetMismatch(a, egMembers);
  if (mm) errors.push({ ...loc, field: mm.field, text: `${tag}：${mm.text}` });
}

/** Client-side pre-validation before save, returning STRUCTURED errors.
 *  Each entry carries its staged location (gi/ri/ci/ai/ti + field) so the
 *  card can mark the offending row inline and collapse repeats into one
 *  summary, instead of listing every error in the header. Mirrors the
 *  integration's rules.py validators so a bad payload is caught in the
 *  card, not as a WS error round-trip. */
export function validateStagedDetailed(staged) {
  const errors = [];
  // Entity groups（實體群組）: name required, id format/uniqueness. The id
  // set also feeds action.group existence checks below (skipped for the
  // legacy staged shape without entityGroups).
  const egList = Array.isArray(staged.entityGroups) ? staged.entityGroups : null;
  const egIds = egList ? new Set(egList.map((g) => String((g || {}).id || ""))) : null;
  // v0.21.0: gid → members for the domain guard's group expansion.
  const egMembers = new Map();
  if (egList) {
    for (const g of egList) {
      const n = normalizeEntityGroup(g);
      if (n.id) egMembers.set(n.id, n.members || []);
    }
  }
  if (egList) {
    const seenIds = new Set();
    egList.forEach((g, ei) => {
      const n = normalizeEntityGroup(g);
      const tag = `實體群組 #${ei + 1}`;
      if (!n.name) errors.push({ scope: "entityGroup", ei, field: "name", text: `${tag}：名稱必填` });
      if (n.id && !GROUP_ID_RE.test(n.id)) {
        errors.push({ scope: "entityGroup", ei, field: "id", text: `${tag}：群組 ID 格式無效（小寫英數字／底線）` });
      }
      if (n.id && seenIds.has(n.id)) {
        errors.push({ scope: "entityGroup", ei, field: "id", text: `${tag}：群組 ID 重複` });
      }
      if (n.id) seenIds.add(n.id);
    });
  }
  (staged.thresholds || []).forEach((t, ti) => {
    const tag = `門檻值 #${ti + 1}`;
    const loc = { scope: "threshold", ti };
    if (!String(t.name || "").trim()) errors.push({ ...loc, field: "name", text: `${tag}：名稱必填` });
    if (Number.isNaN(Number(t.value))) errors.push({ ...loc, field: "value", text: `${tag}：值必須是數字` });
    if (Number(t.min) > Number(t.max)) {
      errors.push({ ...loc, field: "min", text: `${tag}：最小值不得大於最大值` });
    }
    if (!(Number(t.step) > 0)) {
      errors.push({ ...loc, field: "step", text: `${tag}：step 必須大於 0` });
    }
    // Adopted thresholds are NOT an error here: thresholds_save carries them
    // through untouched (the rc number entity stays the source). The card
    // renders their value column read-only.
  });
  (staged.groups || []).forEach((g, gi) => {
    const gtag = `群組 #${gi + 1}`;
    if (!String(g.name || "").trim()) errors.push({ scope: "group", gi, field: "name", text: `${gtag}：名稱必填` });
    (g.rules || []).forEach((r, ri) => {
      const tag = `${gtag} 規則 #${ri + 1}`;
      const loc = { scope: "rule", gi, ri };
      if (!String(r.name || "").trim()) errors.push({ ...loc, field: "name", text: `${tag}：名稱必填` });
      if (!(Number(r.cooldown) >= 0)) errors.push({ ...loc, field: "cooldown", text: `${tag}：cooldown 不得為負` });
      if (r.trigger === "edge" && !EDGE_DIRECTIONS.includes(r.edge_direction)) {
        errors.push({ ...loc, field: "trigger", text: `${tag}：邊緣觸發需要方向（上升／下降）` });
      }
      if (r.trigger === "edge" && Number(r.duration_seconds) > 0) {
        errors.push({ ...loc, field: "duration_seconds", text: `${tag}：邊緣觸發不能同時有持續時間` });
      }
      if (r.max_runtime_seconds !== null && r.max_runtime_seconds !== undefined &&
          r.max_runtime_seconds !== "" && !(Number(r.max_runtime_seconds) > 0)) {
        errors.push({ ...loc, field: "max_runtime_seconds", text: `${tag}：最大運轉須為正數或留空` });
      }
      validateNode(r.conditions, tag, errors, { scope: "condition", gi, ri });
      (r.actions || []).forEach((a, ai) => {
        validateAction(a, `${tag} 動作 #${ai + 1}`, errors, { scope: "action", gi, ri, ai }, egIds, egMembers);
      });
    });
    // Duplicate guard (v0.6.0): the 複製 button starts an identical copy for
    // editing; saving two rules that would serialize identically (minus
    // name/id) is refused — edit the copy first.
    const seenIdentities = new Map();
    (g.rules || []).forEach((r, ri) => {
      const key = ruleIdentity(r);
      if (seenIdentities.has(key)) {
        errors.push({
          scope: "rule", gi, ri, field: "duplicate",
          text: `群組 #${gi + 1} 規則 #${ri + 1}：與規則 #${seenIdentities.get(key) + 1} 內容完全相同——請修改後再儲存`,
        });
      } else {
        seenIdentities.set(key, ri);
      }
    });
  });
  return errors.map((e) => ({ ...e, reason: e.text.slice(e.text.lastIndexOf("：") + 1) }));
}
export function validateStaged(staged) {
  return validateStagedDetailed(staged).map((e) => e.text);
}

/** Group detailed errors by (field, reason) — the screenshot case was 12
 *  identical "感測器必填" lines. Returns groups sorted by count desc,
 *  each with up to two example locations for a jump-to-first target. */
export function summarizeValidation(detailed) {
  const byKey = new Map();
  for (const e of detailed || []) {
    const reason = e.text.slice(e.text.lastIndexOf("：") + 1);
    const key = `${e.field}|${reason}`;
    if (!byKey.has(key)) {
      byKey.set(key, { field: e.field, reason, count: 0, examples: [] });
    }
    const g = byKey.get(key);
    g.count += 1;
    if (g.examples.length < 2) g.examples.push(e);
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count);
}

// ---------------------------------------------------------- entity display

/** Resolve one entity reference for display (the resolver behind every
 *  entity label in the card). Compact by default: the friendly name is the
 *  primary text and the entity_id rides in the tooltip; showId/showState
 *  add the id annotation and the live state badge independently. A missing
 *  entity ALWAYS renders as its id with a ⚠ marker — never blank, even in
 *  compact mode, because there is no name to show. */
export function entDetailParts(states, entityId, detail) {
  const id = String(entityId == null ? "" : entityId);
  const d = detail || {};
  const s = states ? states[id] : null;
  if (!s || typeof s !== "object") {
    return { id, name: id, state: "", unit: "", missing: true, showId: !!d.id, showState: false };
  }
  const attrs = s.attributes || {};
  return {
    id,
    name: String(attrs.friendly_name || id),
    state: s.state == null ? "" : String(s.state),
    unit: String(attrs.unit_of_measurement || ""),
    missing: false,
    showId: !!d.id,
    showState: !!d.state,
  };
}

/** State badge tone class for the display resolver (open-family green,
 *  off-family neutral; everything else stays neutral). */
export function entStateTone(state) {
  const s = String(state || "");
  if (["open", "opening", "on", "home", "playing", "paused"].includes(s)) return "on";
  if (["closed", "closing", "off", "idle", "stopped"].includes(s)) return "off";
  return "";
}

/** v0.14.3: current value of a threshold for the 狀態徽章 display in
 *  condition tokens — adopted (rollup-causal) thresholds are read-only and
 *  ride their bound entity's live state (＋ its unit); internal thresholds
 *  use their stored value. Returns {value, unit} or null when there is
 *  nothing to show (missing entity / empty state / empty value). */
export function thresholdCurrentValue(th, states) {
  if (!th || typeof th !== "object") return null;
  if (th.adopted) {
    const eid = String(th.entity_id || "");
    const s = eid && states ? states[eid] : null;
    if (s && s.state !== undefined && s.state !== null && s.state !== "") {
      const attrs = s.attributes || {};
      return {value: String(s.state), unit: String(attrs.unit_of_measurement || th.unit || "")};
    }
    return null;
  }
  const v = th.value;
  if (v === undefined || v === null || v === "") return null;
  return {value: String(v), unit: String(th.unit || "")};
}
// ---------- entity picker（方案1：自建 picker 的呈現邏輯） ----------
export const EP_DOMAIN_LABEL = {
  cover: "Cover・捲揚／遮陰", switch: "Switch・繼電器／開關", sensor: "Sensor・感測器",
  binary_sensor: "Binary Sensor・二元感測", input_boolean: "Input Boolean・布林開關",
  input_number: "Input Number・數值輸入", input_select: "Input Select・選單",
  fan: "Fan・風扇", light: "Light・燈", automation: "Automation・自動化", number: "Number・數值",
};
export const EP_DOMAIN_ICON = {
  cover: "▤", switch: "⏻", sensor: "◎", binary_sensor: "◑", input_boolean: "◉",
  input_number: "＃", input_select: "☰", fan: "✻", light: "💡", automation: "⚙", number: "＃",
};

export function epDomainLabel(domain) {
  return EP_DOMAIN_LABEL[domain] || domain || "";
}

export function epDomainIcon(domain) {
  return EP_DOMAIN_ICON[domain] || "·";
}

// State chip for picker rows / selected pills: tone class + text.
// on = open family (green), off = closed family, un = unavailable/unknown (warn).
export function epStateChip(state) {
  const raw = String(state == null ? "" : state);
  const s = raw.toLowerCase();
  if (!raw) return { cls: "", text: "" };
  if (["open", "opening", "on", "home", "playing", "paused"].includes(s)) return { cls: "on", text: raw };
  if (["closed", "closing", "off", "idle", "stopped"].includes(s)) return { cls: "off", text: raw };
  if (s === "unavailable" || s === "unknown") return { cls: "un", text: raw };
  return { cls: "", text: raw };
}

// Recently-used list: newest first, deduped, capped.
export function epPushRecent(list, id, max = 8) {
  const out = [id];
  for (const x of list || []) {
    if (x !== id && !out.includes(x)) out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

// Sectionize candidates for the picker list.
// grouped=false (search text or domain chip active) → one flat section.
// grouped=true → 最近使用 first (recents resolved within cands; they also remain
// inside their domain groups below, as in the approved mockup), then domain
// groups with "Label（count）" headers,
// domains in domainOrder first, the rest alphabetical.
export function epSectionize(cands, recentsIds, domainOrder, grouped) {
  const list = cands || [];
  if (!grouped) return [{ header: "", items: list }];
  const secs = [];
  const byId = new Map(list.map((c) => [c.id, c]));
  const rec = (recentsIds || []).map((id) => byId.get(id)).filter(Boolean);
  if (rec.length) secs.push({ header: "最近使用", items: rec });
  const byDomain = new Map();
  for (const c of list) {
    if (!byDomain.has(c.domain)) byDomain.set(c.domain, []);
    byDomain.get(c.domain).push(c);
  }
  const order = (domainOrder || []).filter((d) => byDomain.has(d));
  const extra = [...byDomain.keys()].filter((d) => !order.includes(d)).sort();
  for (const d of [...order, ...extra]) {
    secs.push({ header: `${epDomainLabel(d)}（${byDomain.get(d).length}）`, items: byDomain.get(d) });
  }
  return secs;
}


// ---------------------------------------------------------- entity picker

export const SENSOR_PICKER_DOMAINS = ["sensor", "input_number", "input_boolean", "input_select", "binary_sensor"];
export const ACT_PICKER_DOMAINS = ["cover", "switch", "input_boolean", "fan", "light"];
// v0.22.0: condition-target picker domains — the sensor-domain list plus the
// string-state device domains (decision A: cover+switch+fan+light). Their
// states are strings, so only eq/ne comparisons are meaningful (the guard
// below enforces it at save time; the editor hints it live).
export const CONDITION_PICKER_DOMAINS = [...SENSOR_PICKER_DOMAINS, "cover", "switch", "fan", "light"];
// Domains whose states are always strings — numeric ordering ops and numeric
// targets never match against them (engine float() coercion fails → dead
// condition, the same silent-failure family as the v0.21.0 action incident).
export const STRING_STATE_DOMAINS = ["cover", "switch", "input_boolean", "binary_sensor", "input_select", "fan", "light"];

/** Entity candidates for the picker: filter by domain set, match the
 *  query against entity_id AND friendly_name (the old datalist matched
 *  only the id, so similar ids like ..._bei_1 / ..._bei_2 were
 *  indistinguishable). Sorted by friendly name, then id. */
export function entityCandidates(states, domains, query) {
  const allowed = new Set(domains || []);
  const q = String(query || "").trim().toLowerCase();
  const out = [];
  for (const [key, s] of Object.entries(states || {})) {
    if (!s || typeof s !== "object") continue;
    const entityId = s.entity_id || key;
    if (!entityId) continue;
    const domain = String(entityId).split(".")[0];
    if (allowed.size && !allowed.has(domain)) continue;
    const name = (s.attributes && s.attributes.friendly_name) || entityId;
    if (q && !String(entityId).toLowerCase().includes(q) && !String(name).toLowerCase().includes(q)) continue;
    out.push({
      id: entityId,
      name: String(name),
      domain,
      state: s.state,
      unit: (s.attributes && s.attributes.unit_of_measurement) || "",
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return out;
}

// ------------------------------------------------------- service picker
// v0.19.0: 呼叫服務 assistance — the service catalog normalized from the
// LIVE hass.services registry (read-only; zero engine changes). On HA
// 2026.12+ `hass.services` is a plain {domain: {name: meta}} map; older
// frontends wrapped it in `.domains` — accept both shapes defensively.
// The registry is untrusted input: malformed/null entries are skipped.

/** Normalize raw hass.services → {domain: [entry]}, entries sorted by id.
 *  entry: {id, domain, name, description, fields[], targetDomains[], responseRequired}
 *  fields[]: {key, required, example, description, selectorType} */
export function svcCatalog(services) {
  const root = services && typeof services === "object"
    ? (services.domains && typeof services.domains === "object" ? services.domains : services)
    : {};
  const out = {};
  for (const [dom, svs] of Object.entries(root)) {
    if (!svs || typeof svs !== "object" || Array.isArray(svs)) continue;
    const arr = [];
    for (const [name, meta] of Object.entries(svs)) {
      if (!meta || typeof meta !== "object" || Array.isArray(meta)) continue;
      const fields = [];
      const f = meta.fields;
      if (f && typeof f === "object" && !Array.isArray(f)) {
        for (const [k, fv] of Object.entries(f)) {
          if (!fv || typeof fv !== "object") continue;
          let selectorType = "";
          if (fv.selector && typeof fv.selector === "object" && !Array.isArray(fv.selector)) {
            // The selector VALUE may be null ({text: null} = default config) —
            // the KEY is the type; never read into the value.
            const st = Object.keys(fv.selector)[0];
            if (st) selectorType = st;
          }
          fields.push({
            key: k,
            required: fv.required === true,
            example: fv.example !== undefined && fv.example !== null ? String(fv.example) : "",
            description: typeof fv.description === "string" ? fv.description : "",
            selectorType,
          });
        }
      }
      const targetDomains = [];
      const tg = meta.target && typeof meta.target === "object" ? meta.target.entity : null;
      if (Array.isArray(tg)) {
        for (const t of tg) {
          if (t && Array.isArray(t.domain)) {
            for (const d of t.domain) if (d && !targetDomains.includes(d)) targetDomains.push(d);
          }
        }
      }
      arr.push({
        id: `${dom}.${name}`,
        domain: dom,
        name: typeof meta.name === "string" ? meta.name : "",
        description: typeof meta.description === "string" ? meta.description : "",
        fields,
        targetDomains,
        responseRequired: !!(meta.response && typeof meta.response === "object" && meta.response.optional === false),
      });
    }
    arr.sort((a, b) => a.id.localeCompare(b.id));
    if (arr.length) out[dom] = arr;
  }
  return out;
}

/** Flat list of every catalog entry. */
export function svcFlat(catalog) {
  const out = [];
  for (const arr of Object.values(catalog || {})) for (const e of arr || []) out.push(e);
  return out;
}

/** Lookup one entry by "domain.name" id; null when absent. */
export function svcFind(catalog, id) {
  const dom = String(id || "").split(".")[0];
  const arr = (catalog || {})[dom];
  if (!Array.isArray(arr)) return null;
  return arr.find((e) => e.id === id) || null;
}

/** Query filter over id / name / description / field keys; sorted by id. */
export function svcCandidates(catalog, query) {
  const q = String(query || "").trim().toLowerCase();
  let rows = svcFlat(catalog);
  if (q) {
    rows = rows.filter((e) =>
      e.id.toLowerCase().includes(q) ||
      e.name.toLowerCase().includes(q) ||
      e.description.toLowerCase().includes(q) ||
      e.fields.some((f) => f.key.toLowerCase().includes(q)));
  }
  rows.sort((a, b) => a.id.localeCompare(b.id));
  return rows;
}

/** Domain chips: [{domain, count}] — count desc, then domain asc. */
export function svcDomainChips(catalog) {
  const out = [];
  for (const [dom, arr] of Object.entries(catalog || {})) {
    if (Array.isArray(arr) && arr.length) out.push({ domain: dom, count: arr.length });
  }
  out.sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  return out;
}

/** Picker-row sub-line: friendly name → description → field summary. */
export function svcRowSub(e) {
  if (!e) return "";
  if (e.name) return e.name;
  if (e.description) return e.description;
  if (e.fields && e.fields.length) {
    const parts = e.fields.slice(0, 4).map((f) => f.key + (f.required ? "*" : ""));
    return parts.join(", ") + (e.fields.length > 4 ? " …" : "");
  }
  return "";
}

/** Insert `str` at [start,end) of text; returns {text,start,end} (caret after). */
export function svcInsertAtCursor(text, start, end, str) {
  const t = String(text == null ? "" : text);
  const s = String(str == null ? "" : str);
  const a = Math.max(0, Math.min(start == null ? t.length : start, t.length));
  const b = Math.max(a, Math.min(end == null ? a : end, t.length));
  return { text: t.slice(0, a) + s + t.slice(b), start: a + s.length, end: a + s.length };
}

/** Insert a `key=` data line at the cursor. When a line already starts with
 *  `key=`, the caret jumps there instead (no duplicate). Mid-line insertion
 *  gets a leading newline. Pure — the card applies it to the textarea. */
export function svcInsertKeyAtCursor(text, start, end, key) {
  const t = String(text == null ? "" : text);
  const k = String(key == null ? "" : key);
  if (!k) return { text: t, start: start == null ? t.length : start, end: end == null ? (start == null ? t.length : start) : end };
  const escRe = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = t.search(new RegExp("^" + escRe + "=", "m"));
  if (m >= 0) {
    const pos = m + k.length + 1;
    return { text: t, start: pos, end: pos };
  }
  const s = Math.max(0, Math.min(start == null ? t.length : start, t.length));
  const pre = s > 0 && t[s - 1] !== "\n" ? "\n" : "";
  return svcInsertAtCursor(t, s, end == null ? s : end, pre + k + "=");
}

// ------------------------------------------------------- dry-run + records

function targetText(c, thresholdNames) {
  const t = (c || {}).target || {};
  if (t.threshold_id) {
    // v0.14.2: prefer the threshold's NAME when the caller supplies an
    // id→name map; the raw id stays as the fallback for dangling refs.
    const name = thresholdNames && thresholdNames[t.threshold_id];
    return `門檻值 ${name || t.threshold_id}`;
  }
  if (t.entity) return String(t.entity);
  return `值 ${t.value}`;
}

/** One-line zh-Hant summary of a dry-run hit (serialize_hit shape). */
export function fmtHit(hit, labelEntity, thresholdNames) {
  // labelEntity: optional plain-text entity labeler (the card passes one so
  // dry-run lines show friendly names per the display options). Default: the
  // raw entity_id — diagnostics stay exact when no labeler is supplied.
  const lbl = typeof labelEntity === "function"
    ? labelEntity
    : (id) => String(id == null ? "" : id);
  const lane = LANE_LABELS[hit.lane] || hit.lane || "";
  const conds = (hit.conditions || [])
    .map((c) => {
      const mark = c.matched ? "✓" : "✗";
      let detail;
      if (c.kind === "band") {
        detail = `區間 ${c.zone || "?"}`;
      } else if (c.kind === "state") {
        detail = `${c.op === "ne" ? "≠" : "="} ${c.value}`;
      } else if (c.kind === "attribute") {
        detail = `${c.attr || "?"} ${c.op} ${targetText(c, thresholdNames)}`;
      } else {
        detail = `${c.op} ${targetText(c, thresholdNames)}`;
      }
      const current = c.current === null || c.current === undefined
        ? "unknown"
        : c.current;
      return `${lbl(c.sensor) || "?"} ${detail}（現值 ${current}）${mark}`;
    })
    .join("；");
  let would;
  if (hit.would_execute) would = "會執行";
  else if (hit.actionable) would = "符合但未執行（D5／手動暫停）";
  else would = "不執行";
  const shadow = hit.shadowed ? "（已被先手規則遮蔽）" : "";
  const cooldown = hit.cooldown_ok === false ? "（cooldown 抑制中）" : "";
  return `${hit.rule || hit.rule_id}［${lane}］：${conds} → ${would}${shadow}${cooldown}`;
}

/** One dispatched action step as a zh-Hant label (record actions[]). */
export function fmtActionStatus(a) {
  const status = STATUS_LABELS[a.status] || a.status || "?";
  const fb = a.feedback ? `・${FEEDBACK_LABELS[a.feedback] || a.feedback}` : "";
  const name = ACTION_LABELS[a.kind] || a.kind;
  const members = Array.isArray(a.members) ? a.members : null;
  if (members && members.length) {
    // Group step (decision ★3): n/N summary + per-member marks. The group
    // name rides in the backend detail ("entity group 'X' n/N"); ⚠ marks an
    // executed-but-unconfirmed member (★2 negative path).
    const gm = String(a.detail || "").match(/entity group '(.+?)' (\d+)\/(\d+)/);
    const gname = gm ? gm[1] : "";
    const ok = members.filter((m) => m && m.status === "executed").length;
    const total = gm ? Number(gm[3]) : members.length;
    const marks = members.map((m) => {
      const t = String((m && m.target) || "").split(".").pop() || "?";
      let mark = { executed: "✓", failed: "✗", skipped: "⊘" }[m && m.status] || "?";
      if (m && m.status === "executed" && m.feedback === "unconfirmed") mark = "⚠";
      const d = m && m.detail && m.status !== "executed" ? `(${m.detail})` : "";
      return `${t} ${mark}${d}`;
    });
    return `${name} 群組「${gname}」${ok}/${total} ${status}${fb}：${marks.join(" / ")}`;
  }
  const detail = a.detail ? `（${a.detail}）` : "";
  const target = a.target ? ` ${a.target}` : "";
  return `${name}${target} ${status}${fb}${detail}`;
}

export function isCutoffRecord(rec) {
  return !!(rec && rec.cutoff);
}

/** Unified record category (v0.27.0 — engine v0.14.0+). Priority: the
 *  structural cutoff verdict first (the executor appends `cutoff` to the
 *  stored record after dispatch), then the engine's build-time
 *  `record_kind`, then legacy derivation for records written before
 *  v0.14.0. Values: "fire" | "reassert" | "gated" | "cooldown_skip" |
 *  "cutoff"; unknown future kinds pass through as-is (callers badge what
 *  they know and ignore the rest). */
export function recordKind(rec) {
  const r = rec || {};
  if (r.cutoff) return "cutoff";
  if (r.record_kind) return r.record_kind;
  return r.cooldown_skipped ? "cooldown_skip" : "fire";
}

export function recordIsReassert(rec) { return recordKind(rec) === "reassert"; }
export function recordIsGated(rec) { return recordKind(rec) === "gated"; }

/** zh-Hant summary of a cutoff record's verdict. */
/** v0.18.2: date part of an epoch-seconds timestamp — the records tab's
 *  日期 column. Compact = MM-DD (the column); full = YYYY-MM-DD 星期X
 *  (the hover tooltip). Local timezone, same as the 時間 column. */
export function fmtDate(ts, full = false) {
  if (!ts) return "—";
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  if (full) {
    const wd = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 星期${wd}`;
  }
  return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** v0.26.0: HH:MM:SS local-time part of an epoch-seconds timestamp — the
 *  records tab's 時間 column (single source; the card's _fmtClock delegates
 *  here so the search haystack and the displayed string can never drift).
 *  "—" for a missing ts, same convention as fmtDate. */
export function fmtClock(ts) {
  if (!ts) return "—";
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtCutoff(cutoff) {
  const elapsed = Math.round(Number(cutoff.elapsed) || 0);
  const limit = Math.round(Number(cutoff.limit) || 0);
  const over = Math.round(Number(cutoff.exceeded_by) || 0);
  return `超時截止：運轉 ${elapsed}s（上限 ${limit}s，超過 ${over}s）`;
}

/** Condition snapshot line for the records table (✓/✗ per condition).
 *  labelSensor (optional): friendly-name function for the sensor id —
 *  the test-fire panel passes one so condition lines read like the
 *  rest of the card; omitted → the raw id (records-tab behavior). */
export function fmtSnapshot(c, thresholdNames, labelSensor) {
  const mark = c.matched ? "✓" : "✗";
  const sensor =
    (typeof labelSensor === "function" && labelSensor(c.sensor)) ||
    c.sensor || "?";
  if (c.kind === "band") {
    return `${sensor} 區間 ${c.zone || "?"}（現值 ${c.current ?? "unknown"}）${mark}`;
  }
  if (c.kind === "state") {
    return `${sensor} ${c.op === "ne" ? "≠" : "="} ${c.value}（現值 ${c.current ?? "unknown"}）${mark}`;
  }
  if (c.kind === "attribute") {
    return `${sensor} ${c.attr || "?"} ${c.op} ${targetText(c, thresholdNames)}（現值 ${c.current ?? "unknown"}）${mark}`;
  }
  return `${sensor} ${c.op} ${targetText(c, thresholdNames)}（現值 ${c.current ?? "unknown"}）${mark}`;
}

// ------------------------------------------------- records search (v0.26.0)
// String search for the 紀錄 tab. The haystack is built from everything the
// row DISPLAYS plus the raw identifiers behind it, so a query can hit either
// the zh-Hant label or the machine token: group/rule names, verdict + lane +
// edge badges, condition snapshot lines (threshold names resolved), action
// dispatch lines, cutoff line, repeat count and the date/time strings. Pure
// and DOM-free — the card only wires the input and re-renders.

/** One condition snapshot line's searchable text (same fields as
 *  fmtSnapshot, without the ✓/✗ mark — searching for a mark is not a
 *  thing). Internal helper; recordHaystack is the public entry. */
function condHaystack(c, thresholdNames) {
  const cc = c || {};
  const t = cc.target || {};
  const parts = [
    cc.sensor,
    cc.kind === "band" ? `區間 ${cc.zone || "?"}` : `${cc.op || ""}`,
    t.threshold_id, t.entity,
    t.value !== "" && t.value != null ? t.value : "",
    cc.value != null ? cc.value : "",
    cc.attr || "",
    cc.current != null ? cc.current : "",
  ];
  if (thresholdNames && t.threshold_id && thresholdNames[t.threshold_id]) {
    parts.push(thresholdNames[t.threshold_id]);
  }
  return parts.filter((x) => x != null && x !== "").join(" ");
}

/** Searchable text of one record (see the section note above). */
export function recordHaystack(rec, thresholdNames) {
  const r = rec || {};
  const parts = [
    r.group, r.rule, r.rule_id,
    r.lane === "control" ? "控制" : r.lane === "judgment" ? "研判" : r.lane,
    r.edge ? "邊緣" : "",
    recordIsReassert(r) ? "補觸發" : "",
    recordIsGated(r) ? "僅記錄" : "",
    isCutoffRecord(r) ? "截止" : r.cooldown_skipped ? "cooldown 跳過" : "命中",
    fmtDate(r.ts), fmtDate(r.ts, true), fmtClock(r.ts),
    r.repeat_count > 1 ? `×${r.repeat_count}` : "",
  ];
  for (const c of r.conditions || []) parts.push(condHaystack(c, thresholdNames));
  for (const a of r.actions || []) {
    const aa = a || {};
    parts.push(
      aa.kind, ACTION_LABELS[aa.kind] || "", aa.target, aa.service, aa.event_type,
      aa.status, STATUS_LABELS[aa.status] || "", aa.feedback,
      FEEDBACK_LABELS[aa.feedback] || "", aa.detail,
      Array.isArray(aa.members)
        ? aa.members.map((m) => (m && m.target) || "").join(" ")
        : "",
    );
  }
  if (isCutoffRecord(r)) parts.push(fmtCutoff(r.cutoff));
  return parts.filter((x) => x != null && x !== "").join(" ").toLowerCase();
}

/** Case-insensitive substring match of a record against the search query.
 *  Empty/whitespace-only query matches everything (the filter is off). */
export function recordMatchesQuery(rec, query, thresholdNames) {
  const q = String(query == null ? "" : query).trim().toLowerCase();
  if (!q) return true;
  return recordHaystack(rec, thresholdNames).includes(q);
}

// ------------------------------------------------- records pagination (v0.28.0)
// Page sizes offered by the 紀錄 tab's pager. The chosen size is a personal
// preference (localStorage); the page NUMBER is session-only — the ring
// shifts under the viewer as new records arrive, so a saved page number
// would silently point at different content after a reload.
export const REC_PAGE_SIZES = [20, 50, 100];
export const REC_PAGE_DEFAULT = 20;

/** Validate a saved page size against REC_PAGE_SIZES; fall back to default. */
export function recPageSizeFromSaved(raw) {
  const n = Number(raw);
  return REC_PAGE_SIZES.includes(n) ? n : REC_PAGE_DEFAULT;
}

/**
 * Slice one page out of an (already filtered) record list. Pure + clamping:
 * an out-of-range page converges to the nearest valid one (1 … pageCount),
 * an empty list is page 1 of 0 with no items (the card hides its pager then).
 * `offset` is the index of the first item in the FULL list — the card's #
 * column shows offset+i+1 so row numbers stay stable and meaningful across
 * pages. Returns {items, page, pageCount, size, offset}.
 */
export function paginateList(list, page, pageSize) {
  const items = Array.isArray(list) ? list : [];
  const size = REC_PAGE_SIZES.includes(Number(pageSize))
    ? Number(pageSize)
    : REC_PAGE_DEFAULT;
  const pageCount = Math.ceil(items.length / size);
  const p = Math.min(
    Math.max(1, Math.floor(Number(page)) || 1),
    Math.max(1, pageCount)
  );
  const start = (p - 1) * size;
  return {
    items: items.slice(start, start + size),
    page: p,
    pageCount,
    size,
    offset: start,
  };
}

// ------------------------------------------------------- test-fire (v0.20.0)
// Pure helpers for the card's per-rule 測試（dry-run 預測）/ 實測（one-shot
// real dispatch）panels. The engine halves live in the integration
// (rule_test_fire / rule_test_fire_status, engine v0.8.0); everything
// here is DOM-free and unit-tested.

/** Expected end state per actuation kind — twin of the engine's
 *  _FEEDBACK_STATES (executor.py). Kinds without a deterministic
 *  expected state (cover_stop/toggle/set_position/service_call/
 *  fire_event) map to "". */
export const FEEDBACK_EXPECTED = {
  cover_open: "open",
  cover_close: "closed",
  device_turn_on: "on",
  device_turn_off: "off",
  shared_demand_on: "on",
  shared_demand_off: "off",
};

export function feedbackExpectedState(kind) {
  return FEEDBACK_EXPECTED[kind] || "";
}

/** One action as a zh-Hant "what" line for the confirm dialog and the
 *  fire/dry panels: 關閉設備 外遮陰1（南） → closed（延遲 5s）.
 *  labelEntity: friendly-name function; egName: entity-group name
 *  function (group-targeted actions show ▦ name instead of an id). */
export function fireActionWhat(a, labelEntity, egName) {
  const r = a && typeof a === "object" ? a : {};
  const name = ACTION_LABELS[r.kind] || r.kind || "?";
  let target = "";
  if (r.kind === "fire_event") target = String(r.event_type || "");
  else if (r.kind === "service_call") target = String(r.service || "");
  else if (r.group) {
    target = egName ? `▦ ${egName(r.group)}` : String(r.group);
  } else {
    target = labelEntity
      ? String(labelEntity(r.target) || r.target || "")
      : String(r.target || "");
  }
  if (r.kind === "cover_set_position" && r.data &&
      r.data.position !== null && r.data.position !== undefined &&
      r.data.position !== "") {
    target += ` ${r.data.position}%`;
  }
  const exp = feedbackExpectedState(r.kind);
  const delay = Number(r.delay_after) > 0
    ? `（延遲 ${Number(r.delay_after)}s）` : "";
  return `${name}${target ? " " + target : ""}${exp ? ` → ${exp}` : ""}${delay}`;
}

/** Status text for one test-fire step result (step_result dict shape:
 *  {status, feedback?, detail?, members?}). null when there is no
 *  result yet — the caller renders 等待中 itself. Group steps collapse
 *  to a n/N summary (the per-member marks live in the detail line). */
export function fmtFireStepStatus(a) {
  if (!a || typeof a !== "object") return null;
  const status = STATUS_LABELS[a.status] || a.status || "?";
  const fb = a.feedback ? `・${FEEDBACK_LABELS[a.feedback] || a.feedback}` : "";
  const members = Array.isArray(a.members) ? a.members : null;
  if (members && members.length) {
    const ok = members.filter((m) => m && m.status === "executed").length;
    return `群組 ${ok}/${members.length} ${status}${fb}`;
  }
  return `${status}${fb}`;
}

/** Detail line for one test-fire step result: the engine's reason
 *  (a.detail) plus, for group steps, the per-member marks (same glyph
 *  language as the records table: ✓ ✗ ⊘, ⚠ = executed-but-unconfirmed).
 *  "" when there is nothing honest to add. */
export function fmtFireStepDetail(a) {
  if (!a || typeof a !== "object") return "";
  const bits = [];
  if (a.detail) bits.push(String(a.detail));
  const members = Array.isArray(a.members) ? a.members : null;
  if (members && members.length) {
    const marks = members.map((m) => {
      const t = String((m && m.target) || "").split(".").pop() || "?";
      let mk = { executed: "✓", failed: "✗", skipped: "⊘" }[m && m.status] || "?";
      if (m && m.status === "executed" && m.feedback === "unconfirmed") mk = "⚠";
      return `${t} ${mk}`;
    }).join(" · ");
    bits.push(`成員：${marks}`);
  }
  return bits.join("——");
}

/** Elapsed seconds for the fire panel's 用時 clock — anchored to the
 *  ENGINE clock (the status payload's `now`) so a skewed browser clock
 *  can't lie: finished ? finished−started : (lastNow−started) + the
 *  local drift since that sample. */
export function fireElapsedSec(started, finished, lastNow, lastLocalMs, nowMs) {
  if (started == null) return 0;
  if (finished != null) return Math.max(0, Number(finished) - Number(started));
  if (lastNow == null) return 0;
  const base = Math.max(0, Number(lastNow) - Number(started));
  const drift = lastLocalMs != null
    ? Math.max(0, Number(nowMs) - Number(lastLocalMs)) / 1000 : 0;
  return base + drift;
}

/** Remaining seconds of an in-flight delay_after wait — the engine
 *  sends {index,total,elapsed} (elapsed on ITS clock at serialization);
 *  extrapolate with the local drift since that sample. null when no
 *  delay is in flight. */
export function fireDelayRemainSec(delay, lastLocalMs, nowMs) {
  if (!delay || typeof delay !== "object" || delay.total == null) return null;
  const drift = lastLocalMs != null
    ? Math.max(0, Number(nowMs) - Number(lastLocalMs)) / 1000 : 0;
  return Math.max(0, Number(delay.total) - (Number(delay.elapsed) || 0) - drift);
}

/** Baseline snapshot for one rule (store per id after every server
 *  sync — decision ③ keys the 測試/實測 buttons off it). */
export function ruleBaseline(r) {
  return r && r.id ? JSON.stringify(ruleToSave(r)) : null;
}

/** Per-rule dirty check: a rule is testable only when it carries a
 *  server id AND its save payload still equals the last synced
 *  baseline. New (id-less) rules are always dirty — there is nothing
 *  saved to test. */
export function ruleDirtyJson(r, baselineJson) {
  if (!r || !r.id) return true;
  if (baselineJson == null) return true;
  return JSON.stringify(ruleToSave(r)) !== baselineJson;
}

// ---------------------------------------------------------- demand surface

// Shared-demand aggregate member chip text (demands_list payload rows).
export function demandMemberText(m) {
  const name = (m && (m.rule || m.rule_id)) || "?";
  return `${name}[${m && m.matched ? "持守" : "釋放"}]`;
}

// One-line summary of a shared-demand aggregate (diagnostics / tests).
export function fmtDemand(d) {
  const state = d && d.demand_on ? "ON" : "OFF";
  const armed = d && d.armed ? "已武裝" : "未武裝";
  const gate = d && d.gated ? "閘門凍結" : "閘門開啟";
  const supp = d && d.suppressed_reported ? "（抑制已回報）" : "";
  const members = ((d && d.members) || []).map(demandMemberText).join("、") || "（無成員）";
  return `${(d && d.target) || "?"}：${state}・${armed}・${gate}${supp}・成員：${members}`;
}

// ---------------------------------------------------------------- templates

// The four verified templates (plan §6): each returns a GROUP skeleton the
// user fills in (sensors/thresholds/entities) before saving.
export const TEMPLATES = [
  {
    key: "hysteresis",
    name: "遲滯帶控制",
    description: "帶寬往返回差：低於下界開啟、高於上界關閉（遮陰／補水式）",
    build: () => ({
      name: "遲滯帶控制",
      rules: [
        {
          name: "低於下界→開啟",
          trigger: "level",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "band", sensor: "", zone: "below",
              low: {source: "threshold", threshold_id: "", entity: "", value: ""},
              high: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{kind: "device_turn_on", target: "", delay_after: 0, on_failure: "stop"}],
        },
        {
          name: "高於上界→關閉",
          trigger: "level",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "band", sensor: "", zone: "above",
              low: {source: "threshold", threshold_id: "", entity: "", value: ""},
              high: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{kind: "device_turn_off", target: "", delay_after: 0, on_failure: "stop"}],
        },
      ],
    }),
  },
  {
    key: "duration",
    name: "持續時間控制",
    description: "條件持續 N 秒才驅動（風扇式；duration 留 0＝立即）",
    build: () => ({
      name: "持續時間控制",
      rules: [
        {
          name: "持續符合→開啟",
          trigger: "level",
          duration_seconds: 60,
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "compare", sensor: "", op: "gt",
              target: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{kind: "device_turn_on", target: "", delay_after: 0, on_failure: "stop"}],
        },
      ],
    }),
  },
  {
    key: "edge-alert",
    name: "邊緣告警通知",
    description: "穿越瞬間觸發一次：上升告警、下降恢復（水質式）",
    build: () => ({
      name: "邊緣告警通知",
      rules: [
        {
          name: "上升穿越→告警",
          trigger: "edge",
          edge_direction: "rising",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "compare", sensor: "", op: "gt",
              target: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{
            kind: "fire_event", target: "", service: "",
            event_type: "uninus_alert", data: {message: "{rule}：{sensor}＝{value}{unit}"},
            delay_after: 0, on_failure: "stop",
          }],
        },
        {
          name: "下降穿越→恢復",
          trigger: "edge",
          edge_direction: "falling",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "compare", sensor: "", op: "gt",
              target: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{
            kind: "fire_event", target: "", service: "",
            event_type: "uninus_recovered", data: {message: "{rule} 恢復"},
            delay_after: 0, on_failure: "stop",
          }],
        },
      ],
    }),
  },
  {
    key: "shared-demand",
    name: "共用需求",
    description: "命中→共用開關 ON；解除→OFF（多規則共用一個輸出）",
    build: () => ({
      name: "共用需求",
      rules: [
        {
          name: "需求命中→共用 ON",
          trigger: "level",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "compare", sensor: "", op: "gt",
              target: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{kind: "shared_demand_on", target: "", delay_after: 0, on_failure: "stop"}],
        },
        {
          name: "需求解除→共用 OFF",
          trigger: "level",
          cooldown: DEFAULT_COOLDOWN,
          conditions: {
            logic: "all",
            children: [{
              kind: "compare", sensor: "", op: "gt",
              target: {source: "threshold", threshold_id: "", entity: "", value: ""},
            }],
          },
          actions: [{kind: "shared_demand_off", target: "", delay_after: 0, on_failure: "stop"}],
        },
      ],
    }),
  },
];

export function templateSkeleton(key) {
  const t = TEMPLATES.find((x) => x.key === key);
  return t ? t.build() : null;
}

/** Template skeleton → a full editor GROUP row (all _seq fields filled,
 *  ready for staged manipulation). Unknown key → null. */
export function templateToGroup(key) {
  const sk = templateSkeleton(key);
  if (!sk) return null;
  const group = emptyGroup();
  group.name = sk.name;
  group.rules = (sk.rules || []).map((r) => {
    const row = {...emptyRule(), ...r};
    const conds = r.conditions || {};
    row.conditions = {
      logic: conds.logic === "any" ? "any" : "all",
      children: (conds.children || []).map((c) => ({...c, _seq: nextSeq()})),
    };
    row.actions = (r.actions || []).map(
      (a) => ({...emptyAction(), ...a, _seq: nextSeq()})
    );
    row._open = true; // fresh template opens in the editor
    row._seq = nextSeq();
    return row;
  });
  return group;
}

// ------------------------------------------------- sensor → groups query

function leafRefs(cond) {
  const refs = [];
  const c = cond || {};
  if (c.sensor) refs.push(String(c.sensor));
  const targets =
    c.kind === "band" ? [c.low, c.high]
      : c.kind === "compare" ? [c.target]
        : [];
  for (const t of targets) {
    if (t && t.entity) refs.push(String(t.entity));
  }
  return refs;
}

function nodeRefs(node) {
  const out = [];
  if (!node) return out;
  if (Array.isArray(node.children)) {
    for (const child of node.children) out.push(...nodeRefs(child));
  } else {
    out.push(...leafRefs(node));
  }
  return out;
}

/** Which staged groups does this entity touch? (overview query — condition
 *  sensors AND external entity targets, recursively through the tree). */
export function groupsReferencingSensor(groups, sensorId) {
  const want = String(sensorId || "").trim();
  if (!want) return [];
  return (groups || []).filter((g) =>
    (g.rules || []).some((r) => nodeRefs(r.conditions).includes(want))
  );
}

// ------------------------------------------------- action data line format

/** "key=value" lines (one per line, # comments) → data object. Numbers and
 *  true/false coerce; everything else stays a string (placeholders are
 *  strings by design). */
export function parseDataLines(text) {
  const out = {};
  for (const line of String(text || "").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if (/^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
    else if (v === "true") v = true;
    else if (v === "false") v = false;
    if (k) out[k] = v;
  }
  return out;
}

/** data object → "key=value" lines for the editor textarea. */
export function formatDataLines(data) {
  return Object.entries(data || {})
    .map(([k, v]) =>
      `${k}=${typeof v === "object" && v !== null ? JSON.stringify(v) : v}`)
    .join("\n");
}

/** Parse a claim_conflict WS message into {entity, groups} for clean UI. */
export function parseClaimConflict(message) {
  const text = String(message || "");
  const m = text.match(/conflict[^:]*:\s*(.+?)（(.+?)）/);
  if (!m) return {entity: "", groups: [], raw: text};
  return {
    entity: m[1].trim(),
    groups: m[2].split("/").map((s) => s.trim()).filter(Boolean),
    raw: text,
  };
}


// ---------------------------------------------------------- entity groups（實體群組）

/** Group ids mirror the backend's GROUP_ID_RE (^[a-z0-9_]{1,64}$). */
export const GROUP_ID_RE = /^[a-z0-9_]{1,64}$/;

/** Client-generated group id for NEW groups. The backend accepts an explicit
 *  id, and generating it client-side lets actions reference the group before
 *  the save round-trip (and keeps ids stable across rename edits). */
export function newEntityGroupId() {
  const bytes = new Uint8Array(6);
  if (globalThis.crypto && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return "g" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Raw WS/staged entity group → clean {id, name, members} (trim, dedupe,
 *  drop non-strings/empties — members keep picker order). */
export function normalizeEntityGroup(raw) {
  const g = raw && typeof raw === "object" ? raw : {};
  const seen = new Set();
  const members = [];
  for (const x of Array.isArray(g.members) ? g.members : []) {
    if (typeof x !== "string") continue;
    const id = x.trim();
    if (id && !seen.has(id)) { seen.add(id); members.push(id); }
  }
  return { id: String(g.id || "").trim(), name: String(g.name || "").trim(), members };
}

/** Staged entity group → WS entity_group_save payload. group_id is omitted
 *  only for brand-new groups without a client-generated id (fallback path —
 *  the card pre-generates via newEntityGroupId). */
export function entityGroupToSave(g) {
  const n = normalizeEntityGroup(g);
  const payload = { name: n.name, members: n.members };
  if (n.id) payload.group_id = n.id;
  return payload;
}

/** Non-blocking warnings (decision ★6): an empty group executes as
 *  no-members — the card warns, the engine records, nothing drives. */
export function groupEmptyWarnings(staged) {
  const out = [];
  (staged.entityGroups || []).forEach((g, ei) => {
    const n = normalizeEntityGroup(g);
    if (!n.members.length) {
      out.push({
        scope: "entityGroup", ei,
        text: `實體群組「${n.name || n.id || `#${ei + 1}`}」是空群組——執行時記 no-members、不驅動任何 entity（警告，不阻擋儲存）`,
      });
    }
  });
  return out;
}

/** Which rule actions drive which entity group → {gid: [{groupName, ruleName}]}
 *  (delete-guard UI + the 實體群組 tab's reference column). */
export function entityGroupUsage(entityGroups, groups) {
  const usage = {};
  for (const eg of entityGroups || []) {
    const n = normalizeEntityGroup(eg);
    if (n.id) usage[n.id] = [];
  }
  for (const g of groups || []) {
    for (const r of g.rules || []) {
      for (const a of r.actions || []) {
        const gid = String(a.group || "");
        if (gid && usage[gid]) {
          usage[gid].push({ groupName: g.name || g.id || "", ruleName: r.name || r.id || "" });
        }
      }
    }
  }
  return usage;
}

/** v0.18.1: condition-tree walker — collects every threshold reference in a
 *  rule's conditions (compare target, band low/high; nested groups recurse). */
function forEachCondThresholdRef(node, fn) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node.children)) {
    for (const ch of node.children) forEachCondThresholdRef(ch, fn);
    return;
  }
  const t = node.target;
  if (t && t.source === "threshold" && String(t.threshold_id || "").trim()) {
    fn(String(t.threshold_id).trim(), "條件");
  }
  for (const [key, label] of [["low", "低界"], ["high", "高界"]]) {
    const x = node[key];
    if (x && x.source === "threshold" && String(x.threshold_id || "").trim()) {
      fn(String(x.threshold_id).trim(), label);
    }
  }
}

/** v0.18.1: threshold_id → [{groupName, ruleName, field}] — mirror of
 *  entityGroupUsage; the 門檻值 tab uses it to refuse deleting a threshold
 *  that rules still reference (user request: referenced = not deletable). */
export function thresholdUsage(thresholds, groups) {
  const usage = {};
  for (const t of thresholds || []) {
    const id = String((t && t.id) || "").trim();
    if (id) usage[id] = [];
  }
  for (const g of groups || []) {
    for (const r of g.rules || []) {
      forEachCondThresholdRef(r.conditions, (tid, field) => {
        if (usage[tid]) {
          usage[tid].push({ groupName: g.name || g.id || "", ruleName: r.name || r.id || "", field });
        }
      });
    }
  }
  return usage;
}

/** Overview query extension: sensor ∈ some group's members AND a rule action
 *  drives that group → "經群組" references (the ★1 naming in the UI). */
export function sensorViaGroupRefs(entityGroups, groups, sensorId) {
  const want = String(sensorId || "").trim();
  if (!want) return [];
  const out = [];
  for (const eg of entityGroups || []) {
    const n = normalizeEntityGroup(eg);
    if (!n.members.includes(want)) continue;
    for (const g of groups || []) {
      for (const r of g.rules || []) {
        for (const a of r.actions || []) {
          if (String(a.group || "") === n.id) {
            out.push({
              gid: n.id, gname: n.name,
              ruleName: r.name || r.id || "", rgroupName: g.name || g.id || "",
            });
          }
        }
      }
    }
  }
  return out;
}

/** Parse the backend's group_in_use message → {groupId, refs, raw}.
 *  Shape: "entity group <id> is still referenced by: <group> / <rule>; …
 *  — remove those references first". */
export function parseGroupInUseConflict(message) {
  const text = String(message || "");
  const m = text.match(/entity group (\S+) is still referenced by: (.+?) — remove/);
  if (!m) return { groupId: "", refs: [], raw: text };
  const refs = m[2].split(";").map((x) => x.trim()).filter(Boolean).map((pair) => {
    const idx = pair.indexOf("/");
    return idx < 0
      ? { group: pair, rule: "" }
      : { group: pair.slice(0, idx).trim(), rule: pair.slice(idx + 1).trim() };
  });
  return { groupId: m[1], refs, raw: text };
}

// v0.16.1: effective auto-save delay (pure, for tests + the card). While the
// rule editor is open, staged edits get a grace period (at least editMs —
// 30 s by convention) and every edit re-arms the timer, so a mid-edit
// validation hold can't interrupt typing; closing the editor restores the
// base delay.
export function effectiveAutoSaveDelay(editorOpen, baseMs, editMs) {
  const b = Number(baseMs) || 0;
  const e = Number(editMs) || 0;
  return editorOpen ? Math.max(b, e) : b;
}
