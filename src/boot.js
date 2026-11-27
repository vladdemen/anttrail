// Вход по паролю, потом игра: ?concept - концепт v2 на готовом фоне, иначе основная игра.
// Пароль проверяется в браузере по хешу: от случайных гостей, не от того, кто откроет код.
const HASH = '32cdb619196200050ab0af581a10fb83cfc63b1a20f58d4bafb6313d55a3f0e9';
const KEY = 'anttrail.pass';

// Экран загрузки: игры сообщают о каждой картинке, полоска показывает, сколько готово.
const loader = {
  total: 0,
  done: 0,
  el: null,
  show() {
    const css = document.createElement('style');
    css.textContent = `
.boot{position:fixed;inset:0;z-index:90;display:grid;place-items:center;align-content:center;gap:16px;
  background:oklch(0.62 0.13 135);font-family:'Trebuchet MS',system-ui,sans-serif;color:oklch(0.97 0.03 90);
  transition:opacity .25s ease-out}
.boot b{font-size:22px;text-shadow:0 2px 0 oklch(0.24 0.045 50 / .5)}
.boot i{display:block;width:min(240px,70vw);height:14px;border-radius:9px;overflow:hidden;
  background:oklch(0.24 0.045 50 / .35);box-shadow:inset 0 2px 0 oklch(0.24 0.045 50 / .3)}
.boot i::after{content:'';display:block;height:100%;width:100%;border-radius:9px;background:oklch(0.86 0.17 88);
  transform:scaleX(var(--p,0.04));transform-origin:left;transition:transform .2s ease-out}
.boot span{font-size:15px;opacity:.85}
.boot.out{opacity:0}
@media (prefers-reduced-motion:reduce){.boot,.boot i::after{transition:none}}`;
    document.head.append(css);
    this.el = document.createElement('div');
    this.el.className = 'boot';
    this.el.setAttribute('role', 'status');
    this.el.innerHTML = '<b>Муравьиная тропа</b><i></i><span>Загрузка</span>';
    document.body.append(this.el);
    this.css = css;
  },
  draw() {
    if (!this.el) return;
    const p = this.total ? this.done / this.total : 0;
    this.el.style.setProperty('--p', Math.max(0.04, p));
    this.el.querySelector('span').textContent = this.total ? `Загрузка ${Math.round(p * 100)}%` : 'Загрузка';
  },
  add() {
    this.total++;
    this.draw();
  },
  tick() {
    this.done++;
    this.draw();
  },
  finish() {
    const el = this.el, css = this.css;
    if (!el) return;
    this.el = null;
    el.classList.add('out');
    setTimeout(() => (el.remove(), css.remove()), 260);
  },
};
window.__loader = loader;

function start() {
  loader.show();
  if (new URLSearchParams(location.search).has('concept')) import('./concept2.js');
  else import('./main.js');
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function gate() {
  const css = document.createElement('style');
  css.textContent = `
body>*:not(.gate){display:none!important}
.gate{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:24px;
  background:oklch(0.62 0.13 135);font-family:'Trebuchet MS',system-ui,sans-serif;color:oklch(0.24 0.045 50)}
.gate form{width:min(320px,100%);display:grid;gap:14px;padding:26px 22px;border-radius:22px;
  background:oklch(0.97 0.03 90);box-shadow:0 6px 0 oklch(0.24 0.045 50 / .35)}
.gate h1{margin:0;font-size:24px;text-align:center}
.gate p{margin:0;text-align:center;font-size:15px;opacity:.75}
.gate input{font:inherit;font-size:18px;padding:12px 14px;border-radius:14px;border:2px solid oklch(0.55 0.11 55);
  background:oklch(0.99 0.015 90);color:inherit;outline:none}
.gate input:focus{border-color:oklch(0.45 0.12 55)}
.gate button{font:inherit;font-size:18px;font-weight:700;padding:12px;border:0;border-radius:14px;cursor:pointer;
  background:oklch(0.74 0.2 136);color:oklch(0.99 0.015 90);box-shadow:0 4px 0 oklch(0.5 0.15 136);
  transition:transform .12s ease-out}
.gate button:active{transform:translateY(2px)}
.gate .err{color:oklch(0.55 0.2 28);min-height:1.2em;font-size:14px;opacity:1}
@media (prefers-reduced-motion:reduce){.gate button{transition:none}}`;
  document.head.append(css);
  const box = document.createElement('div');
  box.className = 'gate';
  box.innerHTML = `<form autocomplete="off">
    <h1>Муравьиная тропа</h1>
    <p>Игра пока закрыта. Введи пароль</p>
    <input type="password" aria-label="Пароль" autofocus>
    <button type="submit">Играть</button>
    <p class="err" role="alert"></p></form>`;
  document.body.append(box);
  const form = box.querySelector('form');
  const input = box.querySelector('input');
  const err = box.querySelector('.err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ((await sha256(input.value.trim().toLowerCase())) === HASH) {
      localStorage.setItem(KEY, HASH);
      box.remove();
      css.remove();
      start();
    } else {
      err.textContent = 'Не тот пароль';
      input.select();
    }
  });
}

if (localStorage.getItem(KEY) === HASH) start();
else gate();
