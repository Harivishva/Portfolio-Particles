// Builds the point clouds in the background so the page never stutters.
// Every point is x, y, z, w. The fraction of w is brightness; the whole part is a tag that the shader animates.
const TAU = Math.PI * 2;
const rnd = Math.random;
const range = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const lit = (v) => clamp(v, 0.02, 0.98);

/* ---------- signed distance helpers ---------- */
const smin = (a, b, k) => {
    const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
    return mix(b, a, h) - k * h * (1 - h);
};
const ball = (x, y, z, cx, cy, cz, r) => Math.hypot(x - cx, y - cy, z - cz) - r;
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const a = Math.hypot(px / rx, py / ry, pz / rz);
    const b = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return b ? a * (a - 1) / b : -Math.min(rx, ry, rz);
};
const rod = (x, y, z, ax, ay, az, bx, by, bz, r, r2 = r) => {
    const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(r, r2, t);
};
const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
    const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

const LIGHT = [-0.52, 0.6, 0.61];
// Drops points onto a surface. "lines" gathers most of them into horizontal contour lines.
function surface(f, lo, hi, lines = 0, share = 0.7) {
    const e = 0.003;
    return () => {
        for (let tries = 0; tries < 40; tries++) {
            let x = range(lo[0], hi[0]), y = range(lo[1], hi[1]), z = range(lo[2], hi[2]);
            const flat = lines && rnd() < share;
            if (flat) y = Math.round(y / lines) * lines;
            let d = 0, gx = 0, gy = 0, gz = 0;
            for (let i = 0; i < 6; i++) {
                d = f(x, y, z);
                gx = (f(x + e, y, z) - d) / e; gy = (f(x, y + e, z) - d) / e; gz = (f(x, y, z + e) - d) / e;
                if (Math.abs(d) < 0.002) break;
                const g = flat ? gx * gx + gz * gz : gx * gx + gy * gy + gz * gz;
                if (g < 0.02) break;
                x -= d * gx / g; z -= d * gz / g;
                if (!flat) y -= d * gy / g;
            }
            if (Math.abs(d) > 0.006 || x < lo[0] || x > hi[0] || y < lo[1] || y > hi[1] || z < lo[2] || z > hi[2]) continue;
            const n = Math.hypot(gx, gy, gz) || 1;
            const key = Math.max(0, (gx * LIGHT[0] + gy * LIGHT[1] + gz * LIGHT[2]) / n);
            const rim = Math.pow(1 - Math.abs(gz / n), 3);
            const front = gz / n > -0.15 ? 1 : 0.1;
            return [x, y, z, lit((0.05 + 0.9 * Math.pow(key, 2.4) + 0.3 * rim) * front * (flat ? 1.15 : 0.6))];
        }
        return dust();
    };
}
const dust = () => {
    const a = rnd() * TAU, u = range(-1, 1), r = range(1.6, 4.6), s = Math.sqrt(1 - u * u);
    return [Math.cos(a) * s * r * 1.5, u * r * 0.8, Math.sin(a) * s * r - 0.8, range(0.03, 0.3)];
};
const line = (pts, w, tag = 0, jitter = 0.004) => {
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
    return () => {
        const t = rnd() * len[len.length - 1];
        let i = 1;
        while (len[i] < t) i++;
        const k = (t - len[i - 1]) / (len[i] - len[i - 1] || 1), a = pts[i - 1], b = pts[i];
        return [mix(a[0], b[0], k) + range(-jitter, jitter), mix(a[1], b[1], k) + range(-jitter, jitter), mix(a[2], b[2], k) + range(-jitter, jitter), tag + w];
    };
};
const orb = (cx, cy, cz, r, w, tag = 0) => () => {
    const u = range(-1, 1), a = rnd() * TAU, s = Math.sqrt(1 - u * u);
    const shade = 0.45 + 0.55 * Math.max(0, Math.cos(a) * s * LIGHT[0] + u * LIGHT[1] + Math.sin(a) * s * LIGHT[2]);
    return [cx + Math.cos(a) * s * r, cy + u * r, cz + Math.sin(a) * s * r, tag + lit(w * shade)];
};
const pick = (list) => {
    const total = list.reduce((s, i) => s + i[0], 0);
    return () => {
        let t = rnd() * total;
        for (const [w, f] of list) if ((t -= w) <= 0) return f();
        return list[0][1]();
    };
};
// A profile of [radius, height] spun around the vertical axis
function lathe(profile, rings) {
    const area = [0];
    for (let i = 1; i < profile.length; i++) {
        const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
        area.push(area[i - 1] + (r0 + r1 + 0.02) * Math.hypot(r1 - r0, y1 - y0));
    }
    return () => {
        const t = rnd() * area[area.length - 1];
        let i = 1;
        while (area[i] < t) i++;
        const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
        let k = rnd();
        const ringed = rnd() < 0.7;
        if (ringed) { const n = Math.max(1, Math.round(Math.hypot(r1 - r0, y1 - y0) / rings)); k = Math.round(k * n) / n; }
        const r = mix(r0, r1, k), a = rnd() * TAU, h = Math.hypot(r1 - r0, y1 - y0) || 1;
        const nx = Math.cos(a) * (y1 - y0) / h, ny = -(r1 - r0) / h, nz = Math.sin(a) * (y1 - y0) / h;
        const key = Math.abs(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        const back = Math.sin(a) < -0.2 ? 0.35 : 1;
        return [Math.cos(a) * r, mix(y0, y1, k), Math.sin(a) * r, lit((0.12 + 0.85 * key * key) * back * (ringed ? 1.1 : 0.6))];
    };
}

/* ---------- the shapes ---------- */
const shapes = {
    // VisionPath-AI: a face being read
    head() {
        const f = (x, y, z) => {
            const ax = Math.abs(x);
            let d = egg(x, y, z, 0, 0.36, -0.1, 0.57, 0.66, 0.7);
            d = smin(d, egg(x, y, z, 0, -0.16, 0.14, 0.4, 0.58, 0.46), 0.14);
            d = smin(d, egg(ax, y, z, 0.27, -0.08, 0.4, 0.13, 0.11, 0.13), 0.09);
            d = smin(d, ball(x, y, z, 0, -0.62, 0.45, 0.13), 0.12);
            d = smin(d, rod(ax, y, z, 0.07, 0.29, 0.6, 0.31, 0.27, 0.47, 0.07), 0.07);
            d = -smin(-d, egg(ax, y, z, 0.2, 0.12, 0.76, 0.15, 0.1, 0.19), 0.06);
            d = smin(d, egg(ax, y, z, 0.2, 0.12, 0.49, 0.11, 0.06, 0.12), 0.02);
            d = smin(d, rod(x, y, z, 0, 0.22, 0.6, 0, -0.1, 0.8, 0.045, 0.075), 0.05);
            d = smin(d, ball(ax, y, z, 0.07, -0.12, 0.7, 0.05), 0.03);
            d = -smin(-d, egg(x, y, z, 0, -0.21, 0.66, 0.05, 0.05, 0.06), 0.04);
            d = smin(d, egg(x, y, z, 0, -0.3, 0.585, 0.15, 0.034, 0.08), 0.02);
            d = smin(d, egg(x, y, z, 0, -0.395, 0.57, 0.12, 0.042, 0.08), 0.02);
            d = -smin(-d, egg(x, y, z, 0, -0.49, 0.62, 0.12, 0.035, 0.07), 0.05);
            d = smin(d, egg(ax, y, z, 0.6, 0.06, -0.1, 0.05, 0.18, 0.11), 0.05);
            d = smin(d, rod(x, y, z, 0, -0.45, -0.16, 0, -1.3, -0.24, 0.31, 0.33), 0.12);
            d = smin(d, rod(x, y, z, -0.8, -1.62, -0.24, 0.8, -1.62, -0.24, 0.3), 0.25);
            return d;
        };
        const frame = [];
        for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
            const x = sx * 0.95, y = 0.12 + sy * 1.0;
            frame.push([1, line([[x - sx * 0.25, y, 0.75], [x, y, 0.75], [x, y - sy * 0.25, 0.75]], 0.9)]);
        }
        return pick([[93, surface(f, [-1.25, -1.55, -0.95], [1.25, 1.15, 0.95], 0.034, 0.72)], [2, pick(frame)], [5, dust]]);
    },

    // Silent SOS: a location pin sending rings outwards
    pin() {
        const p = [];
        const R = 0.62, cy = 0.62, tip = -0.72, a0 = Math.asin(R / (cy - tip));
        for (let i = 0; i <= 30; i++) { const a = Math.PI / 2 - (i / 30) * (Math.PI - (Math.PI / 2 - a0)); p.push([R * Math.cos(a), cy + R * Math.sin(a)]); }
        p.push([0.004, tip]);
        const ring = () => { const r = Math.sqrt(rnd()) * 2.1, k = Math.round(r / 0.09) * 0.09, a = rnd() * TAU; return [Math.cos(a) * k, -0.95, Math.sin(a) * k, 1 + lit(0.75 * (1 - k / 2.4))]; };
        const streets = () => {
            const g = Math.round(range(-6, 6)) * 0.34, t = range(-2.1, 2.1);
            const [x, z] = rnd() < 0.5 ? [g, t] : [t, g];
            return [x, -1.02, z, lit(0.26 * (1 - Math.hypot(x, z) / 3))];
        };
        return pick([[56, lathe(p, 0.05)], [9, orb(0, 0.62, 0, 0.24, 0.98)], [22, ring], [9, streets], [4, dust]]);
    },

    // DependenSee: packages, links and a failure spreading through them
    graph() {
        const nodes = [[-1.45, 0, 0, 0.13]], links = [];
        const levels = [5, 9, 12, 9];
        let prev = [0];
        levels.forEach((n, l) => {
            const now = [];
            for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU + l * 0.7, r = [0.62, 1.0, 1.12, 0.75][l] * range(0.72, 1.1);
                nodes.push([-0.85 + l * 0.66 + range(-0.12, 0.12), Math.cos(a) * r, Math.sin(a) * r, range(0.035, 0.085)]);
                now.push(nodes.length - 1);
            }
            for (const i of now) {
                const near = prev.slice().sort((p, q) => Math.hypot(nodes[p][1] - nodes[i][1], nodes[p][2] - nodes[i][2]) - Math.hypot(nodes[q][1] - nodes[i][1], nodes[q][2] - nodes[i][2]));
                for (const j of near.slice(0, l && rnd() < 0.55 ? 2 : 1)) links.push([j, i]);
            }
            prev = now;
        });
        return pick([
            ...nodes.map((n) => [n[3] * 9 + 0.15, orb(n[0], n[1], n[2], n[3], 0.95)]),
            ...links.map(([a, b]) => {
                const p = nodes[a], q = nodes[b], pts = [];
                for (let i = 0; i <= 10; i++) { const k = i / 10, s = k * k * (3 - 2 * k); pts.push([mix(p[0], q[0], k), mix(p[1], q[1], s), mix(p[2], q[2], s)]); }
                return [0.62, line(pts, 0.36)];
            }),
            [2, dust]
        ]);
    },

    // ResiliMesh: a river, a hillside and radio hops to the rescue post
    terrain() {
        const h = (x, z) => {
            const ridge = Math.exp(-((x - 0.25) ** 2) / 0.32 - (z + 0.15) ** 2 / 0.55) * 1.35;
            const n = Math.abs(Math.sin(x * 4.1 + z * 2.3)) * 0.2 + Math.abs(Math.sin(x * 7.7 - z * 5.1)) * 0.1 + Math.sin(x * 15 + z * 11) * 0.025;
            const back = Math.exp(-((x + 1.0) ** 2) / 0.35 - (z + 1.1) ** 2 / 0.18) * 0.8 + Math.exp(-((x - 1.5) ** 2) / 0.3 - (z + 1.2) ** 2 / 0.2) * 0.75;
            return -0.75 + ridge * (0.75 + n * 1.5) + back * (0.8 + n) + n * 0.35 - Math.exp(-((x + 1.25 + Math.sin(z * 2) * 0.15) ** 2) / 0.09) * 0.45;
        };
        const land = () => {
            const x = range(-2.1, 2.1), row = rnd() < 0.78, z = row ? Math.round(range(-1.5, 1.3) / 0.062) * 0.062 : range(-1.5, 1.3), y = h(x, z);
            const s = (h(x + 0.02, z) - y) / 0.02;
            return [x, y, z, lit((0.12 + 0.3 * clamp(0.5 + s * 0.35, 0, 1) + 0.42 * clamp((y + 0.35) / 1.2, 0, 1)) * (row ? 1.1 : 0.6))];
        };
        const river = () => { const z = range(-1.5, 1.3), x = -1.25 - Math.sin(z * 2) * 0.15 + range(-0.27, 0.27); return [x, -0.8, z, 2 + range(0.35, 0.85)]; };
        const posts = [[-0.78, 0.35], [0.25, -0.15], [1.45, 0.55]].map(([x, z]) => [x, h(x, z), z]);
        const tops = posts.map(([x, y, z]) => [x, y + 0.42, z]);
        const arc = (a, b) => { const p = []; for (let i = 0; i <= 24; i++) { const k = i / 24; p.push([mix(a[0], b[0], k), mix(a[1], b[1], k) + Math.sin(k * Math.PI) * 0.42, mix(a[2], b[2], k)]); } return line(p, 0.7, 1, 0.006); };
        return pick([[70, land], [12, river], ...posts.map((p, i) => [1.1, line([p, tops[i]], 0.8)]), ...tops.map((t) => [1.4, orb(...t, 0.055, 0.98)]), [3, arc(tops[0], tops[1])], [3, arc(tops[1], tops[2])], [4, dust]]);
    },

    // Sign Language Glove: a hand with a sensor along each finger
    hand() {
        const up = [[-0.33, 0.1, -0.42, 1.12, 0.105], [0.32, 0.06, 0.44, 0.86, 0.09]];
        const folded = [[-0.11, 0.17, 0.11], [0.11, 0.15, 0.105]];
        const f = (x, y, z) => {
            let d = box(x, y, z, 0, -0.32, 0, 0.43, 0.5, 0.15, 0.14);
            for (const [ax, ay, bx, by, r] of up) d = smin(d, rod(x, y, z, ax, ay, 0, bx, by, 0.05, r * 1.1, r * 0.86), 0.05);
            for (const [ax, ay, r] of folded) {
                d = smin(d, rod(x, y, z, ax, ay, 0.02, ax, ay + 0.17, 0.22, r), 0.04);
                d = smin(d, rod(x, y, z, ax, ay + 0.17, 0.22, ax * 0.9, ay - 0.16, 0.31, r * 0.95), 0.025);
                d = smin(d, rod(x, y, z, ax * 0.9, ay - 0.16, 0.31, ax * 0.85, ay - 0.36, 0.22, r * 0.88), 0.025);
            }
            d = smin(d, rod(x, y, z, -0.3, -0.52, 0.05, -0.72, -0.16, 0.12, 0.15, 0.12), 0.1);
            d = smin(d, rod(x, y, z, -0.72, -0.16, 0.12, -1.02, 0.06, 0.13, 0.12, 0.095), 0.05);
            return smin(d, rod(x, y, z, 0, -0.75, 0, 0, -1.45, -0.02, 0.27, 0.3), 0.12);
        };
        const wires = up.map(([ax, ay, bx, by]) => [2, line([[bx, by, 0.16], [ax, ay, 0.15], [ax * 0.5, -0.35, 0.18], [ax * 0.4, -0.62, 0.2]], 0.9, 1)]);
        for (const [ax, ay] of folded) wires.push([1.4, line([[ax * 0.9, ay - 0.16, 0.43], [ax * 0.85, ay - 0.42, 0.32], [ax * 0.7, -0.4, 0.18], [ax * 0.6, -0.62, 0.2]], 0.9, 1)]);
        wires.push([2, line([[-1.0, 0.06, 0.24], [-0.7, -0.16, 0.25], [-0.3, -0.48, 0.21], [-0.2, -0.62, 0.2]], 0.9, 1)]);
        const board = () => { const x = range(-0.24, 0.24), y = range(-0.9, -0.62), e = rnd() < 0.5; return [e ? (rnd() < 0.5 ? -0.24 : 0.24) : x, e ? y : (rnd() < 0.5 ? -0.9 : -0.62), range(0.19, 0.24), 0.95]; };
        return pick([[80, surface(f, [-1.2, -1.4, -0.4], [0.75, 1.35, 0.5], 0.032, 0.6)], ...wires, [2.2, board], [5, dust]]);
    },

    // Echolocate: a room that only appears when the sound reaches it
    room() {
        const g = 0.085, snap = (v) => Math.round(v / g) * g;
        const floor = () => { const a = rnd() < 0.5; const x = range(-1.9, 1.0), z = range(-0.9, 0.9); return [a ? snap(x) : x, -0.9, a ? z : snap(z), range(0.3, 0.6)]; };
        const wall = () => { const a = rnd() < 0.5; const x = range(-1.9, 1.9), y = range(-0.9, 0.95); return x > -0.1 && x < 0.55 && y < 0.5 ? [rnd() < 0.5 ? -0.1 : 0.55, y, -0.9, 0.9] : [a ? snap(x) : x, a ? y : snap(y), -0.9, range(0.22, 0.5)]; };
        const stairs = () => { const i = Math.floor(rnd() * 5), z = range(-0.9, 0.9), t = rnd(); return rnd() < 0.55 ? [1.0 + i * 0.18 + t * 0.18, -0.9 - i * 0.13, rnd() < 0.5 ? z : snap(z), 0.75] : [1.0 + i * 0.18, -0.9 - (i ? i - 1 : 0) * 0.13 - (i ? t * 0.13 : 0), z, 0.95]; };
        const crate = (cx, cz, s, h) => () => {
            const p = [range(-s, s), range(0, h), range(-s, s)], k = Math.floor(rnd() * 3);
            p[k] = k === 1 ? h : (rnd() < 0.5 ? -s : s);
            if (rnd() < 0.5) { const q = k === 0 ? 2 : 0; p[q] = rnd() < 0.5 ? -s : s; }
            return [cx + p[0], -0.9 + p[1], cz + p[2], range(0.5, 0.95)];
        };
        const f = (x, y, z) => {
            let d = egg(x, y, z, -1.05, 0.52, 0, 0.13, 0.16, 0.13);
            d = smin(d, rod(x, y, z, -1.05, 0.22, 0, -1.07, -0.12, 0, 0.16, 0.13), 0.06);
            for (const s of [-1, 1]) {
                d = smin(d, rod(x, y, z, -1.07, -0.15, s * 0.07, -1.05 + s * 0.17, -0.85, s * 0.09, 0.085, 0.055), 0.05);
                d = smin(d, rod(x, y, z, -1.05, 0.24, s * 0.18, -1.05 - s * 0.16, -0.12, s * 0.24, 0.055, 0.045), 0.05);
            }
            return d;
        };
        const person = surface(f, [-1.5, -0.95, -0.4], [-0.6, 0.75, 0.4], 0.03, 0.5);
        return pick([[24, floor], [24, wall], [11, stairs], [8, crate(0.1, 0.42, 0.2, 0.5)], [6, crate(0.62, -0.5, 0.17, 0.85)], [22, () => { const p = person(); p[3] = 1 + lit(p[3] * 1.2); return p; }], [3, dust]]);
    },

    // NexGrade: a graduation cap
    cap() {
        const face = (y, w) => () => {
            const grid = rnd() < 0.6; let u = range(-1, 1), v = range(-1, 1);
            if (grid) { if (rnd() < 0.5) u = Math.round(u / 0.1) * 0.1; else v = Math.round(v / 0.1) * 0.1; }
            return [(u - v) * 0.86, y + 0.02 * Math.sin(u * 3), (u + v) * 0.86, lit(w * (0.55 + 0.45 * (1 - Math.abs(u + v) / 2)) * (grid ? 1.1 : 0.6))];
        };
        const rim = () => { const s = Math.floor(rnd() * 4), t = range(-1, 1), [u, v] = [[t, -1], [1, t], [t, 1], [-1, t]][s]; return [(u - v) * 0.86, range(0.3, 0.38), (u + v) * 0.86, 0.95]; };
        const base = lathe([[0.62, 0.3], [0.66, -0.05], [0.7, -0.42]], 0.045);
        const cord = line([[0, 0.42, 0], [0.7, 0.42, 0.55], [1.02, 0.36, 0.82], [1.08, 0.1, 0.87], [1.08, -0.35, 0.87]], 0.98, 1, 0.012);
        const tassel = () => { const t = rnd(), a = rnd() * TAU, r = 0.05 + t * 0.07; return [1.08 + Math.cos(a) * r, -0.35 - t * 0.45, 0.87 + Math.sin(a) * r, 1 + range(0.55, 0.98)]; };
        return pick([[34, face(0.38, 0.8)], [8, face(0.3, 0.3)], [5, rim], [24, base], [4, cord], [5, tassel], [2, orb(0, 0.43, 0, 0.05, 0.98)], [5, dust]]);
    },

    // BiLi-Fair: light sweeping over a newborn under the hood
    hood() {
        const f = (x, y, z) => {
            const az = Math.abs(z);
            let d = egg(x, y, z, -0.56, -0.32, 0, 0.29, 0.27, 0.25);
            d = smin(d, egg(x, y, az, -0.5, -0.28, 0.1, 0.09, 0.2, 0.09), 0.08);
            d = smin(d, ball(x, y, z, -0.49, -0.045, 0, 0.03), 0.04);
            d = smin(d, egg(x, y, az, -0.53, -0.32, 0.255, 0.05, 0.07, 0.025), 0.02);
            const wrap = rod(x, y * 1.15 + 0.06, z * 0.92, -0.2, -0.4, 0, 0.62, -0.43, 0, 0.27, 0.13);
            const fold = Math.abs(x * 0.55 - z - 0.02);
            return smin(d, wrap - 0.016 * Math.max(0, 1 - fold * 22), 0.03);
        };
        const shell = () => { const rib = rnd() < 0.62, x = rib ? Math.round(range(-1.15, 1.15) / 0.23) * 0.23 : range(-1.15, 1.15), a = rib ? rnd() * Math.PI : Math.round(rnd() * 12) / 12 * Math.PI; return [x, -0.68 + Math.sin(a) * 1.35, Math.cos(a) * 0.92, lit(0.3 + 0.35 * Math.sin(a))]; };
        const bed = () => { const x = range(-1.15, 1.15), z = range(-0.92, 0.92); return rnd() < 0.5 ? [x, -0.68, Math.round(z / 0.115) * 0.115, 0.28] : [rnd() < 0.5 ? -1.15 : 1.15, -0.68, z, 0.6]; };
        const lamp = () => [range(-0.3, 0.3), 0.6 + range(-0.03, 0.03), range(-0.12, 0.12), 0.98];
        const rays = () => { const t = Math.sqrt(rnd()), k = Math.round(range(-7, 7)); return [k * 0.035 + k * 0.075 * t, 0.58 - t * 0.95, range(-0.1, 0.1) + range(-0.35, 0.35) * t, 1 + lit(0.6 * (1 - t * 0.7))]; };
        return pick([[56, surface(f, [-0.95, -0.67, -0.5], [0.95, 0.02, 0.5], 0.02, 0.55)], [15, shell], [7, bed], [4, lamp], [8, rays], [5, dust]]);
    },

    // Hackathons: the trophy
    trophy() {
        const cup = lathe([[0.02, -0.12], [0.2, -0.08], [0.42, 0.12], [0.56, 0.42], [0.62, 0.8], [0.64, 1.02], [0.68, 1.06], [0.6, 1.06], [0.56, 0.8], [0.45, 0.4], [0.05, 0.05]], 0.04);
        const stem = lathe([[0.09, -0.12], [0.06, -0.3], [0.13, -0.42], [0.07, -0.52], [0.1, -0.68], [0.34, -0.8], [0.36, -0.86]], 0.03);
        const base = lathe([[0.44, -0.86], [0.46, -1.22], [0.54, -1.24], [0.54, -1.34], [0.02, -1.34]], 0.045);
        const handle = () => { const a = range(-1.75, 1.55), b = rnd() * TAU, r = 0.042, s = rnd() < 0.5 ? -1 : 1, R = 0.33 + Math.cos(b) * r; return [s * (0.62 + Math.cos(a) * R * 0.95), 0.56 + Math.sin(a) * R, Math.sin(b) * r, lit(0.35 + 0.6 * Math.max(0, Math.cos(b - 0.8)))]; };
        const confetti = () => { const a = rnd() * TAU, r = range(0.75, 1.45); return [Math.cos(a) * r, range(-1.6, 1.6), Math.sin(a) * r * 0.7, 1 + range(0.3, 0.98)]; };
        const star = () => { const i = Math.floor(rnd() * 10), p = (k) => { const a = k / 10 * TAU + Math.PI / 2, r = k % 2 ? 0.075 : 0.18; return [Math.cos(a) * r, 0.58 + Math.sin(a) * r]; }, [a, b] = [p(i), p(i + 1)], t = rnd(); return [mix(a[0], b[0], t), mix(a[1], b[1], t), 0.62, 0.98]; };
        return pick([[48, cup], [12, stem], [16, base], [9, handle], [4, star], [8, confetti], [3, dust]]);
    },

    // Skills: a chip with signals leaving every pin
    chip() {
        const parts = [];
        const S = 0.55;
        for (let side = 0; side < 4; side++) for (let i = 0; i < 9; i++) {
            const o = (i - 4) * 0.12, bend = (Math.abs(i - 4)) * 0.11, out = 0.7 + bend * 0.75, sp = o * 2.05;
            const p = [[S, o], [S + 0.14 + 0.4 * (0.45 - bend), o], [S + 0.14 + 0.4 * (0.45 - bend) + Math.abs(sp - o), sp], [out + 0.75, sp]];
            const turn = ([x, z]) => { const c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side]; return [x * c - z * s, -0.06, x * s + z * c]; };
            const q = p.map(turn);
            parts.push([1, line(q, 0.6, 1, 0.005)], [0.55, orb(...q[3], 0.035, 0.98)]);
            parts.push([0.35, line([turn([S, o]), turn([S + 0.09, o])], 0.98, 0, 0.018)]);
        }
        const body = () => {
            const k = rnd();
            if (k < 0.55) { const a = rnd() < 0.5; let x = range(-S, S), z = range(-S, S); if (a) x = Math.round(x / 0.055) * 0.055; else z = Math.round(z / 0.055) * 0.055; return [x, 0.1, z, 0.34]; }
            const e = rnd() < 0.5 ? -S : S, t = range(-S, S), y = k < 0.8 ? 0.1 : range(-0.08, 0.1);
            return rnd() < 0.5 ? [e, y, t, 0.9] : [t, y, e, 0.9];
        };
        const core = () => { const x = range(-0.26, 0.26), z = range(-0.26, 0.26), s = 0.065; return [Math.round(x / s) * s + range(-0.02, 0.02), 0.13, Math.round(z / s) * s + range(-0.02, 0.02), 2 + range(0.6, 0.98)]; };
        return pick([...parts, [20, body], [9, core], [4, dust]]);
    },

    // Contact: a calm sea that runs to the horizon
    sea() {
        return () => {
            if (rnd() < 0.05) return dust();
            const z = 2.6 - Math.pow(rnd(), 0.8) * 8.5, row = rnd() < 0.75;
            return [range(-1, 1) * (3.4 - z * 0.75), -0.95, row ? Math.round(z / 0.09) * 0.09 : z, range(0.25, 0.75)];
        };
    }
};

onmessage = ({ data: { count, names } }) => {
    for (const name of names) {
        const sample = shapes[name](), out = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) out.set(sample(), i * 4);
        postMessage({ name, points: out }, [out.buffer]);
    }
};
