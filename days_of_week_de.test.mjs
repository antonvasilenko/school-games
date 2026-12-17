import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = import.meta.dirname;
const html = fs.readFileSync(path.join(ROOT, 'days_of_week_de.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// 1. Static safety & accessibility checks
assert.doesNotMatch(html, /cdn\.tailwindcss\.com/, 'Tailwind Play CDN should be removed');
assert.match(html, /matter\.min\.js"[^>]+integrity="sha384-/, 'Matter.js needs SRI hash');
assert.match(html, /gsap\.min\.js"[^>]+integrity="sha384-/, 'GSAP needs SRI hash');
assert.doesNotMatch(html, /user-scalable=no/, 'Viewport must allow pinch-to-zoom');
assert.match(html, /id="replayBtn"[\s\S]*?disabled/, '#replayBtn must start disabled');
assert.match(indexHtml, /href="\.\/days_of_week_de\.html"/, 'index.html must link to days_of_week_de.html');

// 2. Load inline script in an isolated VM context without triggering DOMContentLoaded
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, 'Inline game script missing');

const sandbox = { window: { addEventListener() {} } };
vm.runInNewContext(match[1], sandbox);
const rules = sandbox.window.WochentageRules;
assert.ok(rules, 'WochentageRules must be exposed on window');

// 3. Wrap-around neighbor checks (Sunday <-> Monday)
assert.equal(rules.getBeforeIndex(0), 6, 'Day before Montag is Sonntag');
assert.equal(rules.getAfterIndex(6), 0, 'Day after Sonntag is Montag');
assert.equal(rules.getBeforeIndex(3), 2);
assert.equal(rules.getAfterIndex(3), 4);

// 4. Card placement rules across sequence, neighbors, and listen modes
const montag = { index: 0, german: 'Montag' };
const dienstag = { index: 1, german: 'Dienstag' };
const slotTag1 = { expectedDayIndex: 0, label: 'TAG 1' };
const slotTag2 = { expectedDayIndex: 1, label: 'TAG 2' };

assert.equal(rules.evaluateCardPlacement('sequence', montag, slotTag1, 0).isCorrect, true);
assert.equal(rules.evaluateCardPlacement('sequence', dienstag, slotTag1, 0).isCorrect, false);

assert.equal(rules.evaluateCardPlacement('neighbors', montag, { expectedDayIndex: 0, label: 'DAVOR' }, 0).isCorrect, true);

assert.equal(rules.evaluateCardPlacement('listen', montag, slotTag1, 0).isCorrect, true);
const wrongDay = rules.evaluateCardPlacement('listen', dienstag, slotTag2, 0);
assert.equal(wrongDay.isCorrect, false);
assert.equal(wrongDay.pulseVoice, true);
const wrongSlot = rules.evaluateCardPlacement('listen', montag, slotTag2, 0);
assert.equal(wrongSlot.isCorrect, false);
assert.equal(wrongSlot.pulseVoice, false);

// 5. School diary click rules
const solved = [true, false, false, false, false];
assert.equal(rules.evaluateDiaryClick({ isDay: true, dayIndex: 0 }, solved, 1).outcome, 'already_solved');
assert.equal(rules.evaluateDiaryClick({ isDay: true, dayIndex: 1 }, solved, 1).outcome, 'correct');
assert.equal(rules.evaluateDiaryClick({ isDay: true, dayIndex: 2 }, solved, 1).outcome, 'wrong');
const notizen = rules.evaluateDiaryClick({ isDay: false, dayIndex: 5 }, solved, 1);
assert.equal(notizen.outcome, 'wrong');
assert.match(notizen.wrongToast, /Notizen/);

// 6. 3-heart life loss & Game Over floor
assert.deepEqual({ ...rules.applyLifeLoss(3) }, { lives: 2, isGameOver: false });
assert.deepEqual({ ...rules.applyLifeLoss(1) }, { lives: 0, isGameOver: true });
assert.deepEqual({ ...rules.applyLifeLoss(0) }, { lives: 0, isGameOver: true });

console.log('days_of_week_de.html checks passed');
