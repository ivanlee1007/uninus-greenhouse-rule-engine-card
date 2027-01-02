// Rule-engine card model tests — payload mapping, validation, formatting,
// templates. Run with `npm test` (node --test). No DOM, no hass.
import test from "node:test";
import assert from "node:assert/strict";

import {
  CARD_TYPE, WS_PREFIX, TEMPLATES,
  normalizeCardConfig, getStubCardConfig,
  emptyGroup, emptyRule, emptyCondition, emptyBandCondition,
  emptyStateCondition, emptyAttributeCondition, emptyAction, emptyThreshold, emptyTarget, moveItem, moveRuleAcrossGroups,
  groupToSave, ruleToSave, actionToSave, thresholdToSave, condToSave, condFromWs,
  groupFromWs, ruleFromWs, thresholdCurrentValue, thresholdFromWs, thresholdSelectOptions, validateStaged,
  validateStagedDetailed, summarizeValidation, actionTargetMismatch,
  conditionDomainMismatch, smartDefaultCondition, CONDITION_PICKER_DOMAINS, entityCandidates,
  entDetailParts, entStateTone,
  epDomainLabel, epDomainIcon, epStateChip, epPushRecent, epSectionize,
  fmtHit, fmtActionStatus, isCutoffRecord, fmtCutoff, fmtDate, fmtClock, fmtSnapshot,
  recordHaystack, recordMatchesQuery, recordKind,
  paginateList, recPageSizeFromSaved, REC_PAGE_SIZES, REC_PAGE_DEFAULT,
  feedbackExpectedState, fireActionWhat, fmtFireStepStatus, fmtFireStepDetail,
  fireElapsedSec, fireDelayRemainSec, ruleBaseline, ruleDirtyJson,
  fmtDemand, demandMemberText,
  templateSkeleton, templateToGroup, groupsReferencingSensor, thresholdUsage,
  parseDataLines, formatDataLines, parseClaimConflict, resetActionDataForKind,
  ruleToJsonText, ruleFromJson, replaceImportGate, REPLACE_CONFIRM_TOKEN,
  opLabel, fmtOpUser, opIsError, fmtOpDetail,
  condAtPath, condParentAt, insertCondAt, removeCondAt, effectiveAutoSaveDelay,
  moveCondAt, canMoveCondTo, condSubtreeGroupRelDepth,
  svcCatalog, svcFlat, svcFind, svcCandidates, svcDomainChips, svcRowSub,
  svcInsertAtCursor, svcInsertKeyAtCursor,
} from "../src/engine-model.js";

test("config: normalize + stub", () => {
  const cfg = normalizeCardConfig({
    type: "custom:x", entry_id: "e1", entry_title: "T", junk: 1,
  });
  assert.equal(cfg.type, "custom:x");
  assert.equal(cfg.entry_id, "e1");
  assert.equal(cfg.entry_title, "T");
  assert.equal("junk" in cfg, false);
  // entity display detail defaults: both off (compact mode)
  assert.equal(cfg.entity_detail_id, false);
  assert.equal(cfg.entity_detail_state, false);
  const cfg2 = normalizeCardConfig({ entity_detail_id: true, entity_detail_state: "yes" });
  assert.equal(cfg2.entity_detail_id, true);
  assert.equal(cfg2.entity_detail_state, false); // only === true counts
  const d = normalizeCardConfig(null);
  assert.equal(d.type, CARD_TYPE);
  assert.equal(d.entry_id, "");
  assert.deepEqual(Object.keys(getStubCardConfig()), []); // stub must not carry a `type` (HA supplies the prefixed one)
  assert.equal(WS_PREFIX, "uninus_greenhouse_rule_engine/");
});

test("entDetailParts: compact default, independent toggles, missing fallback", () => {
  const states = {
    "cover.shang_juan_yang_bei_1": { state: "open", attributes: { friendly_name: "上捲揚(北1)" } },
    "sensor.rain_state": { state: "沒下雨", attributes: {} },
    "sensor.wind_speed": { state: "3.2", attributes: { friendly_name: "風速", unit_of_measurement: "m/s" } },
  };
  // compact: name primary, no id/state parts, id available for tooltip
  const compact = entDetailParts(states, "cover.shang_juan_yang_bei_1", {});
  assert.equal(compact.name, "上捲揚(北1)");
  assert.equal(compact.id, "cover.shang_juan_yang_bei_1");
  assert.equal(compact.missing, false);
  assert.equal(compact.showId, false);
  assert.equal(compact.showState, false);
  // independent toggles: id only
  const idOnly = entDetailParts(states, "sensor.rain_state", { id: true });
  assert.equal(idOnly.showId, true);
  assert.equal(idOnly.showState, false);
  // state only: unit rides along
  const stOnly = entDetailParts(states, "sensor.wind_speed", { state: true });
  assert.equal(stOnly.showId, false);
  assert.equal(stOnly.showState, true);
  assert.equal(stOnly.state, "3.2");
  assert.equal(stOnly.unit, "m/s");
  // both
  const both = entDetailParts(states, "sensor.wind_speed", { id: true, state: true });
  assert.equal(both.showId && both.showState, true);
  // no friendly_name → id is the name (never blank)
  const noName = entDetailParts(states, "sensor.unknown_thing", { id: true, state: true });
  assert.equal(noName.missing, true);
  assert.equal(noName.name, "sensor.unknown_thing");
  assert.equal(noName.showState, false); // missing never shows a state badge
  // missing entity in compact mode still carries the id for the ⚠ render
  const missCompact = entDetailParts(states, "cover.gone", {});
  assert.equal(missCompact.missing, true);
  assert.equal(missCompact.id, "cover.gone");
  // empty id
  assert.equal(entDetailParts(states, "", {}).id, "");
  assert.equal(entDetailParts(null, "sensor.x", {}).missing, true);
});

test("entStateTone: open-family on, closed-family off, else neutral", () => {
  assert.equal(entStateTone("open"), "on");
  assert.equal(entStateTone("on"), "on");
  assert.equal(entStateTone("closed"), "off");
  assert.equal(entStateTone("off"), "off");
  assert.equal(entStateTone("unavailable"), "");
  assert.equal(entStateTone("沒下雨"), "");
  assert.equal(entStateTone(""), "");
});

test("factories: defaults + unique seq", () => {
  const r1 = emptyRule();
  const r2 = emptyRule();
  assert.notEqual(r1._seq, r2._seq);
  assert.equal(r1.trigger, "level");
  assert.equal(r1.cooldown, 180);
  assert.equal(r1.max_runtime_seconds, null);
  assert.equal(r1.source_loss, "hold");
  assert.equal(r1.conditions.logic, "all");
  assert.equal(r1.conditions.children.length, 1);
  assert.equal(r1.conditions.children[0].kind, "compare");
  assert.equal(emptyGroup().auto_master, true);
  assert.equal(emptyAction().kind, "device_turn_on");
  assert.equal(emptyAction().on_failure, "stop");
  const t = emptyThreshold();
  assert.equal(t.exported, false);
  assert.equal(t.entity_id, "");
  assert.equal(t.adopted, false);
  assert.equal(t.min, -1000000);
  assert.equal(t.max, 1000000);
  const st = emptyStateCondition();
  assert.equal(st.op, "eq");
  assert.equal(st.value, "");
  const band = emptyBandCondition();
  assert.equal(band.zone, "in");
  assert.equal(band.low.source, "threshold");
  assert.equal(emptyTarget().source, "threshold");
});

