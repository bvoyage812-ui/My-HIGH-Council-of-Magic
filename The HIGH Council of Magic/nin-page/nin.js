/* ---------- Doodle note ---------- */
const container = document.querySelector('.drawing-box');
const canvas = document.getElementById('draw-canvas');
const ctx = canvas.getContext('2d');
const brushSlider = document.getElementById('brush-size');
const brushSizeVal = document.getElementById('brush-size-val');
const undoBtn = document.getElementById('undo-canvas');
const redoBtn = document.getElementById('redo-canvas');
const clearBtn = document.getElementById('clear-canvas');
const wheel = document.getElementById('color-wheel');
const wheelDot = document.getElementById('color-dot');
const shade = document.getElementById('color-shade');
const penPreview = document.getElementById('pen-preview');

// Saved in this browser only
const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch { /* storage is full or off: the drawing still works for this visit */ }
    },
};

/* Every step of the drawing, oldest first. null is an empty page. */
const STEPS_KEPT = 40;
let steps = [null];
let step = 0;
let paintTurn = 0;

function paintStep() {
    const turn = ++paintTurn;
    const picture = steps[step];
    if (!picture) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }
    const img = new Image();
    img.onload = () => {
        if (turn !== paintTurn) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
    };
    img.src = picture;
}

function updateButtons() {
    undoBtn.disabled = step === 0;
    redoBtn.disabled = step === steps.length - 1;
    clearBtn.disabled = steps[step] === null;
}

function addStep(picture) {
    steps = steps.slice(0, step + 1);
    steps.push(picture);
    if (steps.length > STEPS_KEPT) steps.shift();
    step = steps.length - 1;
    store.set('userDoodle', picture);
    updateButtons();
}

function goToStep(next) {
    if (isDrawing || next < 0 || next >= steps.length) return;
    step = next;
    store.set('userDoodle', steps[step]);
    paintStep();
    updateButtons();
}

undoBtn.addEventListener('click', () => goToStep(step - 1));
redoBtn.addEventListener('click', () => goToStep(step + 1));
clearBtn.addEventListener('click', () => {
    // Kept aside, so Undo can bring it back even after a reload
    store.set('clearedDoodle', steps[step]);
    addStep(null);
    paintStep();
});

/* Pen color: angle on the wheel is the color, distance from the middle is how strong it is */
const pen = { hue: 123, strength: 0.63, light: 0.49, width: 3 };
try {
    const kept = JSON.parse(store.get('doodlePen'));
    for (const key of ['hue', 'strength', 'light']) if (Number.isFinite(kept?.[key])) pen[key] = kept[key];
} catch { /* start with green */ }

function penColor() {
    const part = (n) => {
        const k = (n + pen.hue / 60) % 6;
        return Math.round(255 * pen.light * (1 - pen.strength * Math.max(0, Math.min(k, 4 - k, 1))));
    };
    return `rgb(${part(5)}, ${part(3)}, ${part(1)})`;
}

function applyPen() {
    const color = penColor();
    ctx.strokeStyle = color;
    ctx.lineWidth = pen.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const angle = pen.hue * Math.PI / 180;
    wheelDot.style.left = `${50 + Math.sin(angle) * pen.strength * 50}%`;
    wheelDot.style.top = `${50 - Math.cos(angle) * pen.strength * 50}%`;
    wheelDot.style.background = color;
    wheel.style.setProperty('--light', pen.light);
    wheel.setAttribute('aria-valuenow', Math.round(pen.hue));
    shade.value = Math.round(pen.light * 100);
    penPreview.style.background = color;
    penPreview.style.width = penPreview.style.height = `${Math.max(3, pen.width)}px`;
}

function keepPen() {
    store.set('doodlePen', JSON.stringify({ hue: pen.hue, strength: pen.strength, light: pen.light }));
}

function pickFromWheel(event) {
    const box = wheel.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    pen.hue = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    pen.strength = Math.min(1, Math.hypot(x, y) / (box.width / 2));
    applyPen();
}

