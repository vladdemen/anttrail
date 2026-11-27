// Всплывающие окна, муравей-подсказчик и рука-указка. Чистый DOM поверх игры.

export const ICONS = {
  sugar:
    '<svg viewBox="0 0 64 64"><path d="M32 6 56 18v28L32 58 8 46V18z" fill="#fff6e0" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/><path d="M8 18l24 12 24-12M32 30v28" fill="none" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/><path d="M12 22l18 9v21l-18-9z" fill="#ffd9a0"/><path d="M52 22l-18 9v21l18-9z" fill="#f0b870"/><path d="M15 17l17-8 9 4.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
  magnet:
    '<svg viewBox="0 0 64 64"><path d="M14 8v24a18 18 0 0036 0V8H37v24a5 5 0 01-10 0V8z" fill="#e8344a" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/><path d="M14 8h13v9H14zM37 8h13v9H37z" fill="#f4efe6" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/></svg>',
  turbo: '<svg viewBox="0 0 64 64"><path d="M36 4 12 36h16l-4 24 28-34H34z" fill="#ffd23f" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/></svg>',
  rush: '<svg viewBox="0 0 64 64"><path d="M8 22h22M4 32h22M10 42h18" stroke="#3b2414" stroke-width="5" stroke-linecap="round"/><circle cx="44" cy="32" r="14" fill="#ffd23f" stroke="#3b2414" stroke-width="4"/><path d="M44 24v9l6 4" fill="none" stroke="#3b2414" stroke-width="4" stroke-linecap="round"/></svg>',
  slots: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="36" rx="24" ry="18" fill="#c98a45" stroke="#3b2414" stroke-width="4"/><ellipse cx="32" cy="36" rx="13" ry="9" fill="#5a3418"/></svg>',
};

let open = null;

// Окно: иконка над карточкой с лучами, заголовок, текст, кнопки. Возвращает обещание с выбранной кнопкой.
export function popup({ icon, ribbon, title, text, html = '', buttons = [{ label: 'Дальше', value: 'ok' }], kind = '' }) {
  if (open) open.remove();
  const wrap = document.createElement('div');
  wrap.className = `pop ${kind}`;
  wrap.innerHTML = `
    <div class="pop-card" role="dialog" aria-modal="true">
      ${icon ? `<div class="pop-icon"><i class="pop-rays"></i>${ICONS[icon] || icon}</div>` : ''}
      ${ribbon ? `<div class="pop-ribbon">${ribbon}</div>` : ''}
      ${title ? `<h2 class="pop-title">${title}</h2>` : ''}
      ${text ? `<p class="pop-text">${text}</p>` : ''}
      ${html}
      <div class="pop-btns"></div>
    </div>`;
  const box = wrap.querySelector('.pop-btns');
  document.body.appendChild(wrap);
  open = wrap;
  return new Promise((resolve) => {
    buttons.forEach((b, i) => {
      const el = document.createElement('button');
      el.className = i === 0 ? 'btn' : 'btn-link';
      el.textContent = b.label;
      el.addEventListener('click', () => {
        wrap.classList.add('out');
        setTimeout(() => wrap.remove(), 160);
        if (open === wrap) open = null;
        resolve(b.value);
      });
      box.appendChild(el);
      if (i === 0) setTimeout(() => el.focus(), 50);
    });
  });
}

export const popupOpen = () => !!open;

// Муравей-подсказчик: круглый портрет и облачко с текстом.
const coachEl = document.createElement('div');
coachEl.className = 'coach';
coachEl.hidden = true;
coachEl.innerHTML = '<div class="coach-face"><img alt="" /></div><div class="coach-bubble"></div>';
document.body.appendChild(coachEl);
let coachTimer = 0;
let coachKey = '';

export function setCoachFace(src) {
  coachEl.querySelector('img').src = src;
}

// sec = 0 - висит, пока не снимут. Повтор того же текста не перезапускает появление.
export function coach(text, sec = 0) {
  coachEl.querySelector('.coach-bubble').innerHTML = text;
  if (coachKey !== text || coachEl.hidden) {
    coachEl.hidden = false;
    coachEl.classList.remove('in');
    void coachEl.offsetWidth;
    coachEl.classList.add('in');
  }
  coachKey = text;
  coachTimer = sec;
}
export function hideCoach() {
  coachEl.hidden = true;
  coachKey = '';
  coachTimer = 0;
}
export const coachShown = () => !coachEl.hidden;
export function updateCoach(dt) {
  if (coachTimer > 0) {
    coachTimer -= dt;
    if (coachTimer <= 0) hideCoach();
  }
}

// Рука-указка над тем, что надо нажать.
const handEl = document.createElement('div');
handEl.className = 'tap-hand';
handEl.hidden = true;
handEl.innerHTML =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M24 30V10a5 5 0 0110 0v16l13 3a7 7 0 015 8l-3 15a8 8 0 01-8 7H29a8 8 0 01-6-3L12 42a5 5 0 017-7l5 5z" fill="#fff6e8" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/><path d="M34 30v8M41 31v7" stroke="#3b2414" stroke-width="3" stroke-linecap="round"/></svg>';
document.body.appendChild(handEl);
export function hand(x, y) {
  if (x === null) {
    handEl.hidden = true;
    return;
  }
  handEl.hidden = false;
  handEl.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
}
