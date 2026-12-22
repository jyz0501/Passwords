const CORRECT_WEIGHT = 20250830;

let isRealTime = true;
let customDateTime = null;
let customUtcMs = null;
let currentTimezoneOffset = 8;

const WEIGHTS = generateWeightNumbers();

let realtimeCarousel = null;

function getNowWithTimezone() {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    return new Date(utc + currentTimezoneOffset * 3600000);
}

function getCurrentDateTime() {
    let date;

    if (isRealTime) {
        date = getNowWithTimezone();
    } else if (customDateTime) {
        date = customDateTime;
    } else {
        date = getNowWithTimezone();
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return {
        year,
        month,
        day,
        hours,
        minutes,
        seconds,
        dateStr: `${year}-${month}-${day}`,
        timeStr: `${hours}:${minutes}:${seconds}`,
        mmddhh: parseInt(`${month}${day}${hours}`)
    };
}

function generateWeightNumbers() {
    const weights = [];
    const startYear = 2023;
    const startMonth = 7;
    const endYear = 2026;
    const endMonth = 6;

    for (let year = startYear; year <= endYear; year++) {
        const startM = year === startYear ? startMonth : 1;
        const endM = year === endYear ? endMonth : 12;

        for (let month = startM; month <= endM; month++) {
            const weight = parseInt(`${year}${String(month).padStart(2, '0')}30`);
            weights.push(weight);
        }
    }

    return weights;
}

function calculatePassword(mmddhh, hours, weight) {
    const product = mmddhh * weight;
    const lastSix = parseInt(String(product).slice(-6));
    const password = lastSix - parseInt(hours);
    return `*#${String(password).padStart(6, '0')}#*`;
}

function formatWeightDate(weight) {
    return String(weight).slice(2, 8);
}

function copyText(text, onSuccess) {
    function fallback() {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
            document.execCommand('copy');
            if (onSuccess) onSuccess();
        } catch (err) {
            console.error('复制失败:', err);
        }
        document.body.removeChild(ta);
    }

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(onSuccess).catch(() => {
            fallback();
        });
    } else {
        fallback();
    }
}

/**
 * 单卡轮播：一次只显示一个密码，支持 ▲/▼ 按钮、键盘方向键与左右滑动切换
 */
function createPasswordCarousel(containerId, weights) {
    const container = document.getElementById(containerId);

    const list = weights.map((weight, index) => ({
        weight,
        index,
        isCorrect: weight === CORRECT_WEIGHT,
        dateLabel: formatWeightDate(weight),
        password: ''
    }));
    const count = list.length;

    const cardHtml = (item) => `
        <div class="carousel-card ${item.isCorrect ? 'is-correct' : ''}">
            <div class="carousel-card-value">${item.password}</div>
            <div class="carousel-card-date">${item.dateLabel}${item.isCorrect ? ' · 正确密码' : ''}</div>
            <div class="carousel-card-tip">${item.isCorrect ? '✓ 当前正确密码' : '单击复制 · 支持左右滑动'}</div>
        </div>`;

    container.innerHTML = `
        <div class="carousel">
            <div class="carousel-stage">
                <div class="carousel-track">
                    ${list.map(cardHtml).join('')}
                </div>
            </div>
            <div class="carousel-meta">
                <div class="carousel-bar"><div class="carousel-bar-fill"></div></div>
                <span class="carousel-position"></span>
            </div>
        </div>`;

    if (count === 0) return null;

    const root = container.querySelector('.carousel');
    const track = root.querySelector('.carousel-track');
    const stage = root.querySelector('.carousel-stage');
    const posEl = root.querySelector('.carousel-position');
    const barFill = root.querySelector('.carousel-bar-fill');
    const cardEls = [...root.querySelectorAll('.carousel-card')];
    const valueEls = cardEls.map(c => c.querySelector('.carousel-card-value'));

    let current = 0;
    let dragging = false;
    let swiped = false;
    let pointerStartX = null;
    let pointerStartY = null;

    function updateMeta() {
        posEl.textContent = `${current + 1} / ${count}`;
        barFill.style.width = `${((current + 1) / count) * 100}%`;
    }

    function moveTo(target, animate = true) {
        if (count <= 1) {
            current = 0;
            updateMeta();
            return;
        }
        current = ((target % count) + count) % count;
        if (!animate) track.style.transition = 'none';
        track.style.transform = `translateX(-${current * 100}%)`;
        if (!animate) {
            void track.offsetWidth;
            track.style.transition = '';
        }
        updateMeta();
    }

    // 更新每个密码文本（时间/小时变化时调用，不重建 DOM，保留当前浏览位置）
    function refreshPasswords(dt) {
        list.forEach((item, i) => {
            const password = calculatePassword(dt.mmddhh, dt.hours, item.weight);
            if (password !== item.password) {
                item.password = password;
                valueEls[i].textContent = password;
            }
        });
    }

    function flashCopied(i) {
        cardEls[i].classList.add('copied');
        setTimeout(() => cardEls[i].classList.remove('copied'), 1600);
    }

    cardEls.forEach((card, i) => {
        card.addEventListener('click', () => {
            if (dragging || swiped || !list[i].password) return;
            copyText(list[i].password, () => flashCopied(i));
        });
    });

    // 触控 / 鼠标拖动滑动
    stage.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pointerStartX = e.clientX;
        pointerStartY = e.clientY;
        dragging = true;
        swiped = false;
        stage.classList.add('dragging');
        track.style.transition = 'none';
        try {
            stage.setPointerCapture(e.pointerId);
        } catch (err) { /* ignore */ }
    });

    stage.addEventListener('pointermove', (e) => {
        if (!dragging || pointerStartX === null) return;
        const dx = e.clientX - pointerStartX;
        const dy = e.clientY - pointerStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) swiped = true;
        if (swiped) {
            track.style.transform = `translateX(calc(-${current * 100}% + ${dx}px))`;
        }
    });

    function endDrag(e) {
        if (!dragging) return;
        const dx = e.clientX - pointerStartX;
        const dy = e.clientY - pointerStartY;
        dragging = false;
        pointerStartX = null;
        pointerStartY = null;
        stage.classList.remove('dragging');
        track.style.transition = '';
        if (swiped && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
            moveTo(dx < 0 ? current + 1 : current - 1);
        } else {
            track.style.transform = `translateX(-${current * 100}%)`;
        }
    }

    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    updateMeta();

    return {
        refreshPasswords,
        step: (dir) => moveTo(current + dir),
        isVisible: () => !!container.offsetParent
    };
}

