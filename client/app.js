/* ── Навигация ── */
function showScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-' + name).classList.add('active');
}
function showMessage(text, type) {
    const el = document.getElementById('auth-message');
    el.textContent = text;
    el.className = 'message ' + type;
}

/* ── Вкладки вход/регистрация ── */
document.getElementById('tab-login').onclick = () => switchTab('login');
document.getElementById('tab-register').onclick = () => switchTab('register');
function switchTab(name) {
    document.getElementById('tab-login').classList.toggle('active', name === 'login');
    document.getElementById('tab-register').classList.toggle('active', name === 'register');
    document.getElementById('form-login').hidden = name !== 'login';
    document.getElementById('form-register').hidden = name !== 'register';
    showMessage('', '');
}

/* ── Уровни: реплики согласованы с позицией на карте ── */
const LEVELS = [
    {
        pairs: 2, cols: 2, time: 20,
        enter: {
            kevin: [40, 54], bandits: [30, 74],
            kevinText: 'Кевин нальёт воду перед крыльцом — во дворе станет скользко.',
            banditsText: 'Грабители идут по дороге к дому.'
        },
        win: { kevin: [40, 54], bandits: [40, 62] }
    },
    {
        pairs: 3, cols: 3, time: 25,
        enter: {
            kevin: [78, 45], bandits: [24, 57],
            kevinText: 'Кевин запирает входную дверь на ключ.',
            banditsText: 'Грабители подскользнулись на льду во дворе!'
        },
        win: { kevin: [78, 45], bandits: [48, 50] }
    },
    {
        pairs: 4, cols: 4, time: 30,
        enter: {
            kevin: [60, 48], bandits: [52, 48],
            kevinText: 'Кевин рассыпает игрушки под окном.',
            banditsText: 'Грабители не могут войти через запертую дверь.'
        },
        win: { kevin: [62, 50], bandits: [46, 60] }
    },
    {
        pairs: 6, cols: 4, time: 40,
        enter: {
            kevin: [62, 14], bandits: [46, 60],
            kevinText: 'Кевин уже на кухне — готовит ловушку.',
            banditsText: 'Грабители лезут через окно.'
        },
        win: { kevin: [62, 14], bandits: [56, 46] }
    },
    {
        pairs: 8, cols: 4, time: 50,
        enter: {
            kevin: [62, 14], bandits: [56, 46],
            kevinText: 'Кевин готовит вентилятор с перьями и тарантула.',
            banditsText: 'Грабители пробираются через рассыпанные игрушки.'
        },
        win: { kevin: [64, 16], bandits: [64, 32] }
    },
    {
        pairs: 10, cols: 5, time: 60,
        enter: {
            kevin: [62, 14], bandits: [64, 32],
            kevinText: 'Кевин тащит ёлку к двери спальни и прячется под кроватью.',
            banditsText: 'Грабители пробираются через гостиную.'
        },
        win: { kevin: [88, 13], bandits: [72, 15] }
    },
];
const EMOJI = ['❄️', '🎁', '🍊', '🍬', '🔔', '⭐', '🧦', '🕯️', '🎩', '🍪'];

/* ── Состояние игры ── */
let currentLevel = 1;
let timerId = null;
let secondsLeft = 0;
let levelStartTime = 0;
let levelStarted = false;

/* ── Показываем только скачанные фото персонажей ── */
['kevin', 'bandit'].forEach(name => {
    const probe = new Image();
    probe.onload = () =>
        document.querySelectorAll(`image[href="img/${name}.png"]`)
            .forEach(el => el.style.opacity = 1);
    probe.onerror = () =>
        document.querySelectorAll(`image[href="img/${name}.png"]`)
            .forEach(el => el.style.opacity = 0);
    probe.src = 'img/' + name + '.png';
});

/* ── Декорации карты: лёд и ёлка ── */
function updateMapState(level, phase) {
    const ice = document.getElementById('ice-rink');
    ice.style.opacity = (level > 1 || (level === 1 && phase === 'win')) ? 1 : 0;
    // Ёлка едет к двери спальни только ПОСЛЕ победы на 6-м уровне:
    // на входе она ещё стоит на кухне рядом с Кевином
    const tree = document.getElementById('xmas-tree');
    const treeAtDoor = level === 6 && phase === 'win';
    tree.setAttribute('transform', treeAtDoor ? 'translate(10.9, 4.5)' : 'translate(0,0)');
}

/* ── Вход в игру: сначала правила ── */
async function enterGame() {
    showScreen('rules');
    try {
        const progress = await api.request('/progress', { auth: true });
        currentLevel = Math.min(progress.currentLevel || 1, 6);
    } catch (e) { currentLevel = 1; }
    document.getElementById('btn-profile').textContent = 'К';
}
document.getElementById('btn-start-game').onclick = () => {
    showScreen('game');
    prepareLevel(currentLevel);
};

