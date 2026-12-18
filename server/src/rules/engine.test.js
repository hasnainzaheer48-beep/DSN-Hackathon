import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCheckin } from './engine.js';

describe('CareLoop Deterministic Rules Engine', () => {
  it('returns green when no symptoms or warning thresholds are triggered', () => {
    const result = evaluateCheckin({
      fever: false,
      wound_redness: false,
      pain_level: 2,
      vomiting: false,
    });
    assert.equal(result.risk_level, 'green');
    assert.deepEqual(result.triggered_rules, []);
  });

  it('returns yellow when a single moderate symptom is reported', () => {
    const result = evaluateCheckin({
      fever: true,
      wound_redness: false,
      pain_level: 3,
      vomiting: false,
    });
    assert.equal(result.risk_level, 'yellow');
    assert.equal(result.triggered_rules.length, 1);
    assert.equal(result.triggered_rules[0].id, 'moderate_fever');
  });

  it('returns red for a single severe symptom (chest pain or pain >= 8)', () => {
    const chestResult = evaluateCheckin({
      chest_pain: true,
      shortness_of_breath: false,
      pain_level: 2,
    });
    assert.equal(chestResult.risk_level, 'red');
    assert.ok(chestResult.triggered_rules.some((r) => r.id === 'severe_chest_pain'));

    const painResult = evaluateCheckin({
      fever: false,
      wound_redness: false,
      pain_level: 8,
    });
    assert.equal(painResult.risk_level, 'red');
    assert.ok(painResult.triggered_rules.some((r) => r.id === 'severe_pain_scale'));

    const breathResult = evaluateCheckin({
      breathlessness: true,
    });
    assert.equal(breathResult.risk_level, 'red');
    assert.ok(breathResult.triggered_rules.some((r) => r.id === 'severe_shortness_of_breath'));
  });

  it('returns red for combined moderate symptoms such as fever + wound_redness', () => {
    const result = evaluateCheckin({
      fever: true,
      wound_redness: true,
      pain_level: 3,
      vomiting: false,
    });
    assert.equal(result.risk_level, 'red');
    assert.ok(result.triggered_rules.some((r) => r.id === 'fever_and_wound_redness'));
  });

  it('handles missing or nullish answers safely without crashing', () => {
    const emptyResult = evaluateCheckin({});
    assert.equal(emptyResult.risk_level, 'green');
    assert.deepEqual(emptyResult.triggered_rules, []);

    const partialResult = evaluateCheckin({
      fever: null,
      pain_level: undefined,
    });
    assert.equal(partialResult.risk_level, 'green');
    assert.deepEqual(partialResult.triggered_rules, []);
  });

  it('ensures highest triggered risk level wins when both yellow and red rules match', () => {
    const result = evaluateCheckin({
      fever: true, // triggers moderate_fever (yellow)
      wound_redness: true, // triggers moderate_wound_redness (yellow) & fever_and_wound_redness (red)
      pain_level: 6, // triggers moderate_pain_scale (yellow) & combined red rules
    });
    assert.equal(result.risk_level, 'red');
    assert.ok(result.triggered_rules.some((r) => r.level === 'yellow'));
    assert.ok(result.triggered_rules.some((r) => r.level === 'red'));
  });

  it('supports custom JSON rules with any combinator and gt/lte operators', () => {
    const customRules = [
      {
        id: 'oxygen_or_temp_alert',
        level: 'red',
        description: 'Low oxygen saturation or high temperature',
        any: [
          { question_id: 'spo2', operator: 'lte', value: 92 },
          { question_id: 'temp_c', operator: 'gt', value: 38.5 },
        ],
      },
    ];

    assert.equal(evaluateCheckin({ spo2: 95, temp_c: 37.0 }, customRules).risk_level, 'green');
    assert.equal(evaluateCheckin({ spo2: 92, temp_c: 37.0 }, customRules).risk_level, 'red');
    assert.equal(evaluateCheckin({ spo2: 98, temp_c: 38.6 }, customRules).risk_level, 'red');
  });
});
