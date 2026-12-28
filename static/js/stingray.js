// 鳐鱼移植自 aBowman 的 Stingray（2006）。
// https://www.abowman.com/gadgets/stingray/
// 本站用 JavaScript 和 Canvas 重新实现，和星空共用动画时钟。
const swimRate = 0.38; // 游速和摆动频率，数值越小越慢
const maxRadius = 74;  // 缩放前的最大半宽，单位为 CSS 像素
const bodyScale = 0.375; // 缩放外形和转弯半径，保持巡游速度
const contrast = 0.55; // 与池水的色差，0 最淡，1 为原来的明暗
const relief = 0.7; // 每片椭圆内部的明暗起伏，0 为平涂，1 最立体
const bellyTint = 0.65; // 背腹色差，0 为同色，1 最明显

// 从鼻尖到尾尖，每一片的相对宽度。
const widths = [
    .119, .202, .289, .381, .483, .587, .694, .802, .902, .977, 1,
    .978, .931, .849, .747, .632, .509, .395, .293, .216, .166, .137, .121,
    .110, .101, .093, .086, .078, .071, .065, .059, .053, .047, .041, .035, .029, .021
];
// 每前进一个切片的距离就记录一次位置，显示帧率不影响游速和转弯。
const spacing = .044; // 相邻切片间距占半宽的比例
const stepTime = spacing * bodyScale / 1.6;
const turnStep = .087;
const { sin, cos, atan2, hypot, min, max } = Math;
const clamp = (value, low, high) => max(low, min(high, value));
const angle = radians => atan2(sin(radians), cos(radians));

export function createStingray(ctx) {
    // 多留一个位置，用于在两次记录之间平滑绘制。
    const trail = Array.from({ length: widths.length + 1 }, () => ({ x: 0, y: 0, face: 0 }));
    const nose = trail[0];
    let width, height, radius, stride;
    let time = 0, elapsed = 0, heading = -1.13, sway = 0, bank = 0;
    let direction = 1, target = null;

    function resize(w, h) {
        // 宽屏从正文右侧开始游，避免一开始就藏在文章卡片下面。
        const x = width ? nose.x * w / width : w * (w > 1020 ? .84 : .53);
        const y = height ? nose.y * h / height : h * .47;
        width = w;
        height = h;
        radius = min(w * .139, h * .16, maxRadius) * bodyScale;
        stride = spacing * radius;
        for (let i = 0; i < trail.length; i++) {
            trail[i].x = x - i * stride * cos(heading);
            trail[i].y = y - i * stride * sin(heading);
            trail[i].face = -sin(heading);
        }
        release();
    }

    function release() {
        target = null;
    }

    function follow(x, y, touch) {
        // 靠近窗口边缘时放它自由游动。
        const margin = 15;
        if (x <= margin || x >= width - margin || y <= margin || y >= height - margin) {
            release();
            return;
        }
        target = { x, y, touch };
    }

    function swim() {
        const previous = heading;
        if (target) {
            const dx = target.x - nose.x, dy = target.y - nose.y;
            // 贴近指针就直游过去。远离后再转向，转弯半径由步长和转角自然决定。
            if (hypot(dx, dy) <= stride * 2.4) {
                if (target.touch) release();
            } else {
                const bearing = atan2(dy, dx);
                const error = angle(bearing - heading);
                if (Math.abs(error) > 40 * Math.PI / 180) {
                    heading += Math.sign(error) * turnStep;
                } else {
                    sway += .2;
                    heading = bearing + .52 * sin(sway);
                }
            }
        } else {
            if (Math.random() < .1) direction *= -1;
            heading += direction * turnStep;
        }
        bank += (clamp(angle(heading - previous) / turnStep, -1, 1) - bank) * .1;
        heading = angle(heading);
        for (let i = trail.length - 1; i > 0; i--) {
            trail[i].x = trail[i - 1].x;
            trail[i].y = trail[i - 1].y;
            trail[i].face = trail[i - 1].face;
        }
        nose.x += stride * cos(heading);
        nose.y += stride * sin(heading);
        // 朝上露出浅腹，朝下露出深背。让转身沿轨迹逐片传到尾尖。
        nose.face = -sin(heading);

        // 只让头从另一侧出现，尾端沿旧轨迹依次游出画面。
        if (!target) {
            if (nose.x < -radius) nose.x += width + 2 * radius;
            if (nose.x > width + radius) nose.x -= width + 2 * radius;
            if (nose.y < -radius) nose.y += height + 2 * radius;
            if (nose.y > height + radius) nose.y -= height + 2 * radius;
        }
    }

    function draw(dt) {
        if (bodyScale <= 0) return;
        time += dt * swimRate;
        elapsed += dt * swimRate;
        while (elapsed >= stepTime) {
            swim();
            elapsed -= stepTime;
        }
        const fraction = elapsed / stepTime;
        const beat = 2.05 + time * 3.3;

        // 用接近池水的实色遮住星星。亮度只影响鳐鱼自身的明暗。
        const depth = max(0, 1 - hypot(nose.x - width * .42, nose.y - height * .4) / (hypot(width, height) * .45));
        const shimmer = .87 + .13 * sin(time * .92);
        function color(light, face) {
            const glint = clamp(light, 0, 1.25) ** 1.55 * shimmer;
            // 以夜空底色 #0a0e14 为基准。背面少一点绿，腹面偏灰蓝。
            const red = 10 + contrast * (-4 + 7 * depth + glint * 31 + face * 10);
            const green = 14 + contrast * (-2 + 17 * depth + glint * 41 + face * 15);
            const blue = 20 + contrast * (25 * depth + glint * 51 + face * 7);
            return `rgb(${red}, ${green}, ${blue})`;
        }

        for (let i = widths.length - 1; i >= 0; i--) {
            const point = trail[i], last = trail[i + 1];
            const dx = point.x - last.x, dy = point.y - last.y;
            // 跨越画面边界时不在两个端点之间连线。
            const blend = Math.abs(dx) > radius || Math.abs(dy) > radius ? 1 : fraction;
            const face = bellyTint * (last.face + (point.face - last.face) * blend);
            const phase = beat - i * .153;
            const size = widths[i], fold = sin(phase);
            const r = size * (1 - .08 * fold * fold);
            const d = min(r * 1.05, .103 + .087 * size);
            const light = .62 + .12 * cos(phase - .29);
            ctx.save();
            ctx.translate(last.x + dx * blend, last.y + dy * blend + radius * .079 * cos(phase));
            ctx.rotate(-bank * .175 * (1 - i / (widths.length - 1)));
            // 圆和渐变一起压成椭圆。亮面偏下，暗部沿曲面收边，前一片盖住后一片。
            ctx.scale(radius * r, radius * d);
            const shade = ctx.createRadialGradient(0, -.32, 0, 0, 0, 1);
            shade.addColorStop(0, color(light - .42 * relief, face));
            shade.addColorStop(.55, color(light - .15 * relief, face));
            shade.addColorStop(.85, color(light + .82 * relief, face));
            shade.addColorStop(1, color(light - .58 * relief, face));
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fillStyle = shade;
            ctx.fill();
            ctx.restore();
        }
    }

    return { resize, follow, release, draw };
}
