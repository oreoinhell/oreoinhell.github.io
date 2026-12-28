import { createStingray } from './stingray.js';

(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.id = 'bg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
    document.body.appendChild(canvas);

    const sky = '#0a0e14';
    const rippleRise = 0.22; // 触碰后逐渐发力的时间，单位为秒
    const rippleStrength = 10; // 单次拨动的最大偏移量，单位为 CSS 像素
    const smooth = t => t * t * (3 - 2 * t);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const random = (min, max) => min + Math.random() * (max - min);
    const tau = Math.PI * 2;
    let width, height, mobile, mode, shower;
    let frame, previous, nextFrame, time = 0;
    let pointer = null;
    const drops = [], splashes = [], rings = [];
    const stars = [], waves = [], meteors = [];
    const ray = createStingray(ctx);
    const rockets = [], sparks = [], bursts = [];
    let wind = 0, targetWind = 0, nextWind = 0;
    let nextMeteor, nextRocket, nextPointerRocket;

    function resize() {
        const w = innerWidth, h = innerHeight;
        // 限制超高清屏幕的缓冲区大小，所有位置和速度仍以 CSS 像素计算。
        const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5000000 / (w * h)));
        const px = Math.round(w * scale), py = Math.round(h * scale);
        if (!w || !h || (w === width && h === height && canvas.width === px && canvas.height === py)) return;
        for (const d of drops) {
            d.x *= w / width;
            d.y *= h / height;
            d.end *= h / height;
        }
        width = w;
        height = h;
        mobile = w < 768;
        canvas.width = px;
        canvas.height = py;
        ctx.setTransform(px / w, 0, 0, py / h, 0, 0);
        ray.resize(w, h);
        drops.length = Math.min(drops.length, mobile ? 20 : 80);
        while (drops.length < (mobile ? 20 : 80)) drops.push(makeDrop(true));
        resetEffects();
    }

    function resetEffects() {
        pointer = null;
        ray.release();
        waves.length = meteors.length = rings.length = splashes.length = 0;
        rockets.length = sparks.length = bursts.length = 0;
        nextRocket = time + 0.65;
        nextPointerRocket = time;
        nextMeteor = time + (shower ? random(0.8, 2) : random(5, 12));
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.clearRect(0, 0, width, height);
        if (mode !== 'rain') {
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, width, height);
        }
        restart();
    }

    function syncMode() {
        const night = document.body.classList.contains('night');
        const next = !night ? 'rain' : document.body.hasAttribute('data-fireworks') ? 'fireworks' : 'stars';
        const active = document.body.hasAttribute('data-meteor-shower');
        if (next === mode && active === shower) return;
        mode = next;
        shower = active;
        if (width) resetEffects();
    }

    // 以秒为时间单位。限制绘制频率，后台恢复时不补算整段暂停时间。
    function restart() {
        cancelAnimationFrame(frame);
        previous = nextFrame = 0;
        if (document.hidden) return;
        if (motion.matches) {
            if (mode === 'rain') drawRain(0);
            else drawSky(0);
            return;
        }
        frame = requestAnimationFrame(animate);
    }

    function animate(now) {
        frame = requestAnimationFrame(animate);
        if (now + 0.5 < nextFrame) return;
        const dt = previous ? Math.min((now - previous) / 1000, 1 / 15) : 0;
        previous = now;
        const interval = 1000 / 60;
        nextFrame = (nextFrame && now - nextFrame < interval ? nextFrame : now) + interval;
        time += dt;
        if (mode === 'rain') drawRain(dt);
        else if (mode === 'stars') drawSky(dt);
        else drawFireworks(dt);
    }

    function point(event) {
        if (motion.matches || !event.isPrimary) return;
        const x = event.clientX, y = event.clientY;
        pointer = { x, y, at: time };
        const tap = event.type === 'pointerdown';
        if (mode === 'stars') {
            ray.follow(x, y, event.pointerType === 'touch');
            const last = waves[waves.length - 1];
            if (tap || !last || Math.hypot(x - last.x, y - last.y) > 50) {
                // 连续划动时让最早的波纹提前淡出，避免星点突然弹回。
                const oldest = waves[waves.length - (mobile ? 8 : 16)];
                if (oldest) oldest.fade = time;
                waves.push({ x, y, start: time, fade: null });
            }
        } else if (tap && mode === 'rain') {
            splash(x, y);
            rings.push({ x, y, size: 55, age: 0 });
        } else if (mode === 'fireworks' && time >= nextPointerRocket) {
            launch(width / 2, x, y);
            nextPointerRocket = time + 0.22;
        }
    }

    // 雨幕：雨头触地时产生水纹，雨尾到达地面后再重生。
    function makeDrop(initial) {
        const end = random(height * 0.43, height * 1.01);
        return {
            x: Math.random() * width, y: initial ? random(0, end) : -70,
            end, size: random(25, 70), speed: random(360, 600), landed: false
        };
    }

    function splash(x, y) {
        for (let i = 0; i < 4; i++) {
            splashes.push({ x, y, vx: random(-230, 230), vy: random(-260, -70), life: random(0.3, 0.55) });
        }
    }

    function drawRain(dt) {
        ctx.clearRect(0, 0, width, height);
        if (time >= nextWind) {
            targetWind = random(-45, 45);
            nextWind = time + random(4, 9);
        }
        wind += (targetWind - wind) * (1 - Math.exp(-dt * 0.65));
        const interactive = pointer && time - pointer.at < 0.2;
        ctx.beginPath();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(130,170,255,0.35)';
        for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            d.x = (d.x + wind * dt + width) % width;
            d.y += d.speed * dt;
            const tip = Math.min(d.y + d.size, d.end);
            const tipX = d.x + (tip - d.y) * wind / d.speed;
            if (interactive && Math.abs(d.x - pointer.x) < 28 &&
                pointer.y >= d.y - 12 && pointer.y <= tip + 12) {
                splash(d.x, Math.min(tip, Math.max(d.y, pointer.y)));
                drops[i] = makeDrop(false);
                continue;
            }
            if (dt && tip >= d.end && !d.landed) {
                rings.push({ x: tipX, y: tip, size: d.size, age: 0 });
                d.landed = true;
            }
            if (d.y >= d.end) {
                drops[i] = makeDrop(false);
                continue;
            }
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(tipX, tip);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgb(100,160,255)';
        for (let i = splashes.length - 1; i >= 0; i--) {
            const s = splashes[i];
            s.life -= dt;
            if (s.life <= 0) {
                splashes.splice(i, 1);
                continue;
            }
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vy += 1600 * dt;
            ctx.globalAlpha = s.life * 1.5;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 1.5, 0, tau);
            ctx.fill();
        }

        ctx.strokeStyle = 'rgb(160,196,255)';
        for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.age += dt;
            const opacity = r.size / 80 * Math.pow(0.93, r.age * 60);
            if (opacity < 0.01) {
                rings.splice(i, 1);
                continue;
            }
            const radius = 1 + r.size * r.age;
            ctx.globalAlpha = opacity;
            ctx.lineWidth = r.size / 40;
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, radius, radius * 0.4, 0, 0, tau);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    // 星星使用相对坐标，调整窗口时保留原来的星空分布。
    function drawSky(dt) {
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);
        // 水波只拨动星光倒影，不在池面上画轮廓。
        for (let i = waves.length - 1; i >= 0; i--) {
            const wave = waves[i];
            const age = time - wave.start;
            const fade = wave.fade === null ? 0 : (time - wave.fade) / .16;
            if (age >= 2.1 || fade >= 1) {
                waves.splice(i, 1);
                continue;
            }
            wave.radius = age * 60;
            wave.life = smooth(Math.min(1, age / rippleRise)) * (1 - age / 2.1) * (1 - smooth(fade));
        }

        ctx.fillStyle = 'white';
        for (const star of stars) {
            const x = star.x * width, y = star.y * height;
            let ox = 0, oy = 0;
            for (const wave of waves) {
                const dx = x - wave.x, dy = y - wave.y;
                const limit = wave.radius + 50;
                if (Math.abs(dx) > limit || Math.abs(dy) > limit) continue;
                const distance = Math.sqrt(dx * dx + dy * dy);
                const gap = Math.abs(distance - wave.radius);
                if (gap < 50) {
                    // 波峰和边沿平滑过渡，贴近触点时减小位移。
                    const force = smooth(1 - gap / 50) * wave.life * rippleStrength / Math.max(distance, 8);
                    ox += dx * force;
                    oy += dy * force;
                }
            }
            ctx.globalAlpha = star.light + Math.sin(time * star.rate + star.phase) * 0.18;
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, star.size, 0, tau);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (!motion.matches) drawMeteors(dt);

        // 鳐鱼游过时遮住星光。
        if (mode === 'stars') ray.draw(dt);
    }

    function drawMeteors(dt) {
        // 流星雨期间，流星从相近的方向划过。
        if (time >= nextMeteor) {
            const angle = shower ? random(2.42, 2.65) :
                Math.random() < 0.5 ? random(0.4, 0.85) : random(2.3, 2.75);
            const distance = Math.min(width * 0.65, height * 0.6, random(270, 520));
            const dx = distance * Math.cos(angle), dy = distance * Math.sin(angle);
            meteors.push({
                x: random(Math.max(0, -dx), width - Math.max(0, dx)),
                y: random(0, (height - dy) * 0.7),
                dx, dy, age: 0, duration: random(0.65, 1.1)
            });
            nextMeteor = time + (shower ? random(1.4, 3.6) : random(14, 32));
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
            const m = meteors[i];
            m.age += dt;
            const progress = m.age / m.duration;
            if (progress >= 1) {
                meteors.splice(i, 1);
                continue;
            }
            const x = m.x + m.dx * progress, y = m.y + m.dy * progress;
            const tx = x - m.dx * 0.32, ty = y - m.dy * 0.32;
            const trail = ctx.createLinearGradient(tx, ty, x, y);
            trail.addColorStop(0, 'rgba(126,185,255,0)');
            trail.addColorStop(1, '#e1f3ff');
            ctx.globalAlpha = Math.sin(Math.PI * progress);
            ctx.strokeStyle = trail;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, y, 1.6, 0, tau);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // 烟花：先升空，再按花型释放火星。二次爆炸跟随动画时钟，不使用独立定时器。
    function launch(start, x, y) {
        const shape = ['bloom', 'ring', 'willow', 'double'][Math.floor(Math.random() * 4)];
        rockets.push({ start, x, y, shape, hue: random(0, 360), age: 0, duration: random(0.62, 0.95) });
    }

    function burst({ x, y, hue, shape }) {
        const count = mobile ? 28 : 54;
        const willow = shape === 'willow';
        const ring = shape === 'ring';
        const rotation = random(0, tau);
        if (shape === 'double') {
            bursts.push({ x, y, hue: hue + 65, shape: 'inner', at: time + 0.24 });
        }
        const scale = Math.min(1, width / 820, height / 620);
        for (let i = 0; i < count; i++) {
            const angle = rotation + (ring ? tau * i / count : random(0, tau));
            const speed = scale * (ring ? 480 : willow ? random(160, 340) :
                shape === 'inner' ? random(80, 240) : random(200, 610));
            const color = willow ? random(32, 48) : hue + random(-25, 25);
            sparks.push({
                x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                gravity: (willow ? 310 : 125) * scale,
                age: 0, duration: willow ? random(1.35, 1.9) : ring ? 1 : random(0.6, 1.05),
                color: 'hsl(' + color + ',100%,68%)'
            });
        }
    }

    function drawFireworks(dt) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = sky;
        ctx.globalAlpha = 1 - Math.pow(0.85, dt * 60);
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        if (time >= nextRocket) {
            launch(random(0, width), random(width * 0.12, width * 0.88), random(height * 0.12, height * 0.52));
            nextRocket = time + random(0.8, 1.2);
        }
        ctx.lineWidth = 1.4;
        for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.age += dt;
            const t = Math.min(1, r.age / r.duration);
            const tail = Math.max(0, t - 0.04);
            ctx.strokeStyle = 'hsl(' + r.hue + ',100%,74%)';
            ctx.beginPath();
            ctx.moveTo(r.start + (r.x - r.start) * tail * tail, height + (r.y - height) * tail * tail);
            ctx.lineTo(r.start + (r.x - r.start) * t * t, height + (r.y - height) * t * t);
            ctx.stroke();
            if (t >= 1) {
                burst(r);
                rockets.splice(i, 1);
            }
        }
        for (let i = bursts.length - 1; i >= 0; i--) {
            if (time >= bursts[i].at) {
                burst(bursts[i]);
                bursts.splice(i, 1);
            }
        }
        const drag = Math.exp(-1.8 * dt);
        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.age += dt;
            if (s.age >= s.duration) {
                sparks.splice(i, 1);
                continue;
            }
            s.vx *= drag;
            s.vy = s.vy * drag + s.gravity * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            ctx.globalAlpha = 1 - s.age / s.duration;
            ctx.strokeStyle = s.color;
            ctx.beginPath();
            ctx.moveTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    for (let i = 0; i < 200; i++) {
        stars.push({
            x: Math.random(), y: Math.random(), size: random(0.35, 1.9),
            light: random(0.2, 0.82), phase: random(0, tau), rate: random(0.8, 2.4)
        });
    }
    syncMode();
    resize();
    new MutationObserver(syncMode).observe(document.body, {
        attributeFilter: ['class', 'data-meteor-shower', 'data-fireworks']
    });
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', point, { passive: true });
    window.addEventListener('pointerdown', point, { passive: true });
    document.addEventListener('pointerleave', event => {
        // 触摸松开也会触发 pointerleave，保留刚点选的位置。
        if (event.pointerType !== 'touch') ray.release();
    });
    window.addEventListener('pointercancel', ray.release);
    window.addEventListener('blur', ray.release);
    motion.addEventListener('change', resetEffects);
    document.addEventListener('visibilitychange', restart);
})();