function initRealtimeCarousel() {
    realtimeCarousel = createPasswordCarousel('passwords-carousel', WEIGHTS);
}

function renderFixedPasswords() {
    const mmddhh = parseInt('010100');
    const hours = '00';
    const grid = document.getElementById('fixed-passwords-grid');

    const seen = new Set();
    const uniquePasswords = [];

    WEIGHTS.forEach(weight => {
        const password = calculatePassword(mmddhh, hours, weight);
        if (!seen.has(password)) {
            seen.add(password);
            uniquePasswords.push(password);
        }
    });

    const correctPassword = calculatePassword(mmddhh, hours, CORRECT_WEIGHT);

    grid.innerHTML = uniquePasswords.map(password => `
        <div class="password-card ${password === correctPassword ? 'correct' : ''}" data-password="${password}">
            <div class="password-value">${password}</div>
            <div class="password-hint">点击复制密码</div>
        </div>
    `).join('');

    grid.querySelectorAll('.password-card').forEach(card => {
        card.addEventListener('click', () => {
            copyText(card.dataset.password, () => {
                card.classList.add('copied');
                setTimeout(() => card.classList.remove('copied'), 1600);
            });
        });
    });
}

function updateDisplay() {
    const dt = getCurrentDateTime();

    document.getElementById('display-date').textContent = dt.dateStr;
    document.getElementById('display-time').textContent = dt.timeStr;

    const tzSign = currentTimezoneOffset >= 0 ? '+' : '';
    document.querySelector('.time-zone-badge').textContent = `UTC${tzSign}${currentTimezoneOffset}`;

    const password = calculatePassword(dt.mmddhh, dt.hours, CORRECT_WEIGHT);
    document.getElementById('final-password').textContent = password;

    if (realtimeCarousel) {
        realtimeCarousel.refreshPasswords(dt);
    }
}

function copyFinalPassword() {
    const password = document.getElementById('final-password').textContent;
    const btn = document.getElementById('copy-btn');
    const originalText = btn.innerHTML;

    copyText(password, () => {
        btn.innerHTML = '<span class="copy-icon">✅</span><span class="copy-text">已复制</span>';
        btn.style.background = 'linear-gradient(135deg, #00FF88, #00C8FF)';

        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.style.background = '';
        }, 2000);
    });
}

function initCustomDateTime() {
    const now = getNowWithTimezone();
    document.getElementById('date-input').value = now.toISOString().split('T')[0];
    document.getElementById('time-input').value = String(now.getHours());
    customUtcMs = readSelectedUtcMs();
}