/* ── Подготовка уровня: две реплики, таймер не идёт ── */
function prepareLevel(n) {
    currentLevel = n;
    const level = LEVELS[n - 1];
    stopTimer();
    levelStarted = false;
    document.getElementById('btn-next').hidden = true;
    document.getElementById('timer').textContent = '— с';
    document.getElementById('timer').classList.remove('warn');
    document.getElementById('memory-grid').hidden = true;
    renderLevels(n);
    moveMarkers(level.enter);
    updateMapState(n, 'enter');
    showStory(level.enter);
}

/* ── Старт уровня: по клику на уровень ── */
function startLevel(n) {
    currentLevel = n;
    const level = LEVELS[n - 1];
    stopTimer();
    levelStarted = true;
    secondsLeft = level.time;
    levelStartTime = Date.now();
    document.getElementById('memory-grid').hidden = false;
    document.getElementById('btn-next').hidden = true;
    renderTimer();
    buildMemory(level.pairs, level.cols);
    timerId = setInterval(tick, 1000);
}

function tick() {
    secondsLeft--;
    renderTimer();
    if (secondsLeft <= 0) { stopTimer(); showScreen('defeat'); }
}
function renderTimer() {
    const el = document.getElementById('timer');
    el.textContent = secondsLeft + ' с';
    el.classList.toggle('warn', secondsLeft <= 10);
}
function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

/* ── Мемори ── */
function buildMemory(pairs, cols) {
    const grid = document.getElementById('memory-grid');
    grid.innerHTML = '';
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    const chosen = EMOJI.slice(0, pairs);
    const deck = [...chosen, ...chosen].sort(() => Math.random() - 0.5);
    let first = null, lock = false, matchedCount = 0;

    deck.forEach(emoji => {
        const card = document.createElement('div');
        card.className = 'card';
        card.dataset.emoji = emoji;
        card.onclick = () => {
            if (lock || card.classList.contains('open') || card.classList.contains('matched')) return;
            card.classList.add('open');
            card.textContent = emoji;
            if (!first) { first = card; return; }
            if (first.dataset.emoji === emoji) {
                first.classList.add('matched');
                card.classList.add('matched');
                first = null;
                matchedCount++;
                if (matchedCount === pairs) winLevel();
            } else {
                lock = true;
                const f = first;
                setTimeout(() => {
                    f.classList.remove('open'); f.textContent = '';
                    card.classList.remove('open'); card.textContent = '';
                    lock = false;
                }, 700);
                first = null;
            }
        };
        grid.appendChild(card);
    });
}

/* ── Победа: маркеры двигаются, реплики не меняются ── */
async function winLevel() {
    stopTimer();
    const level = LEVELS[currentLevel - 1];
    const timeMs = Date.now() - levelStartTime;
    moveMarkers(level.win);
    updateMapState(currentLevel, 'win');
    document.getElementById('btn-next').hidden = false;
    try {
        await api.request('/progress', {
            method: 'PUT', auth: true, body: { level: currentLevel, timeMs },
        });
    } catch (e) { console.error(e); }
}

document.getElementById('btn-next').onclick = () => {
    document.getElementById('btn-next').hidden = true;
    if (currentLevel < 6) prepareLevel(currentLevel + 1);
    else showScreen('final');
};

/* ── Карта, уровни, события ── */
function moveMarkers(pos) {
    document.getElementById('marker-kevin').setAttribute('transform', `translate(${pos.kevin[0]}, ${pos.kevin[1]})`);
    document.getElementById('marker-bandits').setAttribute('transform', `translate(${pos.bandits[0]}, ${pos.bandits[1]})`);
}
function showStory(story) {
    document.getElementById('story-kevin').textContent = story.kevinText;
    document.getElementById('story-bandits').textContent = story.banditsText;
}
function renderLevels(current) {
    const list = document.getElementById('levels');
    list.innerHTML = '';
    for (let i = 1; i <= 6; i++) {
        const li = document.createElement('li');
        li.innerHTML = `Уровень ${i}<span class="lv-sub">${LEVELS[i - 1].pairs} пар · ${LEVELS[i - 1].time} с</span>`;
        li.className = i < current ? 'done' : i === current ? 'current' : 'locked';
        if (i === current) {
            li.onclick = () => { if (!levelStarted) startLevel(i); };
        }
        list.appendChild(li);
    }
}

/* ── Рестарт игры ── */
document.querySelectorAll('.btn-restart').forEach(btn => {
    btn.onclick = async () => {
        try {
            await api.request('/game/reset', { method: 'POST', auth: true });
        } catch (e) { console.error(e); }
        currentLevel = 1;
        showScreen('game');
        prepareLevel(1);
    };
});

/* ── Кнопки экранов ── */
document.getElementById('btn-retry').onclick = () => {
    showScreen('game');
    prepareLevel(currentLevel);
};
document.getElementById('btn-to-game').onclick = () => {
    showScreen('game');
    prepareLevel(currentLevel);
};
document.getElementById('btn-defeat-menu').onclick = () => openProfile().catch(console.error);
document.getElementById('btn-final-profile').onclick = () => openProfile().catch(console.error);

