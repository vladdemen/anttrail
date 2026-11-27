// Прогресс игрока на устройстве: какой уровень следующий, сколько сахаринок, что уже показано.
import { CONCEPT } from './variant.js';
const KEY = CONCEPT ? 'anttrail.concept.v1' : 'anttrail.v1';
const base = { level: 0, sugar: 0, built: 0, stars: {}, seen: {} };

export const progress = (() => {
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...base };
  }
})();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    /* приватный режим: играем без сохранения */
  }
}

// Показать что-то один раз (обучение, «новая фишка»).
export function firstTime(key) {
  if (progress.seen[key]) return false;
  progress.seen[key] = true;
  save();
  return true;
}