test("moveItem: semantics + bounds (original untouched)", () => {
  const list = ["a", "b", "c", "d"];
  assert.deepEqual(moveItem(list, 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(list, ["a", "b", "c", "d"]);
  assert.deepEqual(moveItem(list, 1, 1), list);
  assert.deepEqual(moveItem(list, 9, 0), list);
  assert.deepEqual(moveItem(list, 0, -1), list);
});

test("moveRuleAcrossGroups: reparents verbatim, clamps, guards no-ops", () => {
  const mk = () => [
    {id: "g1", name: "A", rules: [{id: "r1"}, {id: "r2"}, {id: "r3"}]},
    {id: "g2", name: "B", rules: [{id: "r4"}]},
  ];
  const groups = mk();
  const out = moveRuleAcrossGroups(groups, 0, 1, 1, 0);
  assert.ok(out);
  assert.equal(out[0].rules.map((r) => r.id).join(), "r1,r3");
  assert.equal(out[1].rules.map((r) => r.id).join(), "r2,r4");
  assert.equal(out[1].rules[0], groups[0].rules[1]); // verbatim object move
  // append: toIndex clamped to target length
  const app = moveRuleAcrossGroups(groups, 1, 0, 0, 99);
  assert.equal(app[0].rules.length, 4);
  assert.equal(app[0].rules[3].id, "r4");
  // no-ops / invalid
  assert.equal(moveRuleAcrossGroups(groups, 0, 0, 0, 0), null); // same group
  assert.equal(moveRuleAcrossGroups(groups, 0, 9, 1, 0), null); // source out of range
  assert.equal(moveRuleAcrossGroups(groups, 0, 0, 7, 0), null); // missing target
  // originals untouched (pure)
  assert.equal(groups[0].rules.length, 3);
  assert.equal(groups[1].rules.length, 1);
  assert.equal(groups[0].rules[1].id, "r2");
});

test("condToSave: three target sources", () => {
  const base = {kind: "compare", sensor: "sensor.x", op: "gt"};
  assert.deepEqual(
    condToSave({...base, target: {source: "threshold", threshold_id: "t1", entity: "", value: ""}}),
    {kind: "compare", sensor: "sensor.x", op: "gt", target: {threshold_id: "t1"}});
  assert.deepEqual(
    condToSave({...base, target: {source: "entity", threshold_id: "", entity: "sensor.y", value: ""}}),
    {kind: "compare", sensor: "sensor.x", op: "gt", target: {entity: "sensor.y"}});
  assert.deepEqual(
    condToSave({...base, target: {source: "literal", threshold_id: "", entity: "", value: "25"}}),
    {kind: "compare", sensor: "sensor.x", op: "gt", target: {value: 25}});
  // text literal stays a string
  assert.deepEqual(
    condToSave({...base, target: {source: "literal", threshold_id: "", entity: "", value: "on"}}),
    {kind: "compare", sensor: "sensor.x", op: "gt", target: {value: "on"}});
});

test("condToSave: band + state", () => {
  const band = condToSave({
    kind: "band", sensor: "s", zone: "below",
    low: {source: "literal", value: "10"},
    high: {source: "literal", value: 20},
  });
  assert.equal(band.kind, "band");
  assert.equal(band.zone, "below");
  assert.deepEqual(band.low, {value: 10});
  assert.deepEqual(band.high, {value: 20});
  const st = condToSave({kind: "state", sensor: "s", op: "eq", value: "on"});
  assert.deepEqual(st, {kind: "state", sensor: "s", op: "eq", value: "on"});
  // invalid state op falls back to eq; numeric-looking state value stays a string
  const st2 = condToSave({kind: "state", sensor: "s", op: "gt", value: 5});
  assert.equal(st2.op, "eq");
  assert.equal(st2.value, "5");
});

test("ruleToSave: edge/duration/max_runtime gating + id omission", () => {
  const edge = ruleToSave({
    ...emptyRule(), name: "E", trigger: "edge", edge_direction: "falling",
  });
  assert.equal(edge.trigger, "edge");
  assert.equal(edge.edge_direction, "falling");
  const level = ruleToSave({
    ...emptyRule(), name: "L", trigger: "level", edge_direction: "rising",
  });
  assert.equal(level.edge_direction, ""); // level rules clear the direction
  const noMr = ruleToSave({...emptyRule(), name: "N"});
  assert.equal("max_runtime_seconds" in noMr, false);
  const withMr = ruleToSave({...emptyRule(), name: "M", max_runtime_seconds: 120});
  assert.equal(withMr.max_runtime_seconds, 120);
  const zeroMr = ruleToSave({...emptyRule(), name: "Z", max_runtime_seconds: 0});
  assert.equal("max_runtime_seconds" in zeroMr, false);
  assert.equal("id" in ruleToSave(emptyRule()), false);
  assert.equal(ruleToSave({...emptyRule(), id: "r9"}).id, "r9");
});

test("actionToSave: per-kind payloads", () => {
  assert.deepEqual(
    actionToSave({...emptyAction(), kind: "device_turn_on", target: "switch.a"}),
    {kind: "device_turn_on", target: "switch.a"});
  assert.deepEqual(
    actionToSave({...emptyAction(), kind: "cover_set_position", target: "cover.a", data: {position: 42}}),
    {kind: "cover_set_position", target: "cover.a", data: {position: 42}});
  assert.deepEqual(
    actionToSave({...emptyAction(), kind: "service_call", service: "notify.persistent", data: {message: "hi", empty: ""}}),
    {kind: "service_call", service: "notify.persistent", data: {message: "hi"}});
  assert.deepEqual(
    actionToSave({...emptyAction(), kind: "fire_event", event_type: "e1", data: {v: 1}, delay_after: 2.5, on_failure: "continue"}),
    {kind: "fire_event", event_type: "e1", data: {v: 1}, delay_after: 2.5, on_failure: "continue"});
  // non-actuation kinds carry no target key at all
  assert.equal("target" in actionToSave({...emptyAction(), kind: "fire_event", event_type: "x"}), false);
});

test("thresholdToSave never sends entity_id; flags round-trip", () => {
  const saved = thresholdToSave({
    ...emptyThreshold(), id: "t1", name: "N", value: 5,
    exported: true, entity_id: "number.x",
  });
  assert.equal("entity_id" in saved, false);
  assert.equal(saved.exported, true);
  const back = thresholdFromWs({...saved, adopted: false, engine_owned: true});
  assert.equal(back.exported, true);
  assert.equal(back.engine_owned, true);
  assert.equal(back.entity_id, "");
  const adopted = thresholdFromWs({
    id: "a", name: "A", value: 1, min: 0, max: 9, step: 1,
    exported: true, entity_id: "number.a", adopted: true, engine_owned: false,
  });
  assert.equal(adopted.adopted, true);
  assert.equal(adopted.entity_id, "number.a");
});

test("group round-trip: ws → row → ws preserves semantics", () => {
  const wsGroup = {
    id: "g1", name: "群組", enabled: true, auto_master: false,
    rules: [{
      id: "r1", name: "規則", enabled: false, trigger: "edge",
      edge_direction: "rising", duration_seconds: 0, cooldown: 30,
      max_runtime_seconds: 90, source_loss: "alarm",
      conditions: {
        logic: "any",
        children: [
          {kind: "compare", sensor: "sensor.t", op: "lt", target: {threshold_id: "th1"}},
          {kind: "state", sensor: "sensor.s", op: "ne", value: "off"},
        ],
      },
      actions: [
        {kind: "device_turn_on", target: "switch.a", service: "", event_type: "", data: {}, delay_after: 1.5, on_failure: "continue"},
        {kind: "fire_event", target: "", service: "", event_type: "e", data: {m: "{value}"}, delay_after: 0, on_failure: "stop"},
      ],
    }],
    runtime: {r1: {fired_count: 3}},
    matched: {r1: true},
  };
  const row = groupFromWs(wsGroup);
  assert.equal(row.auto_master, false);
  assert.equal(row.rules[0].source_loss, "alarm");
  assert.equal(row.rules[0].max_runtime_seconds, 90);
  assert.equal(row.rules[0].conditions.logic, "any");
  assert.equal(row.rules[0].conditions.children[0].target.source, "threshold");
  assert.equal(row.rules[0].conditions.children[1].value, "off");
  assert.equal(row.runtime.r1.fired_count, 3);
  assert.equal(row.matched.r1, true);
  const saved = groupToSave(row);
  assert.equal(saved.id, "g1");
  assert.equal(saved.auto_master, false);
  const r = saved.rules[0];
  assert.equal(r.enabled, false);
  assert.equal(r.trigger, "edge");
  assert.equal(r.edge_direction, "rising");
  assert.equal(r.cooldown, 30);
  assert.equal(r.max_runtime_seconds, 90);
  assert.equal(r.source_loss, "alarm");
  assert.deepEqual(r.conditions, wsGroup.rules[0].conditions);
  assert.deepEqual(r.actions[0], {
    kind: "device_turn_on", target: "switch.a", delay_after: 1.5, on_failure: "continue",
  });
  assert.deepEqual(r.actions[1], {
    kind: "fire_event", event_type: "e", data: {m: "{value}"},
  });
});

test("group lock (v0.18.0): defaults off, round-trips through save/ws shapes", () => {
  assert.equal(emptyGroup().locked, false);
  const plain = groupFromWs({id: "g9", name: "N", rules: []});
  assert.equal(plain.locked, false);
  assert.equal(groupToSave(plain).locked, false);
  const locked = groupFromWs({id: "g9", name: "N", locked: true, rules: []});
  assert.equal(locked.locked, true);
  const saved = groupToSave(locked);
  assert.equal(saved.locked, true);
  const again = groupFromWs(saved);
  assert.equal(again.locked, true);
});

test("fmtDate (v0.18.2): compact + full forms, empty → dash", () => {
  const d = new Date(2026, 11, 24, 13, 45, 30); // local-time construction: TZ-independent
  const ts = d.getTime() / 1000;
  assert.equal(fmtDate(ts), "12-24");
  assert.equal(fmtDate(ts, true), "2026-12-24 星期四");
  assert.equal(fmtDate(0), "—");
  assert.equal(fmtDate(null), "—");
});

test("thresholdUsage (v0.18.1): nested/band references, unreferenced = empty", () => {
  const ths = [{id: "t1", name: "A"}, {id: "t2", name: "B"}, {id: "t3", name: "C"}];
  const groups = [{id: "g1", name: "群一", rules: [
    {id: "r1", name: "規則一", conditions: {logic: "all", children: [
      {kind: "compare", sensor: "s", op: "gt", target: {source: "threshold", threshold_id: "t1"}},
      {kind: "band", sensor: "s", zone: "in",
       low: {source: "threshold", threshold_id: "t2"},
       high: {source: "threshold", threshold_id: "t2"}},
      {logic: "any", children: [{kind: "compare", sensor: "s", op: "lt", target: {source: "threshold", threshold_id: "t1"}}]},
    ]}},
    {id: "r2", name: "規則二", conditions: {logic: "all", children: [{kind: "state", sensor: "s", op: "eq", value: "x"}]}},
  ]}];
  const usage = thresholdUsage(ths, groups);
  assert.equal(usage.t1.length, 2);
  assert.equal(usage.t2.length, 2);
  assert.deepEqual(usage.t3, []);
  assert.equal(usage.t1[0].groupName, "群一");
  assert.equal(usage.t2[1].field, "高界");
});

test("validateStaged: clean staged → no errors", () => {
  const g = emptyGroup();
  g.name = "G";
  g.rules = [{
    ...emptyRule(), name: "R",
    conditions: {
      logic: "all",
      children: [{kind: "compare", sensor: "s", op: "gt", target: {source: "literal", value: "5"}}],
    },
    actions: [{...emptyAction(), kind: "device_turn_on", target: "switch.a"}],
  }];
  assert.deepEqual(validateStaged({groups: [g], thresholds: []}), []);
});

test("validateStaged: threshold errors", () => {
  const errors = validateStaged({
    thresholds: [{name: "", value: "x", min: 10, max: 1, step: 0}],
  });
  assert.ok(errors.some((e) => e.includes("名稱必填")));
  assert.ok(errors.some((e) => e.includes("值必須是數字")));
  assert.ok(errors.some((e) => e.includes("最小值不得大於最大值")));
  assert.ok(errors.some((e) => e.includes("step")));
});

test("validateStaged: rule + condition + action invariant errors", () => {
  const mkRule = (over) => ({...emptyRule(), name: "R", ...over});
  const cases = [
    [mkRule({trigger: "edge"}), "邊緣觸發需要方向"],
    [mkRule({trigger: "edge", edge_direction: "rising", duration_seconds: 5}), "邊緣觸發不能同時有持續時間"],
    [mkRule({max_runtime_seconds: -3}), "最大運轉須為正數或留空"],
    [mkRule({cooldown: -1}), "cooldown 不得為負"],
    [mkRule({conditions: {logic: "all", children: []}}), "至少需要一個條件"],
    [mkRule({conditions: {logic: "all", children: [{kind: "compare", sensor: "", op: "gt", target: emptyTarget()}]}}), "感測器必填"],
    [mkRule({conditions: {logic: "all", children: [{kind: "compare", sensor: "s", op: "gt", target: {source: "entity", threshold_id: "", entity: "", value: ""}}]}}), "請填 entity id"],
    [mkRule({conditions: {logic: "all", children: [{kind: "compare", sensor: "s", op: "gt", target: {source: "literal", threshold_id: "", entity: "", value: ""}}]}}), "請填值或改選"],
    [mkRule({conditions: {logic: "all", children: [{kind: "band", sensor: "s", zone: "in", low: {source: "threshold", threshold_id: "", entity: "", value: ""}, high: {source: "threshold", threshold_id: "", entity: "", value: ""}}]}}), "請選擇門檻值"],
    [mkRule({conditions: {logic: "all", children: [{kind: "state", sensor: "s", op: "eq", value: ""}]}}), "請填狀態值"],
    [mkRule({actions: [{...emptyAction(), kind: "device_turn_on", target: ""}]}) , "請填目標 entity"],
    [mkRule({actions: [{...emptyAction(), kind: "service_call", service: "bad"}]}) , "domain.name"],
    [mkRule({actions: [{...emptyAction(), kind: "fire_event", event_type: "Bad Event"}]}) , "小寫英數字"],
    [mkRule({actions: [{...emptyAction(), kind: "cover_set_position", target: "cover.a", data: {position: 150}}]}) , "0–100"],
    [mkRule({actions: [{...emptyAction(), kind: "device_toggle", target: "switch.a", delay_after: -2}]}) , "delay_after"],
  ];
  for (const [rule, needle] of cases) {
    const errors = validateStaged({groups: [{name: "G", rules: [rule]}]});
    assert.ok(errors.some((e) => e.includes(needle)), `missing ${needle}: ${errors}`);
  }
});

test("validateStagedDetailed: carries staged location + reason", () => {
  const detailed = validateStagedDetailed({
    thresholds: [{name: "", value: 1, min: 0, max: 10, step: 1}],
    groups: [{name: "G", rules: [{...emptyRule(), name: "R",
      conditions: {logic: "all", children: [{kind: "compare", sensor: "", op: "gt", target: emptyTarget()}]}}]}],
  });
  const th = detailed.find((e) => e.scope === "threshold");
  assert.equal(th.ti, 0);
  assert.equal(th.field, "name");
  assert.equal(th.reason, "名稱必填");
  const cond = detailed.find((e) => e.scope === "condition");
  assert.equal(cond.gi, 0);
  assert.equal(cond.ri, 0);
  assert.equal(cond.ci, 0);
  assert.equal(cond.field, "sensor");
  assert.equal(cond.reason, "感測器必填");
  // string view stays identical
  assert.deepEqual(validateStaged({
    thresholds: [{name: "", value: 1, min: 0, max: 10, step: 1}],
  }), detailed.filter((e) => e.scope === "threshold").map((e) => e.text));
});

test("summarizeValidation: identical errors collapse by field+reason, count desc", () => {
  const mk = (gi, ri) => ({scope: "condition", gi, ri, ci: 1, field: "sensor",
    text: `群組 #${gi + 1} 規則 #${ri + 1} 條件 #2：感測器必填`, reason: "感測器必填"});
  const groups = summarizeValidation([mk(0, 0), mk(0, 1), mk(0, 2), {scope: "rule", gi: 0, ri: 0, field: "name", text: "群組 #1 規則 #1：名稱必填", reason: "名稱必填"}]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].field, "sensor");
  assert.equal(groups[0].count, 3);
  assert.equal(groups[0].examples.length, 2);
  assert.equal(groups[1].count, 1);
});

test("entityCandidates: match by friendly name and id, domain filter, name sort", () => {
  const states = {
    "sensor.temp_a": {state: "25", attributes: {friendly_name: "東站溫度", unit_of_measurement: "°C"}},
    "sensor.temp_b": {state: "26", attributes: {friendly_name: "北站溫度", unit_of_measurement: "°C"}},
    "cover.shang_juan_yang_bei_1": {state: "open", attributes: {friendly_name: "北上捲簾 1"}},
    "cover.shang_juan_yang_bei_2": {state: "closed", attributes: {friendly_name: "北上捲簾 2"}},
    "switch.relay": {state: "on", attributes: {friendly_name: "繼電器"}},
    "person.me": {state: "home", attributes: {friendly_name: "我"}},
  };
  // friendly-name search finds covers even though the id does not contain it
  assert.deepEqual(entityCandidates(states, ["cover"], "北上捲簾 2").map((c) => c.id),
    ["cover.shang_juan_yang_bei_2"]);
  // id substring search
  assert.equal(entityCandidates(states, ["cover"], "bei_1").length, 1);
  // domain filter excludes person
  assert.ok(!entityCandidates(states, ["sensor", "cover", "switch"], "").some((c) => c.domain === "person"));
  // sorted by friendly name: 北站溫度 < 北上捲簾 1 (站 U+7AD9 < 上 U+4E0A? localeCompare zh decides) — assert both present and ids unique
  const all = entityCandidates(states, ["sensor", "cover"], "");
  assert.equal(all.length, 4);
  assert.equal(all[0].name, "北上捲簾 1");
  // empty query returns state + unit
  assert.equal(entityCandidates(states, ["sensor"], "temp_a")[0].unit, "°C");
});

test("fmtHit: lane + marks + would_execute wording", () => {
  const hit = {
    rule_id: "r1", rule: "規則A", lane: "control",
    would_execute: true, actionable: true, shadowed: false,
    conditions: [
      {kind: "compare", sensor: "sensor.t", op: "gt", target: {threshold_id: "th1"}, current: 25.5, matched: true},
      {kind: "compare", sensor: "sensor.h", op: "lt", target: {value: 50}, current: null, matched: false},
    ],
  };
  const line = fmtHit(hit);
  assert.ok(line.includes("規則A［控制］"));
  assert.ok(line.includes("門檻值 th1"));
  assert.ok(line.includes("（現值 25.5）✓"));
  assert.ok(line.includes("（現值 unknown）✗"));
  assert.ok(line.includes("會執行"));
  const blocked = fmtHit({...hit, would_execute: false, actionable: true});
  assert.ok(blocked.includes("符合但未執行"));
  const shadowed = fmtHit({...hit, shadowed: true, would_execute: false, actionable: false});
  assert.ok(shadowed.includes("已被先手規則遮蔽"));
  const cooldown = fmtHit({...hit, would_execute: false, actionable: false, cooldown_ok: false});
  assert.ok(cooldown.includes("cooldown 抑制中"));
});
test("fmtHit: optional entity labeler replaces raw ids, default stays exact", () => {
  const hit = {
    rule_id: "r1", rule: "規則A", lane: "control",
    would_execute: true, actionable: true, shadowed: false,
    conditions: [
      {kind: "compare", sensor: "sensor.t", op: "gt", target: {threshold_id: "th1"}, current: 25.5, matched: true},
    ],
  };
  // default: raw entity_id (diagnostics stay exact)
  assert.ok(fmtHit(hit).includes("sensor.t"));
  // labeler: friendly name shows instead
  assert.ok(fmtHit(hit, (id) => (id === "sensor.t" ? "東區溫度" : id)).includes("東區溫度"));
  assert.ok(!fmtHit(hit, (id) => (id === "sensor.t" ? "東區溫度" : id)).includes("sensor.t"));
});

test("fmtHit/fmtSnapshot: threshold refs show NAME via lookup, id fallback", () => {
  // v0.14.2: thresholds have names — condition surfaces show them; the raw
  // id stays as fallback (dangling/unknown refs) and in the card tooltip.
  const thHit = {
    rule_id: "r1", rule: "規則A", lane: "control",
    would_execute: true, actionable: true,
    conditions: [{kind: "compare", sensor: "sensor.t", op: "lt", target: {threshold_id: "th1"}, current: 25.5, matched: true}],
  };
  assert.ok(fmtHit(thHit, null, {th1: "低溫門檻"}).includes("門檻值 低溫門檻"));
  assert.ok(fmtHit(thHit).includes("門檻值 th1")); // fallback stays exact
  const snap = {kind: "compare", sensor: "sensor.t", op: "lt", target: {threshold_id: "th1"}, current: 25.5, matched: true};
  assert.ok(fmtSnapshot(snap, {th1: "低溫門檻"}).includes("門檻值 低溫門檻"));
  assert.ok(fmtSnapshot(snap).includes("門檻值 th1"));
});

test("thresholdCurrentValue: internal stored value vs adopted entity read-through", () => {
  const states = {
    "sensor.ext_temp": {state: "19.5", attributes: {unit_of_measurement: "°C"}},
    "sensor.dead": {state: "", attributes: {}},
  };
  assert.deepEqual(
    thresholdCurrentValue({id: "t1", value: 30, unit: "°C", adopted: false}, states),
    {value: "30", unit: "°C"});
  assert.deepEqual(
    thresholdCurrentValue({id: "t2", adopted: true, entity_id: "sensor.ext_temp", unit: ""}, states),
    {value: "19.5", unit: "°C"});
  // adopted with a dead/missing entity → nothing to show
  assert.equal(thresholdCurrentValue({id: "t3", adopted: true, entity_id: "sensor.dead"}, states), null);
  assert.equal(thresholdCurrentValue({id: "t4", adopted: true, entity_id: "sensor.nope"}, states), null);
  // internal empty value → nothing to show
  assert.equal(thresholdCurrentValue({id: "t5", value: ""}, states), null);
  assert.equal(thresholdCurrentValue(null, states), null);
});

test("record formatting: action status + cutoff + snapshot", () => {
  assert.equal(
    fmtActionStatus({kind: "device_turn_on", target: "switch.a", status: "executed", feedback: "confirmed"}),
    "開啟設備 switch.a 已執行・回授確認");
  assert.equal(
    fmtActionStatus({kind: "fire_event", status: "failed", detail: "boom"}),
    "觸發事件 失敗（boom）");
  assert.equal(isCutoffRecord({cutoff: {elapsed: 23.9, limit: 20, exceeded_by: 3.9}}), true);
  assert.equal(isCutoffRecord({}), false);
  assert.equal(
    fmtCutoff({elapsed: 23.9, limit: 20, exceeded_by: 3.9}),
    "超時截止：運轉 24s（上限 20s，超過 4s）");
  assert.ok(fmtSnapshot({kind: "compare", sensor: "s", op: "gt", target: {value: 5}, current: 6, matched: true}).endsWith("✓"));
  assert.ok(fmtSnapshot({kind: "state", sensor: "s", op: "ne", value: "off", current: "on", matched: false}).includes("≠ off"));
  assert.ok(fmtSnapshot({kind: "band", sensor: "s", zone: "below", current: 3, matched: true}).includes("區間 below"));
});

test("templates: four keys + skeletons + unknown key", () => {
  assert.deepEqual(TEMPLATES.map((t) => t.key),
    ["hysteresis", "duration", "edge-alert", "shared-demand"]);
  const h = templateSkeleton("hysteresis");
  assert.equal(h.rules.length, 2);
  assert.equal(h.rules[0].conditions.children[0].kind, "band");
  assert.equal(h.rules[0].conditions.children[0].zone, "below");
  assert.equal(h.rules[0].actions[0].kind, "device_turn_on");
  assert.equal(h.rules[1].actions[0].kind, "device_turn_off");
  const d = templateSkeleton("duration");
  assert.equal(d.rules[0].duration_seconds, 60);
  const e = templateSkeleton("edge-alert");
  assert.equal(e.rules[0].trigger, "edge");
  assert.equal(e.rules[0].edge_direction, "rising");
  assert.equal(e.rules[1].edge_direction, "falling");
  assert.equal(e.rules[0].actions[0].kind, "fire_event");
  const s = templateSkeleton("shared-demand");
  assert.equal(s.rules[0].actions[0].kind, "shared_demand_on");
  assert.equal(s.rules[1].actions[0].kind, "shared_demand_off");
  assert.equal(templateSkeleton("nope"), null);
  // skeletons are structurally valid — only fill-in errors (sensor/target) remain
  for (const t of TEMPLATES) {
    const sk = t.build();
    const errors = validateStaged({
      groups: [{name: sk.name, rules: sk.rules.map((r) => ({...emptyRule(), ...r}))}],
    });
    assert.ok(
      errors.every((er) =>
        er.includes("感測器必填") || er.includes("請選擇門檻值") || er.includes("請填")),
      `template ${t.key} unexpected errors: ${errors}`);
  }
});

test("thresholdSelectOptions: labels + adopted flag", () => {
  const opts = thresholdSelectOptions([
    {id: "t1", name: "低溫", unit: "°C", adopted: false},
    {id: "t2", name: "風速", unit: "", adopted: true},
  ]);
  assert.deepEqual(opts, [
    {value: "t1", label: "低溫（°C）", adopted: false},
    {value: "t2", label: "風速", adopted: true},
  ]);
  assert.deepEqual(thresholdSelectOptions(null), []);
});

test("templateToGroup: full editor rows + fill-in-only errors", () => {
  const g = templateToGroup("hysteresis");
  assert.equal(g.name, "遲滯帶控制");
  assert.equal(g.id, "");
  assert.equal(g.rules.length, 2);
  assert.ok(g.rules.every((r) => r._seq > 0));
  assert.ok(g.rules.every((r) => r._open === true));
  assert.ok(
    g.rules.every((r) => r.conditions.children.every((c) => c._seq > 0)));
  assert.equal(g.rules[0].conditions.children[0].kind, "band");
  assert.equal(g.rules[0].conditions.children[0].low.source, "threshold");
  assert.ok(g.rules.every((r) => r.actions.every((a) => a._seq > 0)));
  assert.equal(templateToGroup("nope"), null);
  const errors = validateStaged({groups: [g]});
  assert.ok(
    errors.every((er) =>
      er.includes("感測器必填") || er.includes("請選擇門檻值") || er.includes("請填")),
    `unexpected errors: ${errors}`);
});

test("groupsReferencingSensor: condition sensors + entity targets", () => {
  const mkGroup = (id, rules) => ({id, name: id, rules});
  const g1 = mkGroup("g1", [{
    id: "r1",
    conditions: {logic: "all", children: [
      {kind: "compare", sensor: "sensor.a", op: "gt",
       target: {source: "threshold", threshold_id: "t1", entity: "", value: ""}},
    ]},
    actions: [],
  }]);
  const g2 = mkGroup("g2", [{
    id: "r2",
    conditions: {logic: "all", children: [
      {kind: "compare", sensor: "sensor.b", op: "gt",
       target: {source: "entity", threshold_id: "", entity: "sensor.a", value: ""}},
    ]},
    actions: [],
  }]);
  const g3 = mkGroup("g3", [{
    id: "r3",
    conditions: {logic: "all", children: [
      {kind: "band", sensor: "sensor.c", zone: "in",
       low: {source: "literal", threshold_id: "", entity: "", value: "1"},
       high: {source: "entity", threshold_id: "", entity: "sensor.a", value: ""}},
    ]},
    actions: [],
  }]);
  const ids = (gs) => gs.map((g) => g.id);
  assert.deepEqual(ids(groupsReferencingSensor([g1, g2, g3], "sensor.a")),
    ["g1", "g2", "g3"]);
  assert.deepEqual(ids(groupsReferencingSensor([g1, g2, g3], "sensor.c")), ["g3"]);
  assert.deepEqual(groupsReferencingSensor([g1], ""), []);
  assert.deepEqual(groupsReferencingSensor(null, "x"), []);
});

test("parseDataLines / formatDataLines round-trip", () => {
  const obj = parseDataLines(
    "message={sensor} is {value}{unit}\nlevel=5\n# comment\nflag=true\nbad line\n");
  assert.deepEqual(obj, {
    message: "{sensor} is {value}{unit}", level: 5, flag: true,
  });
  assert.equal(
    formatDataLines(obj),
    "message={sensor} is {value}{unit}\nlevel=5\nflag=true");
  assert.deepEqual(parseDataLines(""), {});
  assert.deepEqual(parseDataLines(null), {});
  assert.deepEqual(parseDataLines("k={threshold}°C"), {k: "{threshold}°C"});
});

test("parseClaimConflict: entity + named groups", () => {
  const parsed = parseClaimConflict(
    "drive target conflict — one target belongs to one group: input_boolean.test_toggle（M2D點火群組 / 其他群組）");
  assert.equal(parsed.entity, "input_boolean.test_toggle");
  assert.deepEqual(parsed.groups, ["M2D點火群組", "其他群組"]);
  const none = parseClaimConflict("something else");
  assert.equal(none.entity, "");
  assert.deepEqual(none.groups, []);
  assert.equal(none.raw, "something else");
});


test("fmtDemand: aggregate + member chips", () => {
  const s = fmtDemand({
    target: "input_boolean.test_toggle", demand_on: true, armed: true,
    gated: false, suppressed_reported: false,
    members: [{ rule: "tank-a-alarm", matched: true }, { rule: "tank-b-alarm", matched: false }],
  });
  assert.ok(s.includes("input_boolean.test_toggle"));
  assert.ok(s.includes("ON"));
  assert.ok(s.includes("已武裝"));
  assert.ok(s.includes("tank-a-alarm[持守]"));
  assert.ok(s.includes("tank-b-alarm[釋放]"));
});

test("fmtDemand: unarmed + gated + suppressed + empty members", () => {
  const s = fmtDemand({
    target: "switch.pump", demand_on: false, armed: false,
    gated: true, suppressed_reported: true, members: [],
  });
  assert.ok(s.includes("OFF"));
  assert.ok(s.includes("未武裝"));
  assert.ok(s.includes("閘門凍結"));
  assert.ok(s.includes("抑制已回報"));
  assert.ok(s.includes("（無成員）"));
  assert.equal(demandMemberText({ rule_id: "abc", matched: true }), "abc[持守]");
  assert.equal(demandMemberText(null), "?[釋放]");
});

test("epDomainLabel / epDomainIcon: zh-Hant labels, glyph fallback", () => {
  assert.equal(epDomainLabel("cover"), "Cover・捲揚／遮陰");
  assert.equal(epDomainLabel("switch"), "Switch・繼電器／開關");
  assert.equal(epDomainLabel("sensor"), "Sensor・感測器");
  assert.equal(epDomainLabel("unknown_domain"), "unknown_domain");
  assert.equal(epDomainIcon("cover"), "▤");
  assert.equal(epDomainIcon("switch"), "⏻");
  assert.equal(epDomainIcon("sensor"), "◎");
  assert.equal(epDomainIcon("nope"), "·");
});

test("epStateChip: tone classes for open/closed/unavailable families", () => {
  assert.deepEqual(epStateChip("open"), { cls: "on", text: "open" });
  assert.deepEqual(epStateChip("on"), { cls: "on", text: "on" });
  assert.deepEqual(epStateChip("OPEN"), { cls: "on", text: "OPEN" });
  assert.deepEqual(epStateChip("closed"), { cls: "off", text: "closed" });
  assert.deepEqual(epStateChip("off"), { cls: "off", text: "off" });
  assert.deepEqual(epStateChip("unavailable"), { cls: "un", text: "unavailable" });
  assert.deepEqual(epStateChip("unknown"), { cls: "un", text: "unknown" });
  assert.deepEqual(epStateChip("18.6"), { cls: "", text: "18.6" });
  assert.deepEqual(epStateChip(null), { cls: "", text: "" });
  assert.deepEqual(epStateChip(""), { cls: "", text: "" });
});

test("epPushRecent: newest first, deduped, capped", () => {
  assert.deepEqual(epPushRecent(["b", "c"], "a"), ["a", "b", "c"]);
  assert.deepEqual(epPushRecent(["a", "b"], "a"), ["a", "b"]);
  const many = [];
  for (let i = 0; i < 12; i++) many.push(`sensor.s${i}`);
  const out = epPushRecent(many, "sensor.x", 8);
  assert.equal(out.length, 8);
  assert.equal(out[0], "sensor.x");
  assert.ok(!out.includes("sensor.s11"));
});

test("epSectionize: flat when ungrouped; recents + domain groups when grouped", () => {
  const cands = [
    { id: "sensor.a", name: "A", domain: "sensor", state: "1" },
    { id: "cover.b", name: "B", domain: "cover", state: "open" },
    { id: "sensor.c", name: "C", domain: "sensor", state: "2" },
  ];
  const flat = epSectionize(cands, ["sensor.a"], ["sensor"], false);
  assert.equal(flat.length, 1);
  assert.equal(flat[0].header, "");
  assert.equal(flat[0].items.length, 3);
  const grouped = epSectionize(cands, ["cover.b"], ["sensor", "cover"], true);
  assert.equal(grouped[0].header, "最近使用");
  assert.deepEqual(grouped[0].items.map((c) => c.id), ["cover.b"]);
  const headers = grouped.slice(1).map((s) => s.header);
  assert.deepEqual(headers, ["Sensor・感測器（2）", "Cover・捲揚／遮陰（1）"]);
  // recents also remain inside their domain group (mockup fidelity)
  const sensorGroup = grouped[1];
  assert.deepEqual(sensorGroup.items.map((c) => c.id), ["sensor.a", "sensor.c"]);
  const coverGroup = grouped[2];
  assert.deepEqual(coverGroup.items.map((c) => c.id), ["cover.b"]);
  // recents not present in cands are skipped
  const grouped2 = epSectionize(cands, ["sensor.zzz"], ["sensor"], true);
  assert.equal(grouped2[0].header, "Sensor・感測器（2）");
});

// ---------- entity groups（實體群組，v0.5.0） ----------
import {
  GROUP_ID_RE, newEntityGroupId, normalizeEntityGroup, entityGroupToSave,
  sensorViaGroupRefs, entityGroupUsage, groupEmptyWarnings,
  parseGroupInUseConflict, actionFromWs,
} from "../src/engine-model.js";

test("newEntityGroupId: g + 12 hex chars, GROUP_ID_RE-valid, effectively unique", () => {
  for (let i = 0; i < 20; i++) {
    const id = newEntityGroupId();
    assert.ok(GROUP_ID_RE.test(id), id);
    assert.ok(id.startsWith("g"));
    assert.equal(id.length, 13);
  }
  const ids = new Set(Array.from({ length: 60 }, () => newEntityGroupId()));
  assert.ok(ids.size >= 55);
});

test("normalizeEntityGroup: trim + dedupe + drop non-strings/empties", () => {
  const n = normalizeEntityGroup({
    id: " eg1 ", name: " 上捲揚 ",
    members: ["cover.a", "cover.a", " cover.b ", "", null, 42, ["x"]],
  });
  assert.deepEqual(n, { id: "eg1", name: "上捲揚", members: ["cover.a", "cover.b"] });
});

test("entityGroupToSave: group_id only when id present", () => {
  assert.deepEqual(
    entityGroupToSave({ id: "", name: "新群組", members: ["cover.a"] }),
    { name: "新群組", members: ["cover.a"] });
  assert.deepEqual(
    entityGroupToSave({ id: "eg1", name: "舊", members: ["cover.a", "cover.a"] }),
    { group_id: "eg1", name: "舊", members: ["cover.a"] });
});

test("emptyAction carries group; actionToSave writes group only for actuation when set", () => {
  assert.equal(emptyAction().group, "");
  const p1 = actionToSave({ ...emptyAction(), kind: "device_turn_on", target: "", group: "eg1" });
  assert.equal(p1.group, "eg1");
  assert.equal(p1.target, "");
  const p2 = actionToSave({ ...emptyAction(), kind: "device_turn_on", target: "switch.a" });
  assert.equal("group" in p2, false);
  const p3 = actionToSave({ ...emptyAction(), kind: "fire_event", event_type: "x", group: "eg1" });
  assert.equal("group" in p3, false);
});

test("actionFromWs roundtrips group", () => {
  assert.equal(actionFromWs({ kind: "cover_close", group: "eg1" }).group, "eg1");
  assert.equal(actionFromWs({ kind: "cover_close", target: "cover.a" }).group, "");
});

const egBase = { thresholds: [], groups: [] };
const egRule = (actions) => ({
  ...emptyRule(), name: "R",
  conditions: { logic: "all", children: [{ kind: "state", sensor: "sensor.x", op: "eq", value: "v" }] },
  actions,
});
const egValidate = (actions, entityGroups) =>
  validateStaged({ ...egBase, groups: [{ ...emptyGroup(), name: "G", rules: [egRule(actions)] }], entityGroups });

test("validateStaged: actuation target XOR group", () => {
  const act = (over) => ({ ...emptyAction(), kind: "device_turn_on", ...over });
  assert.ok(egValidate([act({ target: "", group: "" })]).some((t) => t.includes("請填目標 entity")));
  const both = egValidate([act({ target: "switch.a", group: "eg1" })],
    [{ id: "eg1", name: "G1", members: ["switch.a"] }]);
  assert.ok(both.some((t) => t.includes("互斥")));
  const okGroup = egValidate([act({ target: "", group: "eg1" })],
    [{ id: "eg1", name: "G1", members: ["switch.a"] }]);
  assert.deepEqual(okGroup, []);
  const missing = egValidate([act({ target: "", group: "ghost" })],
    [{ id: "eg1", name: "G1", members: [] }]);
  assert.ok(missing.some((t) => t.includes("不存在")));
  const badFmt = egValidate([act({ target: "", group: "Bad ID!" })], []);
  assert.ok(badFmt.some((t) => t.includes("群組 ID")));
  const nonAct = egValidate(
    [{ ...emptyAction(), kind: "fire_event", event_type: "x", group: "eg1" }],
    [{ id: "eg1", name: "G1", members: [] }]);
  assert.ok(nonAct.some((t) => t.includes("不支援")));
  // legacy shape without entityGroups: existence check skipped, format still checked
  assert.deepEqual(egValidate([act({ target: "", group: "eg1" })]), []);
  const legacyBad = egValidate([act({ target: "", group: "BAD" })]);
  assert.ok(legacyBad.some((t) => t.includes("群組 ID")));
});

test("validateStagedDetailed: entity group name required + duplicate id", () => {
  const e = validateStagedDetailed({
    thresholds: [], groups: [],
    entityGroups: [
      { id: "", name: "", members: [] },
      { id: "x1", name: "A", members: [] },
      { id: "x1", name: "B", members: [] },
    ],
  });
  assert.ok(e.some((x) => x.text.includes("名稱必填")));
  assert.ok(e.some((x) => x.text.includes("ID 重複")));
});

test("groupEmptyWarnings: empty members warn (non-blocking), filled silent", () => {
  const w = groupEmptyWarnings({
    entityGroups: [
      { id: "a", name: "空群組", members: [] },
      { id: "b", name: "滿的", members: ["cover.x"] },
    ],
  });
  assert.equal(w.length, 1);
  assert.ok(w[0].text.includes("空群組"));
  assert.deepEqual(groupEmptyWarnings({ entityGroups: [{ id: "b", name: "x", members: ["cover.x"] }] }), []);
});

test("entityGroupUsage: per-group reference list for delete guard UI", () => {
  const usage = entityGroupUsage(
    [{ id: "eg1", name: "上捲揚", members: ["cover.a"] }, { id: "eg2", name: "未用", members: [] }],
    [
      { name: "規則組A", rules: [
        { name: "r1", actions: [{ kind: "cover_close", group: "eg1" }] },
        { name: "r2", actions: [{ kind: "cover_close", group: "eg1" }] }] },
      { name: "規則組B", rules: [
        { name: "r3", actions: [{ kind: "cover_open", group: "eg2" }] }] },
    ]);
  assert.deepEqual(usage.eg1, [
    { groupName: "規則組A", ruleName: "r1" },
    { groupName: "規則組A", ruleName: "r2" }]);
  assert.deepEqual(usage.eg2, [{ groupName: "規則組B", ruleName: "r3" }]);
});

test("sensorViaGroupRefs: member + action.group → via-group reference", () => {
  const refs = sensorViaGroupRefs(
    [{ id: "eg1", name: "上捲揚", members: ["sensor.rain", "cover.a"] }],
    [{ name: "規則組A", rules: [{ name: "r1", actions: [{ kind: "cover_close", group: "eg1" }] }] }],
    "sensor.rain");
  assert.deepEqual(refs, [{ gid: "eg1", gname: "上捲揚", ruleName: "r1", rgroupName: "規則組A" }]);
  assert.deepEqual(sensorViaGroupRefs(
    [{ id: "eg1", name: "x", members: ["cover.a"] }], [], "sensor.rain"), []);
});

test("fmtActionStatus: group members summary with per-member marks", () => {
  const s = fmtActionStatus({
    kind: "cover_close", status: "executed", feedback: "confirmed",
    detail: "entity group '上捲揚' 3/3",
    members: [
      { target: "cover.north_up", status: "executed", feedback: "confirmed" },
      { target: "cover.north_down", status: "executed", feedback: "confirmed" },
      { target: "cover.east_up", status: "executed", feedback: "unconfirmed" },
    ],
  });
  assert.ok(s.includes("群組「上捲揚」"), s);
  assert.ok(s.includes("3/3"), s);
  assert.ok(s.includes("north_up ✓"), s);
  assert.ok(s.includes("east_up ⚠"), s);
  const s2 = fmtActionStatus({
    kind: "cover_close", status: "failed",
    detail: "entity group 'g' 1/3; cover.b: boom",
    members: [
      { target: "cover.a", status: "executed" },
      { target: "cover.b", status: "failed", detail: "boom" },
      { target: "cover.c", status: "skipped", detail: "sequence aborted" },
    ],
  });
  assert.ok(s2.includes("1/3"), s2);
  assert.ok(s2.includes("b ✗(boom)"), s2);
  assert.ok(s2.includes("c ⊘(sequence aborted)"), s2);
});

test("parseGroupInUseConflict: id + reference pairs", () => {
  const p = parseGroupInUseConflict(
    "entity group egtest01 is still referenced by: EG規則組 / EG：下雨關閉群組 — remove those references first");
  assert.equal(p.groupId, "egtest01");
  assert.deepEqual(p.refs, [{ group: "EG規則組", rule: "EG：下雨關閉群組" }]);
  const p2 = parseGroupInUseConflict(
    "entity group g1 is still referenced by: A / r1; B / r2 — remove those references first");
  assert.deepEqual(p2.refs, [{ group: "A", rule: "r1" }, { group: "B", rule: "r2" }]);
  assert.deepEqual(parseGroupInUseConflict("something else"),
    { groupId: "", refs: [], raw: "something else" });
});

// ---------- rule duplicate + record aggregation（v0.6.0） ----------
import { duplicateRule, ruleIdentity } from "../src/engine-model.js";

test("duplicateRule: deep copy, fresh id/seq, no shared references", () => {
  const src = {
    ...emptyRule(), name: "A", id: "abc123",
    conditions: { logic: "all", children: [{ kind: "state", sensor: "sensor.x", op: "eq", value: "v" }] },
    actions: [{ ...emptyAction(), kind: "device_turn_on", target: "switch.a" }],
  };
  const copy = duplicateRule(src);
  assert.equal(copy.id, "");
  assert.notEqual(copy._seq, src._seq);
  assert.equal(copy.name, src.name);
  copy.conditions.children[0].sensor = "changed";
  copy.actions[0].target = "switch.b";
  assert.equal(src.conditions.children[0].sensor, "sensor.x");
  assert.equal(src.actions[0].target, "switch.a");
});

test("ruleIdentity: name/id independent, content dependent", () => {
  const mk = (over) => ({
    ...emptyRule(), name: "A",
    conditions: { logic: "all", children: [{ kind: "state", sensor: "sensor.x", op: "eq", value: "v" }] },
    actions: [{ ...emptyAction(), kind: "device_turn_on", target: "switch.a" }],
    ...over,
  });
  assert.equal(ruleIdentity(mk({})), ruleIdentity(mk({ name: "B", id: "xyz" })));
  assert.notEqual(ruleIdentity(mk({})),
    ruleIdentity(mk({ actions: [{ ...emptyAction(), kind: "device_turn_on", target: "switch.b" }] })));
  assert.notEqual(ruleIdentity(mk({})), ruleIdentity(mk({ cooldown: 999 })));
});

test("validateStaged: duplicate rules refused (name-independent), cross-group OK", () => {
  const mk = (name, over) => ({
    ...emptyRule(), name,
    conditions: { logic: "all", children: [{ kind: "state", sensor: "sensor.x", op: "eq", value: "v" }] },
    actions: [{ ...emptyAction(), kind: "device_turn_on", target: "switch.a" }],
    ...over,
  });
  const grp = (rules, name) => ({ ...emptyGroup(), name: name || "G", rules });
  const dup = validateStaged({ groups: [grp([mk("A"), mk("B")])] });
  assert.ok(dup.some((t) => t.includes("完全相同")), dup.join("|"));
  const same = validateStaged({ groups: [grp([mk("A"), mk("A")])] });
  assert.ok(same.some((t) => t.includes("完全相同")));
  const fixed = validateStaged({ groups: [grp([mk("A"), mk("B", { actions: [{ ...emptyAction(), kind: "device_turn_on", target: "switch.b" }] })])] });
  assert.ok(!fixed.some((t) => t.includes("完全相同")));
  const cross = validateStaged({ groups: [grp([mk("A")]), grp([mk("A")], "G2")] });
  assert.ok(!cross.some((t) => t.includes("完全相同")));
});

// ---- v0.10.0 JSON editing mode ----

test("json mode: save-payload round-trip", () => {
  const rule = emptyRule();
  rule.id = "abc123";
  rule.name = "低溫閉捲揚";
  rule.cooldown = 60;
  rule.duration_seconds = 5;
  rule.conditions.children[0].sensor = "sensor.z1s1";
  rule.conditions.children[0].op = "lt";
  rule.conditions.children[0].target = {source: "literal", threshold_id: "", entity: "", value: "18"};
  rule.actions = [{...emptyAction(), kind: "cover_close", target: "cover.north_up"}];
  const text = ruleToJsonText(rule);
  const payload = JSON.parse(text);
  assert.equal(payload.name, "低溫閉捲揚");
  assert.equal(payload.id, "abc123");
  assert.deepEqual(payload.actions[0], {kind: "cover_close", target: "cover.north_up"});
  const res = ruleFromJson(rule, text);
  assert.equal(res.ok, true);
  // _seq survives the merge — the open editor and event delegation keep
  // pointing at the same staged row.
  assert.equal(res.rule._seq, rule._seq);
  Object.assign(rule, res.rule);
  // Normalization is idempotent: re-saving the applied row yields the
  // same payload the text was built from (what you see is what saves).
  assert.deepEqual(ruleToSave(rule), payload);
});

test("json mode: invalid text is rejected, shape-guarded", () => {
  const rule = emptyRule();
  const bad = ruleFromJson(rule, "{oops");
  assert.equal(bad.ok, false);
  assert.match(bad.error, /語法/);
  assert.equal(ruleFromJson(rule, "[1,2]").ok, false);
  assert.equal(ruleFromJson(rule, '"x"').ok, false);
  // Unknown/UI-only keys in the text never reach editor state (the parsed
  // object passes through the ruleFromWs whitelist).
  const res = ruleFromJson(rule, JSON.stringify({name: "N", _seq: 999999, _jsonMode: true, bogus: 1}));
  assert.equal(res.ok, true);
  assert.equal(res.rule.name, "N");
  assert.equal(res.rule._seq, rule._seq); // the text's _seq is ignored
  assert.equal("bogus" in res.rule, false);
});

test("json mode: shape guard rejects envelope/group/field-less payloads", () => {
  // v0.11.1: the user's field report — pasting the full export envelope
  // into the per-rule JSON editor used to silently produce an empty rule.
  // v0.13.0: rejections carry kind (+payload) so the card can hand
  // envelope/group pastes over to the import panel.
  const rule = emptyRule();
  const env = ruleFromJson(rule, JSON.stringify({
    format: "uninus_greenhouse_rule_engine.rules", version: 1,
    groups: [], thresholds: [],
  }));
  assert.equal(env.ok, false);
  assert.equal(env.kind, "envelope");
  assert.ok(env.payload && Array.isArray(env.payload.groups));
  assert.match(env.error, /匯出封裝/);
  assert.match(env.error, /資料/);
  const grp = ruleFromJson(rule, JSON.stringify({id: "g1", name: "G", rules: []}));
  assert.equal(grp.ok, false);
  assert.equal(grp.kind, "group");
  assert.ok(grp.payload && Array.isArray(grp.payload.rules));
  assert.match(grp.error, /群組載荷/);
  const none = ruleFromJson(rule, JSON.stringify({foo: 1}));
  assert.equal(none.ok, false);
  assert.equal(none.kind, "no-fields");
  assert.match(none.error, /規則欄位/);
  assert.equal(ruleFromJson(rule, "{oops").kind, "syntax");
  assert.equal(ruleFromJson(rule, "[1,2]").kind, "shape");
  // a real rule (even with nested groups) still passes the guard
  const okRule = ruleFromJson(rule, JSON.stringify({
    name: "R",
    conditions: {logic: "all", children: [
      {kind: "state", sensor: "sensor.a", op: "eq", value: "v"},
      {logic: "any", children: [{kind: "state", sensor: "sensor.b", op: "eq", value: "w"}]},
    ]},
    actions: [{kind: "fire_event", event_type: "e"}],
  }));
  assert.equal(okRule.ok, true);
  assert.equal(okRule.rule.conditions.children[1].logic, "any");
});

test("json mode: duplicate clears JSON UI state", () => {
  const rule = emptyRule();
  rule._jsonMode = true;
  rule._jsonText = "{}";
  rule._jsonError = "x";
  const c = duplicateRule(rule);
  assert.equal(c._jsonMode, false);
  assert.equal(c._jsonText, "");
  assert.equal(c._jsonError, "");
  assert.equal(c.id, "");
});

// ---- v0.11.0 nested condition groups ----

// The user's production pattern: all[compare(entity target), state,
// any[state×3 wind directions]] — the engine's ConditionGroup recurses
// (validate_node/evaluate_node); the card must preserve it, not mangle it.
const WIND_WS = {
  name: "強風關西側（西風、西南風、西北風）",
  enabled: true,
  trigger: "level",
  duration_seconds: 120,
  cooldown: 0,
  conditions: {
    logic: "all",
    children: [
      {kind: "compare", sensor: "sensor.uss_6490_z9s1_ws_wind_s_s_1", op: "gt",
       target: {entity: "input_number.up_lift_wind_th"}},
      {kind: "state", sensor: "sensor.rain_state", op: "eq", value: "沒下雨"},
      {logic: "any", children: [
        {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西"},
        {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西南"},
        {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西北"},
      ]},
    ],
  },
  actions: [{kind: "cover_close", target: "cover.xi_shang_juan_yang", on_failure: "continue"}],
};

test("nested groups: WS load preserves structure (no mangling)", () => {
  const row = ruleFromWs(WIND_WS);
  const grp = row.conditions.children[2];
  assert.equal(grp.logic, "any");
  assert.equal(grp.children.length, 3);
  assert.equal(grp.children[0].kind, "state"); // not a mangled compare row
  assert.equal(grp.children[0].value, "西");
  assert.equal(row.conditions.children[0].target.entity, "input_number.up_lift_wind_th");
  // the save payload is structurally identical to the wire shape
  const back = ruleToSave(row);
  assert.deepEqual(back.conditions.children[2], {
    logic: "any",
    children: [
      {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西"},
      {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西南"},
      {kind: "state", sensor: "sensor.wind_dir", op: "eq", value: "西北"},
    ],
  });
  assert.deepEqual(back.conditions.children[0].target, {entity: "input_number.up_lift_wind_th"});
  assert.deepEqual(back.conditions.children[1], {kind: "state", sensor: "sensor.rain_state", op: "eq", value: "沒下雨"});
  // no UI-only fields ride out
  assert.equal("_seq" in back.conditions.children[2], false);
});

test("nested groups: deeper nesting round-trips", () => {
  const ws = {
    ...WIND_WS,
    conditions: {logic: "all", children: [
      {logic: "any", children: [
        {logic: "all", children: [
          {kind: "state", sensor: "sensor.a", op: "eq", value: "1"},
        ]},
      ]},
    ]},
  };
  const back = ruleToSave(ruleFromWs(ws));
  assert.deepEqual(back.conditions, ws.conditions);
});

test("nested groups: validate accepts the engine's shape", () => {
  // realistic path: WS payload → ruleFromWs (normalizes delay_after etc.)
  // → staged; validation must accept the engine's nested shape cleanly.
  const staged = {groups: [{...emptyGroup(), name: "G", rules: [ruleFromWs(WIND_WS)]}]};
  const errs = validateStagedDetailed(staged);
  assert.deepEqual(errs, []);
});

test("nested groups: validate rejects broken shapes with a path", () => {
  const mkRule = (conds) => ({...emptyRule(), name: "R", conditions: conds,
    actions: [{...emptyAction(), kind: "fire_event", event_type: "e"}]});
  const errsOf = (conds) => validateStagedDetailed({
    groups: [{...emptyGroup(), name: "G", rules: [mkRule(conds)]}]}).map((e) => e.text);
  // empty nested group
  let e = errsOf({logic: "all", children: [{logic: "any", children: []}]});
  assert.ok(e.some((t) => t.includes("至少需要一個條件")), JSON.stringify(e));
  // invalid logic inside the group
  e = errsOf({logic: "all", children: [{logic: "xor", children: [
    {kind: "state", sensor: "sensor.a", op: "eq", value: "v"}]}]});
  assert.ok(e.some((t) => t.includes("群組邏輯")), JSON.stringify(e));
  // invalid leaf inside the group — the path names the position
  e = errsOf({logic: "all", children: [{logic: "any", children: [
    {kind: "state", sensor: "", op: "eq", value: "v"}]}]});
  assert.ok(e.some((t) => t.includes("群組內 #1") && t.includes("感測器必填")), JSON.stringify(e));
  // the old broken path must never resurface: a group child is not a compare leaf
  const grp = ruleFromWs(WIND_WS).conditions.children[2];
  assert.equal(grp.kind, undefined);
});



test("v0.15.2: kind switch resets data; save never leaks stale fields", () => {

  // save path: data-less kinds emit no data key even if the model carries

  // stale fields (the cover_open position=50 residue bug)

  assert.equal("data" in actionToSave(

    {kind: "cover_open", target: "cover.x", data: {position: 50}}), false);

  assert.equal("data" in actionToSave(

    {kind: "cover_close", target: "cover.x", data: {position: 50}}), false);

  assert.equal("data" in actionToSave(

    {kind: "device_turn_off", target: "switch.x", data: {foo: 1}}), false);

  // data-using kinds keep their payloads unchanged

  assert.deepEqual(

    actionToSave({kind: "cover_set_position", target: "cover.x", data: {position: 42}}).data,

    {position: 42});

  assert.deepEqual(

    actionToSave({kind: "service_call", service: "n.p", data: {message: "hi"}}).data,

    {message: "hi"});

  // kind-change normalization

  const a = {kind: "cover_set_position", data: {position: 50}};

  resetActionDataForKind(a, "cover_open");

  assert.deepEqual(a, {kind: "cover_open", data: {}});

  const b = {kind: "service_call", service: "x.y", data: {message: "m"}};

  resetActionDataForKind(b, "fire_event");

  assert.deepEqual(b.data, {}); // semantic reset — no silent carry-over

  const c = {kind: "cover_open", data: {}};

  resetActionDataForKind(c, "cover_set_position");

  assert.deepEqual(c.data, {}); // no prior position -> input shows blank

  const d = {kind: "fire_event", data: {v: 1}};

  resetActionDataForKind(d, "cover_set_position");

  assert.deepEqual(d.data, {}); // non-numeric position is dropped

  const e = {kind: "service_call", data: {position: 30}};

  resetActionDataForKind(e, "cover_set_position");

  assert.deepEqual(e.data, {position: 30}); // numeric position survives

});

test("condTree: path helpers (condAtPath/condParentAt/insertCondAt/removeCondAt)", () => {
  const root = { logic: "all", children: [
    { kind: "compare", sensor: "a" },
    { logic: "any", children: [
      { kind: "state", sensor: "b" },
      { kind: "band", sensor: "c", zone: "in", low: {}, high: {} },
    ] },
  ] };
  assert.deepEqual(condAtPath(root, []), root);
  assert.equal(condAtPath(root, [0]).sensor, "a");
  assert.equal(condAtPath(root, [1, 1]).sensor, "c");
  assert.equal(condAtPath(root, [1, 9]), null);
  assert.equal(condAtPath(root, [0, 0]), null); // leaf has no children
  assert.equal(condParentAt(root, [1, 1]), root.children[1]);
  assert.equal(condParentAt(root, [0]), root);
  assert.equal(insertCondAt(root, [1], { kind: "state", sensor: "d" }), true);
  assert.equal(root.children[1].children.length, 3);
  assert.equal(insertCondAt(root, [0], {}), false); // leaf is not a group
  assert.equal(removeCondAt(root, [1, 2]), true);
  assert.equal(root.children[1].children.length, 2);
  assert.equal(removeCondAt(root, []), false); // root never removable
  assert.equal(removeCondAt(root, [1, 9]), false);
});

test("validateStagedDetailed: nested condition errors carry ciPath", () => {
  const mkRule = (children) => ({
    name: "r", enabled: true, trigger: "level", duration_seconds: 0, cooldown: 0,
    max_runtime_seconds: null, conditions: { logic: "all", children },
    actions: [{ kind: "cover_close", target: "cover.x", delay_after: 0, on_failure: "continue" }],
  });
  const staged = { groups: [{ name: "g", rules: [mkRule([
    { kind: "state", sensor: "sensor.rain_state", op: "eq", value: "沒下雨" },
    { logic: "any", children: [
      { kind: "compare", sensor: "", op: "gt", target: { source: "literal", value: "5" } },
    ] },
  ])] }], thresholds: [], entityGroups: [] };
  const errs = validateStagedDetailed(staged).filter((e) => e.scope === "condition");
  const leaf = errs.find((e) => e.field === "sensor");
  assert.ok(leaf, "嵌套缺感測器應報錯");
  assert.deepEqual(leaf.ciPath, [1, 0]);
  // 空巢狀群組 → 群組層錯誤的 ciPath 指向該群組
  const staged2 = { groups: [{ name: "g", rules: [mkRule([
    { kind: "state", sensor: "sensor.rain_state", op: "eq", value: "沒下雨" },
    { logic: "any", children: [] },
  ])] }], thresholds: [], entityGroups: [] };
  const errs2 = validateStagedDetailed(staged2).filter((e) => e.scope === "condition");
  const grp = errs2.find((e) => e.field === "conditions");
  assert.ok(grp, "空群組應報錯");
  assert.deepEqual(grp.ciPath, [1]);
});
test("effectiveAutoSaveDelay: >=30s grace while the editor is open, base otherwise (v0.16.1)", () => {
  assert.equal(effectiveAutoSaveDelay(false, 3000, 30000), 3000);
  assert.equal(effectiveAutoSaveDelay(true, 3000, 30000), 30000);
  assert.equal(effectiveAutoSaveDelay(true, 45000, 30000), 45000);
  assert.equal(effectiveAutoSaveDelay(false, 0, 30000), 0);
  assert.equal(effectiveAutoSaveDelay(true, 30000, 30000), 30000);
});
test("moveCondAt: same-parent reorder follows the moveItem convention (v0.17.0)", () => {
  const root = { logic: "all", children: [
    { kind: "state", sensor: "a", op: "eq", value: "1" },
    { kind: "state", sensor: "b", op: "eq", value: "2" },
    { kind: "state", sensor: "c", op: "eq", value: "3" } ] };
  assert.equal(moveCondAt(root, [0], [], 2), true);
  assert.deepEqual(root.children.map((x) => x.sensor), ["b", "c", "a"]);
  assert.equal(moveCondAt(root, [2], [], 2), false);
  assert.equal(moveCondAt(root, [0], [], 0), false);
});

test("moveCondAt: cross-parent moves into and out of a group (v0.17.0)", () => {
  const leafA = { kind: "state", sensor: "a", op: "eq", value: "1" };
  const leafB = { kind: "state", sensor: "b", op: "eq", value: "2" };
  const leafC = { kind: "state", sensor: "c", op: "eq", value: "3" };
  const inner = { logic: "any", children: [leafA] };
  const outer = { logic: "all", children: [inner, leafC] };
  const root = { logic: "all", children: [outer, leafB] };
  // Into: leafB (root idx 1) → inner (path [0,0]), append.
  assert.equal(moveCondAt(root, [1], [0, 0], inner.children.length), true);
  assert.equal(root.children.length, 1);
  assert.deepEqual(inner.children.map((x) => x.sensor), ["a", "b"]);
  // Out: inner → root (append); outer keeps leafC.
  assert.equal(moveCondAt(root, [0, 0], [], 1), true);
  assert.equal(root.children.length, 2);
  assert.equal(root.children[1], inner);
  assert.deepEqual(outer.children.map((x) => x.sensor), ["c"]);
  // Into at index: leafC ([0,0]) → inner ([1]) at index 0.
  assert.equal(moveCondAt(root, [0, 0], [1], 0), true);
  assert.deepEqual(inner.children.map((x) => x.sensor), ["c", "a", "b"]);
});

test("moveCondAt: cycle guard — a group never lands in itself or its descendants (v0.17.0)", () => {
  const g1 = { logic: "all", children: [ { logic: "any", children: [ { kind: "state", sensor: "x", op: "eq", value: "1" } ] } ] };
  const root = { logic: "all", children: [g1] };
  assert.equal(moveCondAt(root, [0], [0], 0), false);
  assert.equal(moveCondAt(root, [0], [0, 0], 0), false);
  assert.equal(canMoveCondTo(root, [0], [0, 0]), false);
  assert.equal(canMoveCondTo(root, [0], []), true);
  const root2 = { logic: "all", children: [ { logic: "any", children: [ { kind: "state", sensor: "y", op: "eq", value: "1" }, { kind: "state", sensor: "z", op: "eq", value: "2" } ] } ] };
  // A leaf dropped on its OWN parent group is already inside → no-op.
  assert.equal(moveCondAt(root2, [0, 1], [0], 2), false);
  // Real reorder within the parent: y ([0,0]) → index 1 (after z).
  assert.equal(moveCondAt(root2, [0, 0], [0], 1), true);
  assert.deepEqual(root2.children[0].children.map((x) => x.sensor), ["z", "y"]);
});

test("moveCondAt + canMoveCondTo: depth cap mirrors validateCond (groups <= path length 7)", () => {
  const leaf = { kind: "state", sensor: "s", op: "eq", value: "1" };
  assert.equal(condSubtreeGroupRelDepth(leaf), 0);
  assert.equal(condSubtreeGroupRelDepth({ logic: "all", children: [leaf] }), 0);
  const g = { logic: "all", children: [{ logic: "any", children: [leaf] }] };
  assert.equal(condSubtreeGroupRelDepth(g), 1);
  const root = { logic: "all", children: [g, leaf] };
  assert.equal(canMoveCondTo(root, [], [0]), false);
  assert.equal(canMoveCondTo(root, [1], [0]), true);
  assert.equal(canMoveCondTo(root, [9], [0]), false);
  // GA has rel depth 5 (five wrapped group levels above its leaf).
  let deep = { logic: "all", children: [leaf] };
  for (let i = 0; i < 5; i++) deep = { logic: "all", children: [deep] };
  assert.equal(condSubtreeGroupRelDepth(deep), 5);
  const gb = { logic: "any", children: [leaf] };
  const root2 = { logic: "all", children: [deep, gb] };
  // 1 (target len) + 1 (GA new len) + 5 (rel) = 7 <= 7 → legal.
  assert.equal(canMoveCondTo(root2, [0], [1]), true);
  // One more level (rel 6) → 8 > 7 → illegal.
  let deeper = { logic: "all", children: [leaf] };
  for (let i = 0; i < 6; i++) deeper = { logic: "all", children: [deeper] };
  const root3 = { logic: "all", children: [deeper, gb] };
  assert.equal(canMoveCondTo(root3, [0], [1]), false);
  assert.equal(moveCondAt(root3, [0], [1], 0), false);
  // Leaves are uncapped: a leaf may land at any depth.
  const root4 = { logic: "all", children: [leaf, deep] };
  assert.equal(moveCondAt(root4, [0], [1], 0), true);
});

// ------------------------------------------------------- v0.19.0 service picker
test("svcCatalog: plain map + .domains wrapper, malformed entries skipped", () => {
  const plain = {
    notify: {
      send_message: {
        fields: {
          message: { required: true, example: "hi", selector: { text: null } },
          title: { selector: { text: { multiline: false } } },
          data: { selector: { object: null } },
        },
        target: { entity: [{ domain: ["notify"] }, { domain: ["notify", "mobile_app"] }] },
      },
      bare: {},
      nullMeta: null,
      arrMeta: [],
    },
    broken: "not-an-object",
    script: { turn_on: { fields: {}, target: { entity: [{ domain: ["script"] }] } } },
  };
  const cat = svcCatalog(plain);
  assert.deepEqual(Object.keys(cat).sort(), ["notify", "script"]); // broken skipped
  const e = svcFind(cat, "notify.send_message");
  assert.equal(e.domain, "notify");
  assert.equal(e.name, "");
  assert.equal(e.fields.length, 3);
  assert.equal(e.fields[0].key, "message");
  assert.equal(e.fields[0].required, true);
  assert.equal(e.fields[0].example, "hi");
  assert.equal(e.fields[0].selectorType, "text"); // null selector VALUE → key is type
  assert.equal(e.fields[2].selectorType, "object");
  assert.deepEqual(e.targetDomains, ["notify", "mobile_app"]); // deduped
  assert.equal(e.responseRequired, false);
  // .domains wrapper shape (older frontends)
  const wrapped = svcCatalog({ domains: plain });
  assert.ok(svcFind(wrapped, "notify.send_message"));
  // null / undefined / empty input → empty catalog, never throws
  assert.deepEqual(svcCatalog(null), {});
  assert.deepEqual(svcCatalog(undefined), {});
  assert.deepEqual(svcCatalog({}), {});
});

test("svcCatalog: responseRequired + name/description typing", () => {
  const cat = svcCatalog({
    d: {
      a: { response: { optional: false }, name: 42, description: null },
      b: { response: { optional: true } },
      c: { name: "Friendly", description: "Desc" },
    },
  });
  assert.equal(svcFind(cat, "d.a").responseRequired, true);
  assert.equal(svcFind(cat, "d.a").name, ""); // non-string name ignored
  assert.equal(svcFind(cat, "d.a").description, "");
  assert.equal(svcFind(cat, "d.b").responseRequired, false);
  assert.equal(svcFind(cat, "d.c").name, "Friendly");
  assert.equal(svcFind(cat, "d.c").description, "Desc");
});

test("svcFlat / svcFind", () => {
  const cat = svcCatalog({
    x: { one: {}, two: {} },
    y: { three: {} },
  });
  assert.equal(svcFlat(cat).length, 3);
  assert.equal(svcFind(cat, "x.one").id, "x.one");
  assert.equal(svcFind(cat, "x.nope"), null);
  assert.equal(svcFind(cat, "nope.nope"), null);
  assert.equal(svcFind(null, "x.one"), null);
  assert.equal(svcFlat(null).length, 0);
});

test("svcCandidates: query over id / name / description / field keys", () => {
  const cat = svcCatalog({
    notify: {
      line_notification: { name: "傳送訊息", fields: { message: {}, title: {} } },
      mail: { description: "send via gmail", fields: {} },
    },
    tts: { speak: { fields: { media_player_entity_id: {} } } },
  });
  const ids = (q) => svcCandidates(cat, q).map((e) => e.id);
  assert.deepEqual(ids(""), ["notify.line_notification", "notify.mail", "tts.speak"]); // id-sorted
  assert.deepEqual(ids("LINE"), ["notify.line_notification"]); // id case-insensitive
  assert.deepEqual(ids("訊息"), ["notify.line_notification"]); // name
  assert.deepEqual(ids("gmail"), ["notify.mail"]); // description
  assert.deepEqual(ids("media_player"), ["tts.speak"]); // field key
  assert.deepEqual(ids("zzz"), []);
  // entries sorted by id even when filter reorders
  assert.deepEqual(ids("notify"), ["notify.line_notification", "notify.mail"]);
});

test("svcDomainChips: count desc, then domain asc", () => {
  const cat = svcCatalog({
    b: { x: {}, y: {} },
    a: { z: {} },
    c: { w: {}, v: {}, u: {} },
  });
  assert.deepEqual(svcDomainChips(cat), [
    { domain: "c", count: 3 },
    { domain: "b", count: 2 },
    { domain: "a", count: 1 },
  ]);
  // empty-domain arrays dropped
  const cat2 = svcCatalog({ d: {}, e: { f: {} } });
  assert.deepEqual(svcDomainChips(cat2), [{ domain: "e", count: 1 }]);
});

test("svcRowSub: name → description → field summary", () => {
  assert.equal(svcRowSub({ name: "N", description: "D", fields: [] }), "N");
  assert.equal(svcRowSub({ name: "", description: "D", fields: [] }), "D");
  assert.equal(
    svcRowSub({ name: "", description: "", fields: [{ key: "a" }, { key: "b", required: true }] }),
    "a, b*");
  assert.equal(
    svcRowSub({ name: "", description: "", fields: [1, 2, 3, 4, 5].map((i) => ({ key: "k" + i })) }),
    "k1, k2, k3, k4 …");
  assert.equal(svcRowSub({ name: "", description: "", fields: [] }), "");
  assert.equal(svcRowSub(null), "");
});

test("svcInsertAtCursor: insert / replace selection / clamp", () => {
  assert.deepEqual(svcInsertAtCursor("abc", 1, 1, "X"), { text: "aXbc", start: 2, end: 2 });
  // selection replaced
  assert.deepEqual(svcInsertAtCursor("abc", 0, 3, "Z"), { text: "Z", start: 1, end: 1 });
  // clamped out-of-range indices
  assert.deepEqual(svcInsertAtCursor("ab", 99, 99, "!"), { text: "ab!", start: 3, end: 3 });
  // null text/start treated as empty/end
  assert.deepEqual(svcInsertAtCursor(null, null, null, "q"), { text: "q", start: 1, end: 1 });
  // null str inserts nothing
  assert.deepEqual(svcInsertAtCursor("ab", 1, 1, null), { text: "ab", start: 1, end: 1 });
});

test("svcInsertKeyAtCursor: new key, existing key jump, newline, escaping", () => {
  // fresh key at end of text
  let r = svcInsertKeyAtCursor("message=hi", 10, 10, "title");
  assert.equal(r.text, "message=hi\ntitle=");
  assert.equal(r.start, "message=hi\ntitle=".length);
  // caret mid-line gets a leading newline
  r = svcInsertKeyAtCursor("ab", 2, 2, "k");
  assert.equal(r.text, "ab\nk=");
  // caret at line start (after \n) gets NO extra newline
  r = svcInsertKeyAtCursor("ab\n", 3, 3, "k");
  assert.equal(r.text, "ab\nk=");
  // existing key → caret jumps after "key=", text unchanged (no duplicate)
  r = svcInsertKeyAtCursor("title=t\nmessage=hi", 0, 0, "message");
  assert.equal(r.text, "title=t\nmessage=hi");
  assert.equal(r.start, "title=t\nmessage=".length);
  // regex-special key is escaped literally
  r = svcInsertKeyAtCursor("", 0, 0, "a.b");
  assert.equal(r.text, "a.b=");
  // empty key → passthrough
  r = svcInsertKeyAtCursor("xyz", 1, 1, "");
  assert.equal(r.text, "xyz");
});

// ------------------------------------------------ v0.20.0 test-fire helpers

test("fmtSnapshot: labelSensor friendly names, raw-id fallback unchanged", () => {
  const c = { kind: "compare", sensor: "sensor.z1_water", op: "<", target: { threshold_id: "th1" }, current: 121.5, matched: true };
  const thn = { th1: "外遮陰開啟水位" };
  const lbl = (id) => (id === "sensor.z1_water" ? "水位傳感器" : id);
  // with labelSensor → friendly name leads
  const named = fmtSnapshot(c, thn, lbl);
  assert.ok(named.startsWith("水位傳感器"));
  assert.ok(named.includes("門檻值 外遮陰開啟水位"));
  assert.ok(named.endsWith("✓"));
  // without → raw id (records-tab behavior, backward compatible)
  const raw = fmtSnapshot(c, thn);
  assert.ok(raw.startsWith("sensor.z1_water"));
  // labelSensor returning "" falls back to the raw id
  const fb = fmtSnapshot(c, thn, () => "");
  assert.ok(fb.startsWith("sensor.z1_water"));
  // miss keeps its ✗ mark
  assert.ok(fmtSnapshot({ ...c, matched: false }, thn, lbl).endsWith("✗"));
});

test("fireActionWhat: zh-Hant what-lines for every action shape", () => {
  const lbl = (id) => (id === "cover.s1" ? "外遮陰1（南）" : id);
  const eg = (gid) => (gid === "eg1" ? "南側遮陰" : `⚠ ${gid}`);
  // actuation with expected end state + friendly label
  assert.equal(
    fireActionWhat({ kind: "cover_close", target: "cover.s1" }, lbl, eg),
    "關閉 cover 外遮陰1（南） → closed");
  // delay suffix
  assert.equal(
    fireActionWhat({ kind: "cover_open", target: "cover.s1", delay_after: 5 }, lbl, eg),
    "開啟 cover 外遮陰1（南） → open（延遲 5s）");
  // group target shows ▦ name
  assert.equal(
    fireActionWhat({ kind: "device_turn_on", group: "eg1" }, lbl, eg),
    "開啟設備 ▦ 南側遮陰 → on");
  // fire_event / service_call have no expected state
  assert.equal(
    fireActionWhat({ kind: "fire_event", event_type: "uninus_rule_test" }, lbl, eg),
    "觸發事件 uninus_rule_test");
  assert.equal(
    fireActionWhat({ kind: "service_call", service: "notify.mobile_app" }, lbl, eg),
    "呼叫服務 notify.mobile_app");
  // cover_set_position appends the position
  assert.equal(
    fireActionWhat({ kind: "cover_set_position", target: "cover.s1", data: { position: 40 } }, lbl, eg),
    "設定 cover 位置 外遮陰1（南） 40%");
  // no labelers → raw ids; unknown kind → kind itself; empty → "?"
  assert.equal(fireActionWhat({ kind: "cover_close", target: "cover.x" }), "關閉 cover cover.x → closed");
  assert.equal(fireActionWhat({ kind: "mystery" }), "mystery");
  assert.equal(fireActionWhat(null), "?");
  assert.equal(fireActionWhat({}), "?");
});

test("fmtFireStepStatus: null-safe, feedback suffixes, group n/N collapse", () => {
  assert.equal(fmtFireStepStatus(null), null);
  assert.equal(fmtFireStepStatus("x"), null);
  assert.equal(fmtFireStepStatus({ status: "executed", feedback: "confirmed" }), "已執行・回授確認");
  assert.equal(fmtFireStepStatus({ status: "executed", feedback: "unconfirmed" }), "已執行・回授未確認");
  assert.equal(fmtFireStepStatus({ status: "executed" }), "已執行");
  assert.equal(fmtFireStepStatus({ status: "failed", detail: "boom" }), "失敗");
  assert.equal(fmtFireStepStatus({ status: "skipped" }), "跳過");
  // group steps collapse to n/N executed
  assert.equal(
    fmtFireStepStatus({ status: "executed", feedback: "confirmed", members: [
      { status: "executed" }, { status: "failed" }, { status: "skipped" }] }),
    "群組 1/3 已執行・回授確認");
  // empty members array → not a group summary
  assert.equal(fmtFireStepStatus({ status: "executed", members: [] }), "已執行");
});

test("fmtFireStepDetail: reasons + member marks, ⚠ for unconfirmed", () => {
  assert.equal(fmtFireStepDetail(null), "");
  assert.equal(fmtFireStepDetail({ status: "failed", detail: "no service mapping" }), "no service mapping");
  assert.equal(fmtFireStepDetail({ status: "executed" }), "");
  assert.equal(
    fmtFireStepDetail({ status: "executed", members: [
      { target: "cover.a", status: "executed", feedback: "confirmed" },
      { target: "cover.b", status: "executed", feedback: "unconfirmed" },
      { target: "switch.c", status: "failed" },
      { target: "switch.d", status: "skipped" }] }),
    "成員：a ✓ · b ⚠ · c ✗ · d ⊘");
  // detail + members join with ——
  assert.equal(
    fmtFireStepDetail({ detail: "group partial", members: [{ target: "x.y", status: "executed" }] }),
    "group partial——成員：y ✓");
});

test("fireElapsedSec: engine-anchored clock, exact when finished", () => {
  // finished → exact engine span (binary-exact values — no float fuzz)
  assert.equal(fireElapsedSec(100, 113.5, null, null, 0), 13.5);
  // running → engine base + local drift since the anchor sample
  assert.equal(fireElapsedSec(100, null, 108, 5000, 5750), 8.75);
  // no anchor yet (pre-v0.8.1 engine) → 0 from this function (card falls back)
  assert.equal(fireElapsedSec(100, null, null, null, 999999), 0);
  // no started → 0; negative drift clamps to 0
  assert.equal(fireElapsedSec(null, null, 5, 5, 9), 0);
  assert.equal(fireElapsedSec(100, null, 101, 5000, 4000), 1);
});

test("fireDelayRemainSec: countdown extrapolation and clamps", () => {
  assert.equal(fireDelayRemainSec(null, 0, 0), null);
  // total missing → null; total present but elapsed missing → full wait
  assert.equal(fireDelayRemainSec({ elapsed: 1 }, null, null), null);
  assert.equal(fireDelayRemainSec({ total: 5 }, null, null), 5);
  // total − elapsed − drift (binary-exact values — no float fuzz)
  assert.equal(fireDelayRemainSec({ total: 5, elapsed: 1.5 }, 1000, 1500), 3);
  // overshoot clamps at 0; backwards clock never extends the wait
  assert.equal(fireDelayRemainSec({ total: 2, elapsed: 9 }, 0, 500), 0);
  assert.equal(fireDelayRemainSec({ total: 5, elapsed: 1 }, 1000, 900), 4);
});

test("feedbackExpectedState: engine _FEEDBACK_STATES twin", () => {
  assert.equal(feedbackExpectedState("cover_open"), "open");
  assert.equal(feedbackExpectedState("cover_close"), "closed");
  assert.equal(feedbackExpectedState("device_turn_on"), "on");
  assert.equal(feedbackExpectedState("device_turn_off"), "off");
  assert.equal(feedbackExpectedState("shared_demand_on"), "on");
  assert.equal(feedbackExpectedState("shared_demand_off"), "off");
  // kinds without a deterministic expected state
  assert.equal(feedbackExpectedState("cover_stop"), "");
  assert.equal(feedbackExpectedState("service_call"), "");
  assert.equal(feedbackExpectedState(undefined), "");
});

test("ruleBaseline / ruleDirtyJson: the decision-③ saved-only gate", () => {
  const r = emptyRule();
  r.id = "rule-1";
  r.name = "高溫開啟外遮陰";
  // no id → no baseline, always dirty
  assert.equal(ruleBaseline({ ...r, id: "" }), null);
  assert.equal(ruleDirtyJson({ ...r, id: "" }, null), true);
  const base = ruleBaseline(r);
  assert.equal(typeof base, "string");
  // untouched → clean
  assert.equal(ruleDirtyJson(r, base), false);
  // no baseline captured → dirty (fail closed)
  assert.equal(ruleDirtyJson(r, null), true);
  // real edits dirty it
  assert.equal(ruleDirtyJson({ ...r, name: "改過的名稱" }, base), true);
  assert.equal(ruleDirtyJson({ ...r, cooldown: 999 }, base), true);
  // UI-only fields never affect the baseline
  assert.equal(ruleDirtyJson({ ...r, _seq: 9, _jsonMode: true, _jsonText: "{", _dirty: true }, base), false);
  // id is part of the payload — losing it means nothing saved to test
  assert.equal(ruleDirtyJson({ ...r, id: "" }, base), true);
});

// ------------------------------------------------ v0.21.0 domain guard

test("actionTargetMismatch: device kinds on cover are errors (production incident class)", () => {
  const m = actionTargetMismatch({ kind: "device_turn_on", target: "cover.wai_zhe_yin_1" }, null);
  assert.ok(m);
  assert.equal(m.field, "target");
  assert.ok(m.text.includes("no-op"));
  assert.ok(m.text.includes("cover_open"));
  assert.ok(m.text.includes("開啟設備"));
  const m2 = actionTargetMismatch({ kind: "device_turn_off", target: "cover.x" }, null);
  assert.ok(m2 && m2.text.includes("cover_close"));
  const m3 = actionTargetMismatch({ kind: "device_toggle", target: "cover.x" }, null);
  assert.ok(m3 && m3.text.includes("兩條規則"));
});

test("actionTargetMismatch: cover kinds on non-cover are errors", () => {
  for (const kind of ["cover_open", "cover_close", "cover_stop", "cover_set_position"]) {
    const m = actionTargetMismatch({ kind, target: "switch.pump_a" }, null);
    assert.ok(m, kind);
    assert.equal(m.field, "target");
    assert.ok(m.text.includes("switch.pump_a"));
  }
});

test("actionTargetMismatch: compatible pairs and exemptions pass", () => {
  assert.equal(actionTargetMismatch({ kind: "cover_open", target: "cover.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "cover_close", target: "cover.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "device_turn_on", target: "switch.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "device_turn_off", target: "input_boolean.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "device_toggle", target: "fan.x" }, null), null);
  // demand path routes by domain engine-side — exempt
  assert.equal(actionTargetMismatch({ kind: "shared_demand_on", target: "cover.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "shared_demand_off", target: "switch.x" }, null), null);
  // judgment kinds are out of scope
  assert.equal(actionTargetMismatch({ kind: "service_call", service: "notify.x" }, null), null);
  assert.equal(actionTargetMismatch({ kind: "fire_event", event_type: "e" }, null), null);
  // no target/group → nothing to check (existence is validated elsewhere)
  assert.equal(actionTargetMismatch({ kind: "cover_open" }, null), null);
  // unparseable target → never flag on format alone
  assert.equal(actionTargetMismatch({ kind: "cover_open", target: "no-dot" }, null), null);
  assert.equal(actionTargetMismatch(null, null), null);
});

test("actionTargetMismatch: group actions expand members (decision B — any mismatch)", () => {
  const eg = new Map([["g1", ["cover.a", "switch.b"]], ["g2", ["cover.a", "cover.b"]]]);
  // device kind: the COVER member is the offender (turn-on is a no-op on covers)
  const m = actionTargetMismatch({ kind: "device_turn_on", group: "g1" }, eg);
  assert.ok(m);
  assert.equal(m.field, "group");
  assert.ok(m.text.includes("cover.a"));
  assert.ok(!m.text.includes("switch.b"));
  // cover kind: the SWITCH member is the offender
  const m2 = actionTargetMismatch({ kind: "cover_open", group: "g1" }, eg);
  assert.ok(m2 && m2.text.includes("switch.b"));
  assert.ok(!m2.text.includes("cover.a"));
  // all-cover group + cover kind → clean
  assert.equal(actionTargetMismatch({ kind: "cover_open", group: "g2" }, eg), null);
  // all-cover group + device kind → error listing both members
  const m3 = actionTargetMismatch({ kind: "device_turn_on", group: "g2" }, eg);
  assert.ok(m3 && m3.text.includes("cover.a") && m3.text.includes("cover.b"));
  // unknown group → existence is validated elsewhere; no double flag
  assert.equal(actionTargetMismatch({ kind: "device_turn_on", group: "nope" }, eg), null);
  // no map (legacy staged shape) → skip expansion
  assert.equal(actionTargetMismatch({ kind: "device_turn_on", group: "g1" }, null), null);
});

test("validateStagedDetailed: mismatch blocks save with located, groupable errors", () => {
  const staged = {
    thresholds: [],
    entityGroups: [],
    groups: [{
      id: "g1", name: "G", auto_master: true,
      rules: [{
        id: "r1", name: "R", enabled: true, trigger: "level", cooldown: 0,
        duration_seconds: 0,
        conditions: { logic: "all", children: [] },
        actions: [
          { kind: "device_turn_on", target: "cover.x", delay_after: 0, on_failure: "stop" },
          { kind: "device_turn_on", target: "cover.y", delay_after: 0, on_failure: "stop" },
        ],
      }],
    }],
  };
  const all = validateStagedDetailed(staged);
  const errs = all.filter((e) => e.scope === "action");
  assert.equal(errs.length, 2);
  assert.equal(errs[0].field, "target");
  assert.equal(errs[0].ai, 0);
  assert.equal(errs[1].ai, 1);
  assert.ok(errs[0].text.startsWith("群組 #1 規則 #1 動作 #1："));
  // fixed tail groups the repeats into one ×2 summary row (decision A)
  const grp = summarizeValidation(all).find((s) => s.reason.includes("no-op"));
  assert.ok(grp);
  assert.equal(grp.count, 2);
});

test("validateStagedDetailed: group member mismatch flows through egMembers", () => {
  const staged = {
    thresholds: [],
    entityGroups: [{ id: "eg1", name: "遮陰群組", members: ["cover.a", "switch.b"] }],
    groups: [{
      id: "g1", name: "G", auto_master: true,
      rules: [{
        id: "r1", name: "R", enabled: true, trigger: "level", cooldown: 0,
        duration_seconds: 0,
        conditions: { logic: "all", children: [] },
        actions: [
          { kind: "cover_open", group: "eg1", delay_after: 0, on_failure: "stop" },
        ],
      }],
    }],
  };
  const errs = validateStagedDetailed(staged).filter((e) => e.scope === "action");
  assert.equal(errs.length, 1);
  assert.equal(errs[0].field, "group");
  assert.ok(errs[0].text.includes("switch.b"));
});

// ------------------------------------------------ v0.22.0 condition domain guard

test("v0.22.0 picker domains include the string-state device domains", () => {
  for (const d of ["cover", "switch", "fan", "light", "sensor", "input_number", "input_boolean", "input_select", "binary_sensor"]) {
    assert.ok(CONDITION_PICKER_DOMAINS.includes(d), d);
  }
});

test("conditionDomainMismatch: string-state domains reject ordering ops", () => {
  for (const dom of ["cover", "switch", "fan", "light", "input_boolean", "binary_sensor", "input_select"]) {
    for (const op of ["gt", "lt", "ge", "le"]) {
      const m = conditionDomainMismatch({ kind: "compare", sensor: `${dom}.x`, op, target: { source: "literal", value: "5" } });
      assert.ok(m, `${dom}.${op}`);
      assert.equal(m.field, "op");
    }
  }
});

test("conditionDomainMismatch: eq/ne with numeric or threshold targets are dead", () => {
  const mNum = conditionDomainMismatch({ kind: "compare", sensor: "cover.x", op: "eq", target: { source: "literal", value: "5" } });
  assert.ok(mNum && mNum.field === "value");
  const mNum2 = conditionDomainMismatch({ kind: "compare", sensor: "switch.x", op: "ne", target: { source: "literal", value: "0" } });
  assert.ok(mNum2 && mNum2.field === "value");
  const mTh = conditionDomainMismatch({ kind: "compare", sensor: "cover.x", op: "eq", target: { source: "threshold", threshold_id: "t1" } });
  assert.ok(mTh && mTh.field === "target");
});

test("conditionDomainMismatch: valid pairings and safe passes", () => {
  // string literal target — the intended shape
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "cover.x", op: "eq", target: { source: "literal", value: "open" } }), null);
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "switch.x", op: "ne", target: { source: "literal", value: "off" } }), null);
  // entity target — statically undecidable, never flag
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "cover.x", op: "eq", target: { source: "entity", entity: "cover.y" } }), null);
  // legacy state kind — always meaningful
  assert.equal(conditionDomainMismatch({ kind: "state", sensor: "cover.x", op: "eq", value: "closed" }), null);
  // numeric-state domains — untouched (state type unknown)
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "sensor.x", op: "gt", target: { source: "literal", value: "5" } }), null);
  assert.equal(conditionDomainMismatch({ kind: "band", sensor: "input_number.x", zone: "below", low: { source: "literal", value: "1" }, high: { source: "literal", value: "9" } }), null);
  // unknown domain — never flag (avoid false kills)
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "weather.x", op: "gt", target: { source: "literal", value: "5" } }), null);
  // band on string-state domain — dead
  const mBand = conditionDomainMismatch({ kind: "band", sensor: "cover.x", zone: "below", low: { source: "literal", value: "1" }, high: { source: "literal", value: "9" } });
  assert.ok(mBand && mBand.field === "conditions");
  // groups / empty sensor / null — skip
  assert.equal(conditionDomainMismatch({ logic: "all", children: [] }), null);
  assert.equal(conditionDomainMismatch({ kind: "compare", sensor: "", op: "gt" }), null);
  assert.equal(conditionDomainMismatch(null), null);
});