wheel.addEventListener('pointerdown', (event) => {
    wheel.setPointerCapture(event.pointerId);
    pickFromWheel(event);
});
wheel.addEventListener('pointermove', (event) => {
    if (wheel.hasPointerCapture(event.pointerId)) pickFromWheel(event);
});
wheel.addEventListener('pointerup', keepPen);
wheel.addEventListener('keydown', (event) => {
    const turn = { ArrowRight: 10, ArrowLeft: -10 }[event.key];
    const pull = { ArrowUp: 0.1, ArrowDown: -0.1 }[event.key];
    if (!turn && !pull) return;
    event.preventDefault();
    if (turn) pen.hue = (pen.hue + turn + 360) % 360;
    if (pull) pen.strength = Math.max(0, Math.min(1, pen.strength + pull));
    applyPen();
    keepPen();
});
shade.addEventListener('input', () => {
    pen.light = shade.value / 100;
    applyPen();
    keepPen();
});
brushSlider.addEventListener('input', () => {
    pen.width = Number(brushSlider.value);
    brushSizeVal.textContent = `${pen.width}px`;
    applyPen();
});

/* Keep the canvas the same size as its box, without stretching the drawing */
function resizeCanvas() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height || (canvas.width === width && canvas.height === height)) return;
    canvas.width = width;
    canvas.height = height;
    applyPen();
    paintStep();
    if (container.style.width) {
        store.set('doodleWidth', container.style.width);
        store.set('doodleHeight', container.style.height);
    }
}

const savedWidth = store.get('doodleWidth');
const savedHeight = store.get('doodleHeight');
if (savedWidth && savedHeight) {
    container.style.width = savedWidth;
    container.style.height = savedHeight;
}
const savedDoodle = store.get('userDoodle');
const clearedDoodle = store.get('clearedDoodle');
if (savedDoodle) steps = [null, savedDoodle];
else if (clearedDoodle) steps = [null, clearedDoodle, null];
step = steps.length - 1;
applyPen();
resizeCanvas();
updateButtons();

let resizeTimer;
const resizeObserver = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeCanvas, 30);
});
resizeObserver.observe(container);

/* Drawing */
let isDrawing = false;
let lastX = 0;
let lastY = 0;

function getPosition(e) {
    const rect = canvas.getBoundingClientRect();
    const point = e.touches ? e.touches[0] : e;
    return [point.clientX - rect.left, point.clientY - rect.top];
}

function lineTo(x, y) {
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(x, y);
    ctx.stroke();
    [lastX, lastY] = [x, y];
}

function startDrawing(e) {
    if (e.button) return;
    isDrawing = true;
    [lastX, lastY] = getPosition(e);
    lineTo(lastX, lastY); // a single tap leaves a dot
}

function draw(e) {
    if (!isDrawing) return;
    e.preventDefault();
    lineTo(...getPosition(e));
}

function stopDrawing(e) {
    if (!isDrawing) return;
    if (e?.type === 'touchend') e.preventDefault(); // no second, pretend mouse click
    isDrawing = false;
    addStep(canvas.toDataURL());
}

canvas.addEventListener('mousedown', startDrawing);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', stopDrawing);
canvas.addEventListener('mouseleave', stopDrawing);
canvas.addEventListener('touchstart', startDrawing, { passive: true });
canvas.addEventListener('touchmove', draw, { passive: false });
canvas.addEventListener('touchend', stopDrawing);
canvas.addEventListener('touchcancel', stopDrawing);

/* ---------- Heart sticker ---------- */
// Dropped on the profile picture, the heart pops. It is back after a reload.
function popIfOnPicture(sticker) {
    const heart = sticker.getBoundingClientRect();
    const photo = document.querySelector('.profile-photo-frame').getBoundingClientRect();
    const x = heart.left + heart.width / 2;
    const y = heart.top + heart.height / 2;
    const away = Math.hypot(x - photo.left - photo.width / 2, y - photo.top - photo.height / 2);
    if (away > photo.width / 2) return;

    sticker.remove();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pieces = calm ? 1 : 14;
    for (let i = 0; i < pieces; i++) {
        const piece = document.createElement('img');
        const size = calm ? 30 : 10 + (i % 3) * 5;
        piece.src = sticker.src;
        piece.alt = '';
        piece.className = 'heart-piece';
        piece.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px`;
        document.body.appendChild(piece);
        const angle = (i / pieces) * Math.PI * 2;
        const far = calm ? 0 : 60 + (i * 29) % 50;
        const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far;
        piece.animate([
            { transform: 'translate(0, 0) scale(0.6)', opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(1.1)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${dx * 1.15}px, ${dy * 1.15 + (calm ? 0 : 45)}px) scale(0.5)`, opacity: 0 },
        ], { duration: 950, easing: 'ease-out' }).onfinish = () => piece.remove();
    }
}

