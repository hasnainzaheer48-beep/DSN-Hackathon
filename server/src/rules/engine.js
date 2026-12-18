import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RULES_PATH = path.join(__dirname, 'rules.json');

export const DEFAULT_RULES = JSON.parse(fs.readFileSync(DEFAULT_RULES_PATH, 'utf8'));

const LEVEL_PRIORITY = {
  green: 0,
  yellow: 1,
  red: 2,
};

/**
 * Evaluates a single atomic predicate against the patient's answers map.
 * Missing or nullish answers safely evaluate to false so optional/unasked questions never crash scoring.
 */
export function evaluateCondition(condition, answers) {
  if (!answers || typeof answers !== 'object') return false;
  const { question_id: questionId, operator, value } = condition;
  if (!(questionId in answers)) return false;

  const actual = answers[questionId];
  if (actual === undefined || actual === null) return false;

  switch (operator) {
    case 'equals':
      return actual === value;
    case 'gte':
      return typeof actual === 'number' && typeof value === 'number' && actual >= value;
    case 'lte':
      return typeof actual === 'number' && typeof value === 'number' && actual <= value;
    case 'gt':
      return typeof actual === 'number' && typeof value === 'number' && actual > value;
    case 'lt':
      return typeof actual === 'number' && typeof value === 'number' && actual < value;
    default:
      throw new Error(`Unsupported rule operator: ${operator}`);
  }
}

/**
 * Evaluates a rule node supporting `all` (AND) and `any` (OR) combinators.
 */
export function evaluateRule(rule, answers) {
  const hasAll = Array.isArray(rule.all) && rule.all.length > 0;
  const hasAny = Array.isArray(rule.any) && rule.any.length > 0;

  if (!hasAll && !hasAny) return false;

  const allPass = hasAll ? rule.all.every((cond) => evaluateCondition(cond, answers)) : true;
  const anyPass = hasAny ? rule.any.some((cond) => evaluateCondition(cond, answers)) : true;

  return allPass && anyPass;
}

/**
 * Pure deterministic safety scoring function.
 * Evaluates every JSON rule against answers, collects triggered rules,
 * and returns the highest triggered risk level (red > yellow > green).
 */
export function evaluateCheckin(answers, rules = DEFAULT_RULES) {
  const triggeredRules = [];
  let highestLevel = 'green';

  for (const rule of rules) {
    if (evaluateRule(rule, answers)) {
      triggeredRules.push({
        id: rule.id,
        level: rule.level,
        description: rule.description,
      });

      if (LEVEL_PRIORITY[rule.level] > LEVEL_PRIORITY[highestLevel]) {
        highestLevel = rule.level;
      }
    }
  }

  return {
    risk_level: highestLevel,
    triggered_rules: triggeredRules,
  };
}
