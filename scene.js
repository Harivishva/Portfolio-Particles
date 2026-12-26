// The 3D backdrop: one swarm of particles that reshapes itself as the page scrolls. Plain WebGL 2, no libraries.
function start3D() {
    const canvas = document.getElementById("scene");
    const sections = [...document.querySelectorAll("[data-shape]")];
    const root = document.documentElement;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) return plain3D();

    // Colours run shadow, middle, highlight. "turn" is the resting angle, "size" the scale, "kind" picks the motion in the shader.
    const LOOK = {
        portrait: { kind: 0, turn: [0, 0], size: .92, sway: 0.16, colors: ["#4a1c0a", "#e8853a", "#fff0d8"] },
        head: { kind: 1, turn: [0.04, -0.55], size: 1.12, sway: 0.34, colors: ["#06303f", "#34c3dc", "#eafdff"] },
        pin: { kind: 2, turn: [0.3, 0.35], size: 1.02, sway: 0.5, colors: ["#4d0a14", "#ff4438", "#ffe0b8"] },
        graph: { kind: 3, turn: [0.12, -0.35], size: 0.9, sway: 0.6, colors: ["#0b3a2c", "#3fdc92", "#f3ffd6"] },
        terrain: { kind: 4, turn: [0.42, -0.28], size: 0.84, reach: .255, sway: 0.4, colors: ["#143349", "#5cb0cf", "#fff3d6"] },
        hand: { kind: 5, turn: [0.02, -0.12], size: 1.1, sway: 0.45, colors: ["#46102f", "#ff6fa3", "#ffeef2"] },
        room: { kind: 6, turn: [0.4, -0.42], size: 0.86, reach: .25, sway: 0.25, colors: ["#0c1750", "#4f74ff", "#e6edff"] },
        cap: { kind: 7, turn: [0.36, -0.2], size: 0.86, sway: 0.5, colors: ["#2a0f58", "#9a5cff", "#ffd9fa"] },
        hood: { kind: 8, turn: [0.44, -0.45], size: 1.08, sway: 0.4, colors: ["#063a38", "#2fd0b8", "#fff4b8"] },
        trophy: { kind: 9, turn: [0.12, 0], size: 1.1, sway: 0.9, colors: ["#4a2703", "#ffae2b", "#fff5cf"] },
        chip: { kind: 10, turn: [0.72, 0.5], size: 0.8, reach: .29, sway: 0.5, colors: ["#3b1a0a", "#f0803a", "#fff0d8"] },
        sea: { kind: 11, turn: [0.1, 0], size: 1, sway: 0.08, colors: ["#14264a", "#e08a4a", "#ffeeda"] }
    };
    const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

    const POINTS = `#version 300 es
    precision highp float;
    layout(location=0) in vec4 a;
    layout(location=1) in vec4 b;
    uniform mat4 uA, uB, uProj;
    uniform int uKindA, uKindB;
    uniform vec3 uColA[3], uColB[3];
    uniform float uMix, uTime, uScale, uIntro, uRush;
    uniform vec3 uPointer;
    uniform float uAspect;
    out vec3 vColor;

    vec4 hash(float n) { return fract(sin(vec4(n, n + 1.7, n + 3.1, n + 5.3)) * vec4(43758.5453, 22578.1459, 19642.3490, 31415.9265)); }
    vec3 flow(vec3 p, float t) {
        return vec3(sin(p.y * 1.7 + t) + cos(p.z * 2.3 - t * .7), sin(p.z * 1.9 + t * .8) + cos(p.x * 2.1 + t), sin(p.x * 1.5 - t * .9) + cos(p.y * 2.4 + t * .6));
    }
    float band(float d, float k) { return exp(-d * d * k); }

    // Every project gets its own behaviour
    vec4 live(int kind, vec4 q, vec4 h) {
        vec3 p = q.xyz; float tag = floor(q.w), w = fract(q.w), t = uTime;
        if (kind == 0) { p += flow(p * 2.2, t * .5) * .012; w *= .92 + .16 * sin(t * 1.5 + h.x * 40.); }
        else if (kind == 1) { float s = sin(t * .75) * 1.25 - .15; w = w * .85 + band(p.y - s, 700.) * .9 + smoothstep(.3, 0., p.y - s) * step(s, p.y) * w * .8; }
        else if (kind == 2) {
            if (tag > .5) { float r = length(p.xz); w *= .18 + 1.9 * pow(.5 + .5 * sin(r * 7. - t * 3.2), 8.); }
            else if (p.y > -.9) p.y += .07 * sin(t * 1.7);
        }
        else if (kind == 3) { float r = length(p - vec3(-1.45, 0., 0.)), f = mod(t * .75, 4.6); w = w * .7 + band(r - f, 26.) * 1.1; p += flow(p * .8, t * .4) * .02; }
        else if (kind == 4) {
            if (tag > 1.5) { p.y += .035 * sin(p.z * 9. + t * 2.2) + .02 * sin(p.x * 17. - t * 1.7); w *= .8 + .5 * sin(p.z * 9. + t * 2.2); }
            else if (tag > .5) w = .16 + 1.3 * band(p.x - mix(-1., 1.7, fract(t * .33)), 60.);
        }
        else if (kind == 5) {
            if (tag > .5) w = .4 + .9 * pow(.5 + .5 * sin(q.y * 9. + t * 5.), 6.);
        }
        else if (kind == 6) {
            float r = length(p - vec3(-1.05, 0., 0.)), f = mod(t * 1.15, 4.4), wake = f - r;
            float glow = band(wake, 110.) * 1.5 + step(0., wake) * exp(-wake * 1.15) * .75;
            w = tag > .5 ? w * .9 : w * (.07 + glow);
        }
        else if (kind == 7) {
            p.y += .05 * sin(t * 1.3) * step(tag, 1.5);
            if (tag > .5 && tag < 1.5 && p.y < .4) { float k = (.4 - p.y); p.x += sin(t * 1.8) * k * k * .22; p.z += cos(t * 1.4) * k * k * .14; }
        }
        else if (kind == 8) {
            float s = sin(t * .9) * .7;
            if (tag > .5) w *= .35 + 1.4 * band(p.x - s, 14.); else w = w * .8 + band(p.x - s, 40.) * .4 * step(-.66, p.y) * step(p.y, .05);
        }
        else if (kind == 9) {
            if (tag > .5) { p.y = mod(p.y - t * (.12 + h.y * .22) + 1.6, 3.2) - 1.6; p.x += sin(t + h.z * 9.) * .08; w *= .4 + .6 * abs(sin(t * 3. + h.x * 20.)); }
            else w += pow(max(0., sin(t * 1.2 + h.x * 90.)), 60.) * .9 + band(p.y + p.x * .6 - mod(t * 1.1, 5.) + 2., 30.) * .35;
        }
        else if (kind == 10) {
            if (tag > 1.5) w *= .3 + .9 * step(.45, fract(sin(floor(p.x * 15.4) * 12.9 + floor(p.z * 15.4) * 78.2 + floor(t * 2.5)) * 437.5));
            else if (tag > .5) { float r = max(abs(p.x), abs(p.z)); w = .2 + 1.2 * pow(.5 + .5 * sin(r * 6. - t * 3. + floor(atan(p.z, p.x) * 6.) * 2.4), 14.); }
        }
        else {
            float e = sin(p.x * .9 + t * .7) * .16 + sin(p.z * 1.4 - t * .9 + p.x * .5) * .13 + sin(p.x * 2.7 - p.z * 2.1 + t * 1.3) * .05;
            p.y += e * step(p.y, -.9); w = w * (.55 + e * 2.2) ;
        }
        return vec4(p, max(w, 0.));
    }
    vec3 ramp(vec3 c[3], float w) { return w < .5 ? mix(c[0], c[1], w * 2.) : mix(c[1], c[2], min(w * 2. - 1., 1.)); }

    void main() {
        vec4 h = hash(float(gl_VertexID) * .731);
        vec4 A = live(uKindA, a, h), B = live(uKindB, b, h);
        float k = smoothstep(h.x * .42, h.x * .42 + .58, uMix), fly = sin(k * 3.14159);
        vec3 p = mix((uA * vec4(A.xyz, 1.)).xyz, (uB * vec4(B.xyz, 1.)).xyz, k);
        // In flight the swarm swirls, and part of it rushes past the viewer
        float turn = fly * (.9 + h.y * 1.3);
        p.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p.xz;
        p += (flow(p * .9 + h.xyz * .6, uTime * .35) * .4 + (h.yzw - .5) * .2) * fly;
        p.z += fly * h.w * h.w * 3.1;
        // Opening: gather out of the dark
        float g = 1. - smoothstep(h.y * .45, h.y * .45 + .55, uIntro);
        p = mix(p, (h.xyz - .5) * vec3(11., 7., 7.) + flow(h.xyz * 5., uTime * .3) * .4, g * g * (3. - 2. * g));

        float w = mix(A.w, B.w, k);
        vec4 v = vec4(p.xy, p.z - 5.2, 1.);
        vec4 c = uProj * v;
        vec2 s = c.xy / c.w, d = (s - uPointer.xy) * vec2(uAspect, 1.);
        float near = exp(-dot(d, d) * 26.) * uPointer.z;
        vec2 away = normalize(d + 1e-4) * near * (.05 + .1 * h.z);
        c.xy += (away + vec2(-d.y, d.x) * near * .35) / vec2(uAspect, 1.) * c.w;

        // Lens blur: points off the focal plane grow and fade
        float off = abs(p.z) - 1.1, blur = 1. + max(off, 0.) * 1.5 + fly * .5;
        float size = (.0082 + .016 * pow(h.z, 14.)) * uScale / -v.z * blur;
        float px = max(size, 1.35);
        vec3 col = mix(ramp(uColA, A.w), ramp(uColB, B.w), k);
        vColor = col * (.13 + w * 1.05 + near * .5) * (1. + fly * .25) / (blur * blur) * min(1., size * size / (px * px) + .25);
        vColor *= smoothstep(.25, 1.1, -v.z) * (1. - g * .45);
        gl_Position = c; gl_PointSize = min(px, 60.);
    }`;
    const DOT = `#version 300 es
    precision highp float; in vec3 vColor; out vec4 o;
    void main() { float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); o = vec4(vColor * a * (.6 + a), 1.); }`;
    const QUAD = `#version 300 es
    out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
    const BLUR = `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
    void main() {
        vec3 c = texture(uTex, uv).rgb * .1964;
        c += (texture(uTex, uv + uDir * 1.41).rgb + texture(uTex, uv - uDir * 1.41).rgb) * .2969;
        c += (texture(uTex, uv + uDir * 3.29).rgb + texture(uTex, uv - uDir * 3.29).rgb) * .0945;
        c += (texture(uTex, uv + uDir * 5.18).rgb + texture(uTex, uv - uDir * 5.18).rgb) * .0104;
        o = vec4(c, 1.);
    }`;
    const FINAL = `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D uTex, uSoft, uWide; uniform vec3 uTint; uniform vec2 uCenter; uniform float uAspect, uTime; out vec4 o;
    void main() {
        vec2 d = (uv - uCenter) * vec2(uAspect, 1.);
        vec3 c = vec3(.0022, .0024, .0036) + uTint * exp(-dot(d, d) * 3.6) * .03;
        c += texture(uTex, uv).rgb + texture(uSoft, uv).rgb * .38 + texture(uWide, uv).rgb * .34;
        c = 1. - exp(-c * 1.35);
        vec2 e = uv - .5; c *= 1. - dot(e, e) * .7;
        c = pow(c, vec3(1. / 2.2));
        c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022;
        o = vec4(c, 1.);
    }`;

    const program = (vs, fs) => {
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(type);
            gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        }
        gl.linkProgram(p);
        const u = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const n = gl.getActiveUniform(p, i).name;
            u[n.replace("[0]", "")] = gl.getUniformLocation(p, n);
        }
        return { p, u };
    };
    let points, blur, final;
    try { points = program(POINTS, DOT); blur = program(QUAD, BLUR); final = program(QUAD, FINAL); }
    catch (error) { console.error(error); return plain3D(); }

    const hdr = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    const target = () => ({ tex: gl.createTexture(), fbo: gl.createFramebuffer(), w: 0, h: 0 });
    const sizeTarget = (t, w, h) => {
        t.w = Math.max(1, w | 0); t.h = Math.max(1, h | 0);
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, t.w, t.h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    };
    const full = target(), half = [target(), target()], soft = [target(), target()], wide = [target(), target()];

    /* ---------- shapes ---------- */
    const small = Math.min(screen.width, screen.height) < 700;
    const COUNT = small ? 30000 : 100000;
    let drawn = COUNT, sharpness = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.5);
    const buffers = {};
    const store = (name, data) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        buffers[name] = b;
        if (name === "portrait") { started = performance.now(); root.classList.add("live"); }
        wake();
    };
    let started = 0;

    // The portrait comes from a small map: red is brightness, green is depth, blue is the silhouette
    const map = new Image();
    map.onload = () => {
        const c = document.createElement("canvas"), n = c.width = c.height = map.width;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(map, 0, 0);
        const px = x.getImageData(0, 0, n, n).data, out = new Float32Array(COUNT * 4);
        for (let i = 0; i < COUNT;) {
            if (Math.random() < 0.05) {
                out.set([(Math.random() - .5) * 9, (Math.random() - .5) * 5, Math.random() * -4 + 1.5, Math.random() * .3], i++ * 4);
                continue;
            }
            const u = Math.random() * n, v = Math.random() * n, k = ((v | 0) * n + (u | 0)) * 4;
            const light = px[k] / 255, mask = px[k + 2] / 255;
            const w = light;
            if (Math.random() > mask * (.07 + w * 1.3)) continue;
            out.set([(u / n - .47) * 3.5, (.5 - v / n) * 3.5, (px[k + 1] / 255 - .4) * 1.15 + (Math.random() - .5) * .03, Math.min(.98, .03 + Math.pow(w, 1.35) * 1.1)], i++ * 4);
        }
        store("portrait", out);
    };
    map.src = "Assets/portrait-map.png";
    const worker = new Worker("shapes.js");
    worker.onmessage = ({ data }) => store(data.name, data.points);
    worker.postMessage({ count: COUNT, names: sections.map((s) => s.dataset.shape).filter((n, i, all) => n !== "portrait" && all.indexOf(n) === i) });

    /* ---------- scroll position to shape ---------- */
    let marks = [], vh = 1, vw = 1;
    const measure = () => {
        vw = innerWidth; vh = innerHeight;
        marks = sections.map((s) => s.getBoundingClientRect().top + scrollY);
        const w = Math.round(canvas.clientWidth * sharpness), h = Math.round(canvas.clientHeight * sharpness);
        if (w !== canvas.width || h !== canvas.height) {
            canvas.width = w; canvas.height = h;
            sizeTarget(full, w, h);
            half.forEach((t) => sizeTarget(t, w / 2, h / 2));
            soft.forEach((t) => sizeTarget(t, w / 4, h / 4));
            wide.forEach((t) => sizeTarget(t, w / 8, h / 8));
        }
        wake();
    };
    const smooth = (t) => t * t * (3 - 2 * t);
    const clamp = (t) => Math.min(1, Math.max(0, t));
    const goal = () => {
        let s = 0;
        for (let i = 1; i < marks.length; i++) s += clamp((vh * .98 - (marks[i] - scrollY)) / (vh * .82));
        return s;
    };

    /* ---------- drawing ---------- */
    const matrix = (name, first, side, along, now) => {
        const L = LOOK[name], worldH = 3.785, worldW = worldH * vw / vh;
        let scale = L.size, x = 0, y = 0;
        if (first) { scale = 1.02; y = .26; }
        else if (name === "sea") { y = .1; }
        else { scale *= Math.min(1, worldW * .155); x = side * worldW * (L.reach || .23); }
        const ry = L.turn[1] + along * L.sway + mouse.x * .2 + (calm.matches ? 0 : Math.sin(now * .35) * L.sway * .22);
        const rx = L.turn[0] - mouse.y * .12;
        const cy = Math.cos(ry) * scale, sy = Math.sin(ry) * scale, cx = Math.cos(rx), sx = Math.sin(rx);
        return { m: [cy, sx * sy, -cx * sy, 0, 0, cx * scale, sx * scale, 0, sy, -sx * cy, cx * cy, 0, x, y, 0, 1], x, y };
    };
    const pass = (to, from, dx, dy) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h);
        gl.bindTexture(gl.TEXTURE_2D, from.tex);
        gl.uniform2f(blur.u.uDir, dx / to.w, dy / to.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
    addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; mouse.tx = e.clientX / vw * 2 - 1; mouse.ty = 1 - e.clientY / vh * 2; mouse.ton = 1; });
    document.addEventListener("pointerleave", () => { mouse.ton = 0; });

    const vao = gl.createVertexArray();
    let at = 0, last = 0, clock = 4, slow = 0, frames = 0, active = -1, queued = false, settled = false;
    const paint = (now) => {
        const real = (now - last) / 1000 || .016, dt = Math.min(.05, real);
        last = now;
        if (!calm.matches) clock += dt;
        const want = calm.matches ? Math.round(goal()) : goal();
        at = calm.matches || !settled ? want : at + (want - at) * (1 - Math.exp(-dt * 5.5));
        settled = true;
        for (const [k, t] of [["x", "tx"], ["y", "ty"], ["on", "ton"]]) mouse[k] += ((calm.matches ? 0 : mouse[t]) - mouse[k]) * (1 - Math.exp(-dt * 6));

        const i = Math.min(sections.length - 1, Math.floor(at)), j = Math.min(sections.length - 1, i + 1), mixing = smooth(at - i);
        const have = (n) => { while (n > 0 && !buffers[sections[n].dataset.shape]) n--; return n; };
        const ia = have(i), ib = have(j);
        const info = (n) => {
            const s = sections[n], name = s.dataset.shape;
            const along = clamp((scrollY + vh - marks[n]) / (s.offsetHeight + vh)) * 2 - 1;
            return { name, ...matrix(name, n === 0, Number(s.dataset.side || 1), along, clock), colors: LOOK[name].colors.map(rgb) };
        };
        const A = info(ia), B = info(ib);
        const near = Math.round(at);
        if (near !== active) {
            active = near;
            const c = LOOK[sections[near].dataset.shape].colors;
            root.style.setProperty("--glow", c[1]); root.style.setProperty("--spark", c[2]);
            document.querySelectorAll(".rail a").forEach((a) => a.toggleAttribute("aria-current", a.hash === "#" + sections[near].id));
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, full.fbo); gl.viewport(0, 0, full.w, full.h);
        gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        if (buffers.portrait && buffers[A.name] && buffers[B.name]) {
            gl.useProgram(points.p); gl.bindVertexArray(vao);
            [A, B].forEach((s, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffers[s.name]); gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 4, gl.FLOAT, false, 0, 0); });
            const u = points.u, f = 1 / Math.tan(Math.PI / 9), aspect = full.w / full.h;
            gl.uniformMatrix4fv(u.uA, false, A.m); gl.uniformMatrix4fv(u.uB, false, B.m);
            gl.uniformMatrix4fv(u.uProj, false, [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.004, -1, 0, 0, -.04, 0]);
            gl.uniform1i(u.uKindA, LOOK[A.name].kind); gl.uniform1i(u.uKindB, LOOK[B.name].kind);
            gl.uniform3fv(u.uColA, A.colors.flat()); gl.uniform3fv(u.uColB, B.colors.flat());
            gl.uniform1f(u.uMix, ia === ib ? 0 : mixing); gl.uniform1f(u.uTime, clock); gl.uniform1f(u.uScale, full.h * 1.4 * Math.sqrt(COUNT / drawn));
            gl.uniform1f(u.uIntro, calm.matches ? 1 : clamp((now - started) / 2600)); gl.uniform1f(u.uAspect, aspect);
            gl.uniform3f(u.uPointer, mouse.x, mouse.y, mouse.on);
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
            gl.drawArrays(gl.POINTS, 0, drawn);
            gl.disable(gl.BLEND);
            gl.bindVertexArray(null);
        }

        gl.useProgram(blur.p); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(blur.u.uTex, 0);
        pass(half[1], full, .7, 0); pass(half[0], half[1], 0, .7); pass(soft[1], half[0], 1, 0); pass(soft[0], soft[1], 0, 1);
        pass(wide[1], soft[0], 1, 0); pass(wide[0], wide[1], 0, 1); pass(wide[1], wide[0], 1.6, 0); pass(wide[0], wide[1], 0, 1.6); pass(wide[1], wide[0], 2.6, 0); pass(wide[0], wide[1], 0, 2.6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(final.p);
        [full, soft[0], wide[0]].forEach((t, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t.tex); });
        const m = ia === ib ? 0 : mixing, F = final.u, worldH = 3.785;
        gl.uniform1i(F.uTex, 0); gl.uniform1i(F.uSoft, 1); gl.uniform1i(F.uWide, 2);
        gl.uniform3fv(F.uTint, A.colors[1].map((v, n) => v + (B.colors[1][n] - v) * m));
        gl.uniform2f(F.uCenter, .5 + (A.x + (B.x - A.x) * m) / (worldH * vw / vh), .5 + (A.y + (B.y - A.y) * m) / worldH);
        gl.uniform1f(F.uAspect, vw / vh); gl.uniform1f(F.uTime, clock);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // On slower graphics chips, draw fewer points and pixels until it runs smoothly
        if (real < .2) { frames++; slow += real; }
        if (frames === 45) {
            if (slow / frames > .024 && !document.hidden) {
                if (sharpness > .85) { sharpness = Math.max(.8, sharpness * .8); measure(); }
                else if (drawn > COUNT * .4) drawn = Math.round(drawn * .75);
            }
            frames = slow = 0;
        }
    };
    const tick = (now) => { queued = false; paint(now); if (!calm.matches) wake(); };
    const wake = () => { if (!queued && root.classList.contains("three")) { queued = true; requestAnimationFrame(tick); } };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", measure);
    calm.addEventListener("change", wake);
    canvas.addEventListener("webglcontextlost", plain3D);
    new ResizeObserver(measure).observe(document.body);
    measure();
}

// Start the live 3D the first time there is room for it, and rest whenever there is not
let started3D = false, no3D = false;
function plain3D() {
    no3D = true;
    document.documentElement.classList.remove("three");
}
function check3D() {
    const room = roomFor3D.matches && !no3D;
    document.documentElement.classList.toggle("three", room);
    if (room && !started3D) { started3D = true; start3D(); }
    else if (room) dispatchEvent(new Event("resize"));
}
roomFor3D.addEventListener("change", check3D);
check3D();