test("smartDefaultCondition: untouched numeric default flips to state+eq", () => {
  const base = { kind: "compare", sensor: "", op: "gt", target: { source: "threshold", threshold_id: "", entity: "", value: "" } };
  const sd = smartDefaultCondition({ ...base, sensor: "cover.x" });
  assert.ok(sd);
  assert.equal(sd.kind, "state");
  assert.equal(sd.op, "eq");
  assert.equal(sd.value, "");
  // untouched default target required — a real threshold means deliberate config
  assert.equal(smartDefaultCondition({ ...base, sensor: "cover.x", target: { source: "threshold", threshold_id: "t1" } }), null);
  // op already touched — leave alone (the guard guides)
  assert.equal(smartDefaultCondition({ ...base, sensor: "cover.x", op: "eq" }), null);
  // numeric-domain sensor — no flip
  assert.equal(smartDefaultCondition({ ...base, sensor: "sensor.x" }), null);
  // other kinds / groups / empty — no flip
  assert.equal(smartDefaultCondition({ ...base, sensor: "cover.x", kind: "state" }), null);
  assert.equal(smartDefaultCondition({ logic: "all", children: [] }), null);
  assert.equal(smartDefaultCondition({ ...base, sensor: "" }), null);
});

test("validateStagedDetailed: dead condition blocks save with located error", () => {
  const staged = {
    thresholds: [],
    entityGroups: [],
    groups: [{
      id: "g1", name: "G", auto_master: true,
      rules: [{
        id: "r1", name: "R", enabled: true, trigger: "level", cooldown: 0,
        duration_seconds: 0,
        conditions: {
          logic: "all",
          children: [{ kind: "compare", sensor: "cover.wai_zhe_yin_1", op: "gt", target: { source: "literal", value: "5" } }],
        },
        actions: [{ kind: "cover_close", target: "cover.nan_shang_juan_yang", delay_after: 0, on_failure: "stop" }],
      }],
    }],
  };
  const all = validateStagedDetailed(staged);
  const errs = all.filter((e) => e.scope === "condition");
  assert.equal(errs.length, 1);
  assert.equal(errs[0].field, "op");
  assert.ok(errs[0].text.startsWith("群組 #1 規則 #1 條件 #1："));
  assert.ok(errs[0].text.includes("恆不命中"));
  // the guard tail is fixed → groups in the summary
  const grp = summarizeValidation(all).find((s) => s.reason.includes("恆不命中"));
  assert.ok(grp && grp.count === 1);
});