function updateCustomDateTime() {
    const dateStr = document.getElementById('date-input').value;
    const hourStr = document.getElementById('time-input').value;

    if (dateStr && hourStr !== '') {
        const hour = parseInt(hourStr, 10);
        const [year, month, day] = dateStr.split('-').map(Number);

        const localOffset = new Date().getTimezoneOffset() * 60000;
        // 密码仅由 月日时 决定，分钟、秒固定为 0
        customDateTime = new Date(Date.UTC(year, month - 1, day, hour, 0, 0) + localOffset);
        updateDisplay();
    }
}

function readSelectedUtcMs() {
    const dateStr = document.getElementById('date-input').value;
    const hourStr = document.getElementById('time-input').value;
    if (!dateStr || hourStr === '') return null;

    const [year, month, day] = dateStr.split('-').map(Number);
    const hour = parseInt(hourStr, 10);
    return Date.UTC(year, month - 1, day, hour, 0, 0) - currentTimezoneOffset * 3600000;
}

// 小时变动时，按同一时刻反推对应时区（优先保持日期不变，再取离当前时区最近的偏移）
function syncTimezoneWithHour() {
    const utcMs = customUtcMs !== null ? customUtcMs : readSelectedUtcMs();
    if (utcMs === null) return;

    const dateStr = document.getElementById('date-input').value;
    const hour = parseInt(document.getElementById('time-input').value, 10);
    let best = null;

    for (let offset = -12; offset <= 14; offset++) {
        const local = new Date(utcMs + offset * 3600000);
        if (local.getUTCHours() !== hour) continue;
        const localDate = local.toISOString().slice(0, 10);
        const score = (localDate === dateStr ? 0 : 100) + Math.abs(offset - currentTimezoneOffset);
        if (best === null || score < best.score) {
            best = { offset, score, localDate, localHour: local.getUTCHours() };
        }
    }

    if (best !== null) {
        currentTimezoneOffset = best.offset;
        document.getElementById('timezone-select').value = String(best.offset);
        document.getElementById('date-input').value = best.localDate;
        document.getElementById('time-input').value = String(best.localHour);
    }
    customUtcMs = utcMs;
    updateCustomDateTime();
}

// 时区变动时，按同一时刻换算对应的小时与日期
function syncHourWithTimezone() {
    const utcMs = customUtcMs !== null ? customUtcMs : readSelectedUtcMs();
    const newOffset = parseInt(document.getElementById('timezone-select').value, 10);
    currentTimezoneOffset = newOffset;

    if (utcMs !== null) {
        const local = new Date(utcMs + newOffset * 3600000);
        document.getElementById('date-input').value = local.toISOString().slice(0, 10);
        document.getElementById('time-input').value = String(local.getUTCHours());
    }
    customUtcMs = utcMs;
    updateCustomDateTime();
}

document.addEventListener('DOMContentLoaded', function() {
    initCustomDateTime();
    initRealtimeCarousel();
    updateDisplay();
    renderFixedPasswords();

    // 键盘方向键切换实时密码轮播（上/下、左/右 均可）
    document.addEventListener('keydown', function(e) {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;

        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) return;

        const carousel = realtimeCarousel;
        if (!carousel || !carousel.isVisible()) return;

        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
            carousel.step(-1);
        } else {
            carousel.step(1);
        }
        e.preventDefault();
    });

    let intervalId = null;

    function setTimeMode(realTime) {
        isRealTime = realTime;
        document.getElementById('toggle-real-time').classList.toggle('active', realTime);
        document.getElementById('toggle-custom-time').classList.toggle('active', !realTime);
        document.querySelector('.time-display-row').style.display = realTime ? 'flex' : 'none';
        document.getElementById('custom-controls').style.display = realTime ? 'none' : '';

        clearInterval(intervalId);
        if (realTime) {
            intervalId = setInterval(updateDisplay, 1000);
            updateDisplay();
        } else {
            updateCustomDateTime();
        }
    }

    setTimeMode(true);

    document.getElementById('toggle-real-time').addEventListener('click', () => setTimeMode(true));
    document.getElementById('toggle-custom-time').addEventListener('click', () => setTimeMode(false));

    document.getElementById('date-input').addEventListener('change', function() {
        customUtcMs = readSelectedUtcMs();
        updateCustomDateTime();
    });
    document.getElementById('time-input').addEventListener('change', syncTimezoneWithHour);
    document.getElementById('timezone-select').addEventListener('change', syncHourWithTimezone);

    document.getElementById('copy-btn').addEventListener('click', copyFinalPassword);

    document.querySelectorAll('.page-tab').forEach(tab => {
        tab.addEventListener('click', function() {
            document.querySelectorAll('.page-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');

            const pageId = this.dataset.page;
            document.querySelectorAll('.page-content').forEach(p => p.style.display = 'none');
            document.getElementById('page-' + pageId).style.display = 'block';
        });
    });
});