document.getElementById('btn-profile').onclick = () => openProfile().catch(console.error);
async function openProfile() {
    stopTimer();
    showScreen('profile');
    const me = await api.request('/auth/me', { auth: true });
    document.getElementById('btn-profile').textContent = me.user.login[0].toUpperCase();
    document.getElementById('profile-avatar').textContent = me.user.login[0].toUpperCase();
    document.getElementById('profile-name').textContent = me.user.login;
    document.getElementById('profile-email').textContent = me.user.email;
    const progress = await api.request('/progress', { auth: true });
    currentLevel = Math.min(progress.currentLevel || 1, 6);
    const scores = progress.scores || [];
    const done = scores.length;
    const best = scores.length ? Math.min(...scores.map(s => s.best_time_ms)) : null;
    const attempts = scores.reduce((sum, s) => sum + s.attempts, 0);
    document.getElementById('profile-stats').innerHTML = `
<div class="stat"><div class="num">${done} / 6</div><div class="lbl">уровней пройдено</div></div>
<div class="stat"><div class="num">${best ? (best / 1000).toFixed(1) + ' с' : '—'}</div><div class="lbl">лучшее время</div></div>
<div class="stat"><div class="num">${attempts}</div><div class="lbl">всего попыток</div></div>`;
    const table = document.getElementById('my-scores');
    table.innerHTML = '<tr><th>Уровень</th><th>Лучшее время</th><th>Попытки</th></tr>' +
        (scores.length
            ? scores.map(s =>
                `<tr><td>${s.level}</td><td>${(s.best_time_ms / 1000).toFixed(1)} с</td><td>${s.attempts}</td></tr>`).join('')
            : '<tr><td colspan="3">Пока нет пройденных уровней</td></tr>');
    const sel = document.getElementById('lb-level');
    if (!sel.options.length) {
        for (let i = 1; i <= 6; i++) {
            const opt = document.createElement('option');
            opt.value = i; opt.textContent = 'Уровень ' + i;
            sel.appendChild(opt);
        }
        sel.onchange = loadLeaderboard;
    }
    loadLeaderboard();
}
async function loadLeaderboard() {
    const level = document.getElementById('lb-level').value;
    const data = await api.request('/leaderboard?level=' + level);
    const myLogin = document.getElementById('profile-name').textContent;
    document.getElementById('lb-table').innerHTML =
        '<tr><th>#</th><th>Игрок</th><th>Время</th></tr>' +
        (data.top.length
            ? data.top.map((r, i) => {
                const medal = i === 0 ? 'medal-1' : i === 1 ? 'medal-2' : i === 2 ? 'medal-3' : '';
                const place = i < 3 ? ['1', '2', '3'][i] : String(i + 1);
                const you = r.login === myLogin ? ' you' : '';
                return `<tr class="${medal}${you}"><td>${place}</td><td>${r.login}</td><td>${(r.best_time_ms / 1000).toFixed(1)} с</td></tr>`;
            }).join('')
            : '<tr><td colspan="3">Ещё никто не прошёл этот уровень</td></tr>');
}

/* ── Авторизация ── */
document.getElementById('form-register').onsubmit = async (e) => {
    e.preventDefault();
    try {
        await api.request('/auth/register', {
            method: 'POST',
            body: {
                login: document.getElementById('reg-login').value,
                email: document.getElementById('reg-email').value,
                password: document.getElementById('reg-password').value,
            },
        });
        showMessage('Регистрация успешна! Теперь войдите.', 'ok');
        switchTab('login');
    } catch (err) { showMessage(err.message, 'error'); }
};

document.getElementById('form-login').onsubmit = async (e) => {
    e.preventDefault();
    try {
        const data = await api.request('/auth/login', {
            method: 'POST',
            body: {
                login: document.getElementById('login-login').value,
                password: document.getElementById('login-password').value,
            },
        });
        api.saveTokens(data.accessToken, data.refreshToken);
        await enterGame();
    } catch (err) { showMessage(err.message, 'error'); }
};

document.getElementById('btn-logout').onclick = async () => {
    try {
        await api.request('/auth/logout', {
            method: 'POST',
            body: { refreshToken: localStorage.getItem('refreshToken') },
        });
    } catch (e) { /* выходим в любом случае */ }
    api.clearTokens();
    showScreen('auth');
};

/* ── Автовход ── */
if (localStorage.getItem('accessToken')) {
    enterGame().catch(() => showScreen('auth'));
}

/* ── Падающий снег поверх всего экрана ── */
const snowLayer = document.createElement('div');
snowLayer.id = 'snow-layer';
document.body.appendChild(snowLayer);
for (let i = 0; i < 40; i++) {
    const flake = document.createElement('span');
    flake.textContent = '•';
    flake.style.left = Math.random() * 100 + 'vw';
    flake.style.animationDuration = (7 + Math.random() * 10) + 's';
    flake.style.animationDelay = (-Math.random() * 12) + 's';
    flake.style.fontSize = (6 + Math.random() * 10) + 'px';
    flake.style.opacity = 0.25 + Math.random() * 0.5;
    snowLayer.appendChild(flake);
}