// ------------------------------------------------ v0.23.0 attribute conditions

test("conditionDomainMismatch: attribute kind is exempt (numeric by nature)", () => {
  assert.equal(conditionDomainMismatch({ kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { source: "literal", value: "50" } }), null);
  assert.equal(conditionDomainMismatch({ kind: "attribute", sensor: "switch.x", attr: "brightness", op: "gt", target: { source: "threshold", threshold_id: "t1" } }), null);
});

test("emptyAttributeCondition: shape", () => {
  const c = emptyAttributeCondition();
  assert.equal(c.kind, "attribute");
  assert.equal(c.attr, "");
  assert.equal(c.op, "lt");
  assert.equal(c.sensor, "");
  assert.ok(c.target);
  assert.ok(c._seq > 0);
});

test("validateStagedDetailed: attribute condition validation", () => {
  const mk = (cond) => ({
    thresholds: [], entityGroups: [],
    groups: [{
      id: "g1", name: "G", auto_master: true,
      rules: [{
        id: "r1", name: "R", enabled: true, trigger: "level", cooldown: 0,
        duration_seconds: 0,
        conditions: { logic: "all", children: [cond] },
        actions: [{ kind: "cover_close", target: "cover.x", delay_after: 0, on_failure: "stop" }],
      }],
    }],
  });
  const condErrs = (cond) => validateStagedDetailed(mk(cond))
    .filter((e) => e.scope === "condition");
  // missing attr name
  let errs = condErrs({ kind: "attribute", sensor: "cover.x", attr: "", op: "lt", target: { source: "literal", value: "50" } });
  assert.equal(errs.length, 1);
  assert.equal(errs[0].field, "attr");
  // entity target rejected (decision B)
  errs = condErrs({ kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { source: "entity", entity: "number.x" } });
  assert.equal(errs.length, 1);
  assert.equal(errs[0].field, "target");
  // non-numeric literal rejected
  errs = condErrs({ kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { source: "literal", value: "half" } });
  assert.equal(errs.length, 1);
  assert.equal(errs[0].field, "value");
  // valid: numeric literal — clean
  errs = condErrs({ kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { source: "literal", value: "50" } });
  assert.equal(errs.length, 0);
});

