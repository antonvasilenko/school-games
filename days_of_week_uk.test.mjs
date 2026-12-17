import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = import.meta.dirname;
const html = fs.readFileSync(path.join(ROOT, 'days_of_week_uk.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// 1. Ukrainian locale, Cyrillic font, safety & index link checks
assert.match(html, /<html lang="uk">/, 'HTML lang must be uk');
assert.match(html, /'uk-UA'/, 'Speech fallback lang must be uk-UA');
assert.doesNotMatch(html, /'de-DE'|'de-/, 'No German speech locale should remain');
assert.doesNotMatch(html, /Fredoka/, 'Must use Cyrillic-capable font instead of Fredoka');
assert.match(html, /Понеділок[\s\S]*Вівторок[\s\S]*Середа[\s\S]*Четвер[\s\S]*П\\'ятниця[\s\S]*Субота[\s\S]*Неділя/);
assert.match(indexHtml, /href="\.\/days_of_week_uk\.html"/, 'index.html must link to days_of_week_uk.html');

// 2. Load inline script and test Ukrainian rules
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, 'Inline game script missing');

const sandbox = { window: { addEventListener() {} } };
vm.runInNewContext(match[1], sandbox);
const rules = sandbox.window.WochentageRules;
assert.ok(rules, 'WochentageRules must be exposed on window');

assert.equal(rules.getBeforeIndex(0), 6);
assert.equal(rules.getAfterIndex(6), 0);

const ponedilok = { index: 0, german: 'Понеділок' };
const vivtorok = { index: 1, german: 'Вівторок' };
assert.equal(rules.evaluateCardPlacement('sequence', ponedilok, { expectedDayIndex: 0, label: 'ДЕНЬ 1' }, 0).isCorrect, true);
const wrong = rules.evaluateCardPlacement('sequence', vivtorok, { expectedDayIndex: 0, label: 'ДЕНЬ 1' }, 0);
assert.equal(wrong.isCorrect, false);
assert.match(wrong.wrongToast, /Вівторок/);

const notatky = rules.evaluateDiaryClick({ isDay: false, dayIndex: 5 }, [false, false, false, false, false], 0);
assert.equal(notatky.outcome, 'wrong');
assert.match(notatky.wrongToast, /нотаток/);

console.log('days_of_week_uk.html checks passed');