function setupStickerDragging() {
    const stickers = document.querySelectorAll('.sticker');

    stickers.forEach((sticker, index) => {
        sticker.style.position = 'absolute';

        if (!sticker.style.left || sticker.style.left === '') {
            sticker.style.left = `${100 + (index * 120)}px`;
        }
        if (!sticker.style.top || sticker.style.top === '') {
            sticker.style.top = `${150 + (index * 50)}px`;
        }

        sticker.style.touchAction = 'none';
        sticker.style.userSelect = 'none';

        if (sticker.dataset.dragInitialized === 'true') return;
        sticker.dataset.dragInitialized = 'true';

        let clickOffsetX = 0;
        let clickOffsetY = 0;

        sticker.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            sticker.setPointerCapture(event.pointerId);
            sticker.classList.add('dragging');

            const rect = sticker.getBoundingClientRect();
            clickOffsetX = event.clientX - rect.left;
            clickOffsetY = event.clientY - rect.top;

            const moveHandler = (moveEvent) => {
                const parentRect = sticker.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
                const currentX = moveEvent.clientX - clickOffsetX - parentRect.left;
                const currentY = moveEvent.clientY - clickOffsetY - parentRect.top;

                sticker.style.left = `${currentX}px`;
                sticker.style.top = `${currentY}px`;
            };

            const endHandler = (upEvent) => {
                sticker.classList.remove('dragging');
                try {
                    sticker.releasePointerCapture(upEvent.pointerId);
                } catch (e) {}

                window.removeEventListener('pointermove', moveHandler);
                window.removeEventListener('pointerup', endHandler);
                window.removeEventListener('pointercancel', endHandler);
                if (upEvent.type === 'pointerup') popIfOnPicture(sticker);
            };

            window.addEventListener('pointermove', moveHandler);
            window.addEventListener('pointerup', endHandler);
            window.addEventListener('pointercancel', endHandler);
        });
    });
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', setupStickerDragging);
} else {
    setupStickerDragging();
}

function clickedBox(element) {}

function toggleBox(boxElement) {
    boxElement.classList.toggle('expanded');
}

document.addEventListener("DOMContentLoaded", () => {
    const targets = document.querySelectorAll('.partner-box h3, .partner-content, .partner-content p, .partner-content li');

    targets.forEach(el => {
        function wrapWords(node) {
            if (node.nodeType === Node.TEXT_NODE) {
                const words = node.textContent.split(/(\s+)/);
                const fragment = document.createDocumentFragment();

                words.forEach(word => {
                    if (word.trim() === "") {
                        fragment.appendChild(document.createTextNode(word));
                    } else {
                        const span = document.createElement('span');
                        span.textContent = word;
                        fragment.appendChild(span);
                    }
                });
                node.replaceWith(fragment);
            } else {
                node.childNodes.forEach(child => wrapWords(child));
            }
        }

        el.childNodes.forEach(child => wrapWords(child));
    });
});

window.addEventListener('DOMContentLoaded', (event) => {
    var audio = document.getElementById('bg-music');
    if(audio) audio.volume = 0.1;

    var frame = document.querySelector('.profile-photo-frame');
    var overlay = document.querySelector('.magic-pulse-overlay');

    if(frame && overlay) {
        const triggerPulse = (x, y) => {
            overlay.style.setProperty('--pulse-x', `${x}px`);
            overlay.style.setProperty('--pulse-y', `${y}px`);
            overlay.classList.remove('active');
            void overlay.offsetWidth;
            overlay.classList.add('active');
            window.setTimeout(() => overlay.classList.remove('active'), 900);
        };

        frame.addEventListener('click', (event) => {
            const x = event.clientX || window.innerWidth / 2;
            const y = event.clientY || window.innerHeight / 2;
            triggerPulse(x, y);
        });

        frame.addEventListener('keydown', (event) => {
            if(event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                const rect = frame.getBoundingClientRect();
                triggerPulse(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    }

    var expandablePhotos = document.querySelectorAll('.polaroid-card, .mini-photo-slot');
    expandablePhotos.forEach((item) => {
        item.addEventListener('click', () => {
            item.classList.toggle('photo-expanded');
        });
    });
});