test("condToSave/condFromWs: attribute round-trip", () => {
  const c = { kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { source: "literal", threshold_id: "", entity: "", value: "50" }, _seq: 7 };
  const saved = condToSave(c);
  assert.equal(saved.kind, "attribute");
  assert.equal(saved.attr, "position");
  // targetToSave normalizes numeric literal strings (same as compare).
  assert.equal(Number(saved.target.value), 50);
  assert.equal(saved._seq, undefined);
  const back = condFromWs(saved);
  assert.equal(back.kind, "attribute");
  assert.equal(back.attr, "position");
  assert.equal(back.op, "lt");
  // targetFromWs normalizes numeric literal strings (same as compare) —
  // the wire form stays a string; the engine coerces on validate.
  assert.equal(Number(back.target.value), 50);
  assert.ok(back._seq > 0);
});

test("fmtHit/fmtSnapshot: attribute lines", () => {
  const snap = { kind: "attribute", sensor: "cover.x", attr: "position", op: "lt", target: { value: 50 }, current: 30, matched: true };
  const line = fmtSnapshot(snap);
  assert.ok(line.includes("cover.x position lt 值 50"), line);
  assert.ok(line.includes("（現值 30）✓"));
  const hit = { rule: "R", lane: "level", would_execute: true, actionable: true, conditions: [snap] };
  assert.ok(fmtHit(hit).includes("position lt"), fmtHit(hit));
});

test("v0.24.0 replaceImportGate: replace requires the typed REPLACE token", () => {
  // replace：需要確認；精確打字 REPLACE 後按鈕才可用
  assert.deepEqual(replaceImportGate("replace", ""), { requires: true, ok: false });
  assert.deepEqual(replaceImportGate("replace", "REPLACE"), { requires: true, ok: true });
  assert.deepEqual(replaceImportGate("replace", "replace"), { requires: true, ok: false }); // 大小寫敏感（與 RESTORE 同規則）
  assert.deepEqual(replaceImportGate("replace", " REPLACE"), { requires: true, ok: false }); // 不修剪空白
  // merge：例行 upsert，免確認
  assert.deepEqual(replaceImportGate("merge", ""), { requires: false, ok: true });
  // mode 缺值：視為 replace（與卡片渲染預設一致）
  assert.deepEqual(replaceImportGate(undefined, ""), { requires: true, ok: false });
  assert.equal(REPLACE_CONFIRM_TOKEN, "REPLACE");
});

test("v0.25.0 operation-audit helpers: labels, user, result, detail summaries", () => {
  // 操作標籤（未知操作退回原名）
  assert.equal(opLabel("engine_import"), "匯入");
  assert.equal(opLabel("rule_test_fire"), "實測");
  assert.equal(opLabel("future_op"), "future_op");
  // 操作者顯示：名稱 → id → 破折號
  assert.equal(fmtOpUser({ user_name: "ivan", user_id: "u1" }), "ivan");
  assert.equal(fmtOpUser({ user_id: "u1" }), "u1");
  assert.equal(fmtOpUser({}), "—");
  assert.equal(fmtOpUser(null), "—");
  // 結果偵測（缺 result 視為非 ok）
  assert.equal(opIsError({ result: "error", error: "claim_conflict" }), true);
  assert.equal(opIsError({ result: "ok" }), false);
  assert.equal(opIsError({}), true);
  assert.equal(opIsError(null), true);
  // 摘要：匯入／還原
  assert.equal(
    fmtOpDetail({ op: "engine_import", detail: { mode: "replace", groups: 2, rules: 8, thresholds: 0 } }),
    "替換・2 群組・8 規則・0 門檻");
  assert.equal(
    fmtOpDetail({ op: "engine_import", detail: { mode: "merge", groups: 1, rules: 2, thresholds: 0 } }),
    "合併・1 群組・2 規則・0 門檻");
  assert.equal(
    fmtOpDetail({ op: "engine_restore", detail: { groups: 22, thresholds: 14, entity_groups: 3, records: 200 } }),
    "22 群組・14 門檻・3 實體群組・200 筆紀錄");
  // 摘要：群組／實體群組儲存與刪除
  assert.equal(
    fmtOpDetail({ op: "group_save", detail: { name: "外遮陰", rules: 4, new: false, group_id: "g1" } }),
    "外遮陰・4 規則・g1");
  assert.equal(
    fmtOpDetail({ op: "group_save", detail: { name: "測試群組", rules: 1, new: true, group_id: "g2" } }),
    "測試群組・1 規則・新群組・g2");
  assert.equal(
    fmtOpDetail({ op: "entity_group_save", detail: { group_id: "eg1", name: "全部上捲揚", members: 7 } }),
    "全部上捲揚・7 成員・eg1");
  assert.equal(fmtOpDetail({ op: "group_delete", detail: { group_id: "g1" } }), "g1");
  assert.equal(fmtOpDetail({ op: "entity_group_delete", detail: { group_id: "eg1" } }), "eg1");
  // 摘要：群組開關（null 旗標跳過）
  assert.equal(
    fmtOpDetail({ op: "group_set", detail: { group_id: "g1", enabled: null, auto_master: false } }),
    "g1・自動控制關");
  assert.equal(
    fmtOpDetail({ op: "group_set", detail: { group_id: "g1", enabled: true, auto_master: null } }),
    "g1・啟用");
  // 摘要：門檻（有名稱解析、無名稱退 id）
  assert.equal(
    fmtOpDetail({ op: "thresholds_save", detail: { count: 14 } }),
    "14 筆門檻");
  assert.equal(
    fmtOpDetail({ op: "thresholds_set_value", detail: { threshold_id: "t1", value: 25000 } },
      [{ id: "t1", name: "展開門檻" }]),
    "展開門檻 → 25000");
  assert.equal(
    fmtOpDetail({ op: "thresholds_set_value", detail: { threshold_id: "t9", value: 5 } }, []),
    "t9 → 5");
  // 摘要：共用需求／實測／備份
  assert.equal(
    fmtOpDetail({ op: "demand_rearm", detail: { target: "switch.pump", armed: true } }),
    "switch.pump・武裝");
  assert.equal(
    fmtOpDetail({ op: "demand_rearm", detail: { target: "switch.pump", armed: false } }),
    "switch.pump・解除武裝");
  assert.equal(fmtOpDetail({ op: "rule_test_fire", detail: { rule_id: "r1" } }), "r1");
  assert.equal(
    fmtOpDetail({ op: "backup_now", detail: { written: true, kept: 5 } }),
    "已寫入（保留 5）");
  assert.equal(
    fmtOpDetail({ op: "backup_now", detail: { written: false, reason: "degraded" } }),
    "跳過（降級）");
  // 空 detail 與未知操作（k=v 有界退回）
  assert.equal(fmtOpDetail({ op: "storage_reset", detail: {} }), "");
  assert.equal(fmtOpDetail({ op: "future_op", detail: { a: 1 } }), "a=1");
  assert.equal(fmtOpDetail(null), "");
});
// ------------------------------------------------- records search (v0.26.0)

test("fmtClock: HH:MM:SS local part, em-dash for missing ts", () => {
  // Build the expectation with the same Date logic so the test is TZ-proof.
  const ts = Math.floor(new Date(2026, 11, 26, 14, 32, 9).getTime() / 1000);
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  assert.equal(fmtClock(ts), `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
  assert.equal(fmtClock(0), "\u2014");
  assert.equal(fmtClock(null), "\u2014");
});

test("recordHaystack: covers displayed fields + raw ids, lowercased", () => {
  const thn = { th1: "\u5c55\u958b\u9580\u6abb" };
  const rec = {
    ts: 1766797929,
    group: "\u4e0b\u6372\u63da",
    rule: "\u5317\u98a8\u95dc\u9589",
    rule_id: "r-north-close",
    lane: "control",
    edge: true,
    repeat_count: 3,
    conditions: [
      { kind: "compare", sensor: "sensor.wind_dir", op: "eq", target: { threshold_id: "th1" }, current: 5, matched: true },
      { kind: "state", sensor: "sensor.rain_state", op: "eq", value: "\u6c92\u4e0b\u96e8", current: "\u6c92\u4e0b\u96e8", matched: true },
    ],
    actions: [
      { kind: "cover_close", target: "cover.xia_juan_yang_bei_1", status: "executed", feedback: "confirmed" },
      { kind: "fire_event", event_type: "uninus_test", status: "record-only", detail: "D5 off" },
    ],
  };
  const hay = recordHaystack(rec, thn);
  // Displayed zh-Hant fields
  assert.ok(hay.includes("\u4e0b\u6372\u63da"));          // group
  assert.ok(hay.includes("\u5317\u98a8\u95dc\u9589"));  // rule name
  assert.ok(hay.includes("\u63a7\u5236"));                // lane label
  assert.ok(hay.includes("\u908a\u7de3"));                // edge badge
  assert.ok(hay.includes("\u547d\u4e2d"));                // verdict badge
  assert.ok(hay.includes(thn.th1));                              // threshold name present
  assert.ok(hay.includes("\u5df2\u57f7\u884c"));                 // STATUS_LABELS.executed
  // Raw machine tokens
  assert.ok(hay.includes("r-north-close"));
  assert.ok(hay.includes("sensor.wind_dir"));
  assert.ok(hay.includes("th1"));
  assert.ok(hay.includes("cover.xia_juan_yang_bei_1"));
  assert.ok(hay.includes("uninus_test"));
  assert.ok(hay.includes("executed"));
  assert.ok(hay.includes("record-only"));
  assert.ok(hay.includes("d5 off"));
  // Date/time strings + repeat count
  assert.ok(hay.includes(fmtDate(rec.ts)));
  assert.ok(hay.includes(fmtDate(rec.ts, true)));
  assert.ok(hay.includes(fmtClock(rec.ts)));
  assert.ok(hay.includes("\u00d73"));
  // Lowercased overall
  assert.equal(hay, hay.toLowerCase());
});

test("recordHaystack: cutoff + cooldown rows carry their badge lines", () => {
  const cut = { ts: 1766797929, group: "g", rule: "r", cutoff: { elapsed: 700, limit: 600, exceeded_by: 100 } };
  const h1 = recordHaystack(cut, null);
  assert.ok(h1.includes("\u622a\u6b62"));                       // cutoff badge
  assert.ok(h1.includes(fmtCutoff(cut.cutoff)));                  // cutoff detail line
  const cd = { ts: 1766797929, group: "g", rule: "r", cooldown_skipped: true };
  const h2 = recordHaystack(cd, null);
  assert.ok(h2.includes("cooldown \u8df3\u904e"));              // cooldown badge
  assert.ok(!h2.includes("\u547d\u4e2d"));                      // not the hit badge
});

test("recordKind: cutoff structural first, engine record_kind, legacy fallback", () => {
  assert.equal(recordKind({ cutoff: { elapsed: 700, limit: 600, exceeded_by: 100 } }), "cutoff");
  assert.equal(recordKind({ record_kind: "reassert" }), "reassert");
  assert.equal(recordKind({ record_kind: "gated" }), "gated");
  assert.equal(recordKind({ record_kind: "cooldown_skip" }), "cooldown_skip");
  assert.equal(recordKind({ cutoff: { elapsed: 1 }, record_kind: "reassert" }), "cutoff");
  assert.equal(recordKind({ cooldown_skipped: true }), "cooldown_skip");
  assert.equal(recordKind({}), "fire");
  assert.equal(recordKind(null), "fire");
});

test("recordHaystack + recordMatchesQuery: 補觸發／僅記錄 category tokens", () => {
  const base = { ts: 1766797929, group: "上捲揚", rule: "開啟上捲揚(3區)" };
  const re = { ...base, record_kind: "reassert" };
  const gt = { ...base, record_kind: "gated" };
  const plain = { ...base, record_kind: "fire" };
  assert.ok(recordHaystack(re, null).includes("補觸發"));
  assert.ok(recordHaystack(gt, null).includes("僅記錄"));
  assert.ok(!recordHaystack(plain, null).includes("補觸發"));
  assert.ok(!recordHaystack(plain, null).includes("僅記錄"));
  assert.ok(recordMatchesQuery(re, "補觸發", null));
  assert.ok(!recordMatchesQuery(plain, "補觸發", null));
  assert.ok(recordMatchesQuery(gt, "僅記錄", null));
  assert.ok(!recordMatchesQuery(re, "僅記錄", null));
});

test("recordHaystack: null-safe on missing fields", () => {
  assert.doesNotThrow(() => recordHaystack(null, null));
  assert.doesNotThrow(() => recordHaystack({}, null));
  assert.doesNotThrow(() => recordHaystack({ conditions: [null], actions: [null] }, null));
  assert.doesNotThrow(() => recordMatchesQuery(null, "x", null));
});

test("recordMatchesQuery: empty query matches all; substring is case-insensitive", () => {
  const rec = { ts: 1766797929, group: "\u4e0b\u6372\u63da", rule: "R", conditions: [], actions: [] };
  assert.ok(recordMatchesQuery(rec, "", null));
  assert.ok(recordMatchesQuery(rec, "   ", null));
  assert.ok(recordMatchesQuery(rec, null, null));
  assert.ok(recordMatchesQuery(rec, "\u4e0b\u6372\u63da", null));   // zh-Hant substring
  assert.ok(recordMatchesQuery(rec, "r", null));                       // case-insensitive latin
  assert.ok(!recordMatchesQuery(rec, "\u4e0a\u6372\u63da", null));  // no false hit
});

test("recordMatchesQuery: threshold NAME resolves, raw id also matches", () => {
  const thn = { th1: "\u9ad8\u6eab\u9580\u6abb" };
  const rec = {
    ts: 1, group: "g", rule: "r",
    conditions: [{ kind: "compare", sensor: "sensor.t", op: "gt", target: { threshold_id: "th1" }, current: 30, matched: true }],
    actions: [],
  };
  assert.ok(recordMatchesQuery(rec, "\u9ad8\u6eab\u9580\u6abb", thn)); // displayed name
  assert.ok(recordMatchesQuery(rec, "th1", thn));                          // raw id fallback
  assert.ok(recordMatchesQuery(rec, "30", thn));                           // current value
});

// ------------------------------------------------- records pagination (v0.28.0)
test("paginateList: slices pages, clamps out-of-range pages, computes offsets", () => {
  const list = Array.from({ length: 45 }, (_, i) => ({ id: i }));
  // 45 items @ 20/page → 3 pages
  let pg = paginateList(list, 1, 20);
  assert.equal(pg.pageCount, 3);
  assert.equal(pg.items.length, 20);
  assert.equal(pg.offset, 0);
  assert.equal(pg.items[0].id, 0);
  pg = paginateList(list, 2, 20);
  assert.equal(pg.items.length, 20);
  assert.equal(pg.offset, 20);
  assert.equal(pg.items[0].id, 20);
  pg = paginateList(list, 3, 20);
  assert.equal(pg.items.length, 5); // partial last page
  assert.equal(pg.offset, 40);
  assert.equal(pg.items[pg.items.length - 1].id, 44);
  // Clamping: page 99 → last page; page 0 / negative / NaN → page 1
  assert.equal(paginateList(list, 99, 20).page, 3);
  assert.equal(paginateList(list, 99, 20).items[0].id, 40);
  assert.equal(paginateList(list, 0, 20).page, 1);
  assert.equal(paginateList(list, -3, 20).page, 1);
  assert.equal(paginateList(list, NaN, 20).page, 1);
  assert.equal(paginateList(list, "2", 20).page, 2); // numeric string coerces
  // Exact multiples: 40 items @ 20 → exactly 2 pages, no empty third page
  const exact = Array.from({ length: 40 }, (_, i) => i);
  assert.equal(paginateList(exact, 2, 20).pageCount, 2);
  assert.equal(paginateList(exact, 2, 20).items.length, 20);
});

test("paginateList: empty list and invalid page size", () => {
  // Empty list → 0 pages, empty items, page stays 1 (card hides the pager)
  const empty = paginateList([], 1, 20);
  assert.equal(empty.pageCount, 0);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.page, 1);
  // Non-array input is treated as empty, never throws
  assert.equal(paginateList(null, 1, 20).pageCount, 0);
  // Page size not in REC_PAGE_SIZES falls back to the default (20)
  const list = Array.from({ length: 45 }, (_, i) => i);
  assert.equal(paginateList(list, 1, 7).size, REC_PAGE_DEFAULT);
  assert.equal(paginateList(list, 1, 7).items.length, REC_PAGE_DEFAULT);
  assert.equal(paginateList(list, 1, null).size, REC_PAGE_DEFAULT);
  assert.equal(paginateList(list, 1, "abc").size, REC_PAGE_DEFAULT);
  // A valid non-default size is honored
  assert.equal(paginateList(list, 1, 50).size, 50);
  assert.equal(paginateList(list, 1, 50).pageCount, 1);
  assert.equal(paginateList(list, 2, 50).pageCount, 1);
  assert.equal(paginateList(list, 2, 50).page, 1); // out-of-range page clamps…
  assert.equal(paginateList(list, 2, 50).items.length, 45); // …and yields page 1's items
});

test("recPageSizeFromSaved: validates stored preference against REC_PAGE_SIZES", () => {
  assert.equal(recPageSizeFromSaved("20"), 20);
  assert.equal(recPageSizeFromSaved("50"), 50);
  assert.equal(recPageSizeFromSaved("100"), 100);
  assert.equal(recPageSizeFromSaved(50), 50); // numeric (not string) input
  // Invalid / missing / legacy values fall back to the default
  assert.equal(recPageSizeFromSaved(null), REC_PAGE_DEFAULT);
  assert.equal(recPageSizeFromSaved(undefined), REC_PAGE_DEFAULT);
  assert.equal(recPageSizeFromSaved(""), REC_PAGE_DEFAULT);
  assert.equal(recPageSizeFromSaved("7"), REC_PAGE_DEFAULT);
  assert.equal(recPageSizeFromSaved("abc"), REC_PAGE_DEFAULT);
  assert.equal(recPageSizeFromSaved("-20"), REC_PAGE_DEFAULT);
  // The offered sizes are exactly the accepted set
  assert.deepEqual(REC_PAGE_SIZES, [20, 50, 100]);
  REC_PAGE_SIZES.forEach((s) => assert.equal(recPageSizeFromSaved(String(s)), s));
});
