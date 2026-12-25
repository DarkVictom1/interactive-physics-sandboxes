const canvas = document.getElementById('orbitCanvas');
const ctx = canvas.getContext('2d');

const G = 1.0;
const SOFT2 = 0.02;
let running = true;
let simTime = 0;
let dt = 0.008;
let knob = 1.0;
let preset = 'two_body';
let bodies = [];
let selectedBody = 0;
let initialE = null;
let viewScale = 120;

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function worldToScreen(wx, wy) {
  const rect = canvas.parentElement.getBoundingClientRect();
  return [rect.width * 0.5 + wx * viewScale, rect.height * 0.5 - wy * viewScale];
}

function computeAcc(list) {
  const n = list.length;
  const ax = new Array(n).fill(0);
  const ay = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = list[j].x - list[i].x;
      const dy = list[j].y - list[i].y;
      const r2 = dx * dx + dy * dy + SOFT2;
      const invR3 = 1 / (r2 * Math.sqrt(r2));
      const f = G * invR3;
      ax[i] += f * list[j].m * dx;
      ay[i] += f * list[j].m * dy;
      ax[j] -= f * list[i].m * dx;
      ay[j] -= f * list[i].m * dy;
    }
  }
  return { ax, ay };
}

function energies() {
  let ke = 0, pe = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    ke += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy);
    for (let j = i + 1; j < bodies.length; j++) {
      const c = bodies[j];
      const r = Math.sqrt((c.x - b.x) ** 2 + (c.y - b.y) ** 2 + SOFT2);
      pe -= (G * b.m * c.m) / r;
    }
  }
  return { ke, pe, total: ke + pe };
}

function loadPreset(name, keepKnob = false) {
  preset = name;
  simTime = 0;
  if (!keepKnob) {
    knob = 1.0;
    document.getElementById('knobRange').value = 1.0;
    document.getElementById('knobNum').value = 1.0;
  }

  const tag = document.getElementById('hudTag');
  const desc = document.getElementById('labDesc');

  if (name === 'two_body') {
    tag.textContent = 'Two-body orbit';
    desc.textContent = 'Sweep launch speed (× v₀): 1.00 is circular, <1.00 elliptical, ≥1.41 escapes.';
    viewScale = 115;
    const vCirc = Math.sqrt(G * 4.0 / 1.8);
    bodies = [
      { name: 'Star', m: 4.0, r: 12, color: '#fbbf24', x: 0, y: 0, vx: 0, vy: 0, trail: [] },
      { name: 'Planet', m: 0.05, r: 5.5, color: '#38bdf8', x: 1.8, y: 0, vx: 0, vy: vCirc * knob, trail: [] }
    ];
  } else if (name === 'slingshot') {
    tag.textContent = 'Gravitational slingshot';
    desc.textContent = 'Sweep probe launch speed to watch the gravity assist deflect and accelerate it.';
    viewScale = 95;
    bodies = [
      { name: 'Planet', m: 2.8, r: 11, color: '#2dd4bf', x: 0, y: 0.2, vx: 0.45, vy: 0, trail: [] },
      { name: 'Probe', m: 0.01, r: 4.5, color: '#f8fafc', x: -2.6, y: -0.75, vx: 1.45 * knob, vy: 0.22, trail: [] }
    ];
  } else if (name === 'figure8') {
    tag.textContent = 'Three-body figure-8';
    desc.textContent = 'A famous periodic orbit; nudge the speed slightly off 1.00 to watch chaos unfold.';
    viewScale = 155;
    bodies = [
      { name: 'Body A', m: 1, r: 6.5, color: '#38bdf8', x: 0.97000436, y: -0.24308753, vx: 0.466203685 * knob, vy: 0.43236573 * knob, trail: [] },
      { name: 'Body B', m: 1, r: 6.5, color: '#fbbf24', x: -0.97000436, y: 0.24308753, vx: 0.466203685 * knob, vy: 0.43236573 * knob, trail: [] },
      { name: 'Body C', m: 1, r: 6.5, color: '#fb7185', x: 0, y: 0, vx: -0.93240737 * knob, vy: -0.86473146 * knob, trail: [] }
    ];
  } else if (name === 'binary') {
    tag.textContent = 'Binary star + planet';
    desc.textContent = 'Two orbiting stars perturb an outer planet. Adjust planet speed scale.';
    viewScale = 90;
    bodies = [
      { name: 'Star A', m: 2.2, r: 9.5, color: '#fbbf24', x: -0.8, y: 0, vx: 0, vy: -0.82, trail: [] },
      { name: 'Star B', m: 2.2, r: 9.5, color: '#fb7185', x: 0.8, y: 0, vx: 0, vy: 0.82, trail: [] },
      { name: 'Planet', m: 0.03, r: 5, color: '#38bdf8', x: 0, y: 2.6, vx: -1.3 * knob, vy: 0, trail: [] }
    ];
  } else {
    tag.textContent = 'Chaotic 3-body system';
    desc.textContent = 'Equal masses with no symmetry—small changes create wildly different trajectories.';
    viewScale = 110;
    bodies = [
      { name: 'Alpha', m: 1.4, r: 7.5, color: '#38bdf8', x: -1.2, y: -0.4, vx: 0.35 * knob, vy: 0.55, trail: [] },
      { name: 'Beta', m: 1.4, r: 7.5, color: '#fbbf24', x: 1.1, y: -0.2, vx: -0.45, vy: 0.4, trail: [] },
      { name: 'Gamma', m: 1.4, r: 7.5, color: '#fb7185', x: 0.1, y: 1.1, vx: 0.1, vy: -0.95 * knob, trail: [] }
    ];
  }

  const { ax, ay } = computeAcc(bodies);
  bodies.forEach((b, i) => { b.ax = ax[i]; b.ay = ay[i]; });
  initialE = energies().total;
  selectedBody = 0;
  renderBodyList();
  renderBodyEditor();
}

function stepVerlet() {
  for (const b of bodies) {
    b.x += b.vx * dt + 0.5 * b.ax * dt * dt;
    b.y += b.vy * dt + 0.5 * b.ay * dt * dt;
  }
  const { ax, ay } = computeAcc(bodies);
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    b.vx += 0.5 * (b.ax + ax[i]) * dt;
    b.vy += 0.5 * (b.ay + ay[i]) * dt;
    b.ax = ax[i];
    b.ay = ay[i];
    b.trail.push([b.x, b.y]);
    if (b.trail.length > 260) b.trail.shift();
  }
  simTime += dt;
}

function drawArrow(x1, y1, dx, dy, color) {
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const x2 = x1 + dx, y2 = y1 + dy;
  const ang = Math.atan2(dy, dx);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const ah = 5;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ah * Math.cos(ang - 0.5), y2 - ah * Math.sin(ang - 0.5));
  ctx.lineTo(x2 - ah * Math.cos(ang + 0.5), y2 - ah * Math.sin(ang + 0.5));
  ctx.closePath();
  ctx.fill();
}

function draw() {
  const rect = canvas.parentElement.getBoundingClientRect();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, rect.width, rect.height);

  const showTrails = document.getElementById('showTrails').checked;
  const showVel = document.getElementById('showVel').checked;
  const showAcc = document.getElementById('showAcc').checked;

  if (showTrails) {
    for (const b of bodies) {
      if (b.trail.length < 2) continue;
      for (let i = 1; i < b.trail.length; i++) {
        const alpha = (i / b.trail.length) * 0.75;
        const [x1, y1] = worldToScreen(b.trail[i - 1][0], b.trail[i - 1][1]);
        const [x2, y2] = worldToScreen(b.trail[i][0], b.trail[i][1]);
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  for (const b of bodies) {
    const [sx, sy] = worldToScreen(b.x, b.y);
    if (showVel) drawArrow(sx, sy, b.vx * 28, -b.vy * 28, '#2dd4bf');
    if (showAcc) drawArrow(sx, sy, b.ax * 14, -b.ay * 14, '#fb7185');

    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(sx, sy, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const e = energies();
  document.getElementById('hudTime').textContent = `t = ${simTime.toFixed(2)} s`;
  document.getElementById('keVal').textContent = e.ke.toFixed(3);
  document.getElementById('peVal').textContent = e.pe.toFixed(3);
  document.getElementById('teVal').textContent = e.total.toFixed(3);
  const drift = initialE ? ((e.total - initialE) / Math.abs(initialE)) * 100 : 0;
  document.getElementById('driftVal').textContent = `${drift >= 0 ? '+' : ''}${drift.toFixed(3)}%`;
}

function loop() {
  if (running) {
    for (let k = 0; k < 3; k++) stepVerlet();
  }
  draw();
  requestAnimationFrame(loop);
}

function renderBodyList() {
  const list = document.getElementById('bodyList');
  list.innerHTML = '';
  bodies.forEach((b, i) => {
    const div = document.createElement('div');
    div.className = 'body-item' + (i === selectedBody ? ' active' : '');
    div.innerHTML = `<span><span class="swatch" style="background:${b.color}"></span><strong>${b.name}</strong></span><span style="font-family:monospace;font-size:12px;">m = ${b.m.toFixed(2)}</span>`;
    div.addEventListener('click', () => { selectedBody = i; renderBodyList(); renderBodyEditor(); });
    list.appendChild(div);
  });
}

function renderBodyEditor() {
  const ed = document.getElementById('bodyEditor');
  const b = bodies[selectedBody];
  if (!b) return;
  ed.innerHTML = `
    <h3>Edit ${b.name}</h3>
    <div class="control">
      <div class="control-label"><span>Mass</span><span class="unit">units</span></div>
      <div class="slider-row">
        <input type="range" id="bMassR" min="0.01" max="8" step="0.05" value="${b.m}" />
        <input type="number" id="bMassN" min="0.01" max="8" step="0.05" value="${b.m}" />
      </div>
    </div>
  `;
  const r = document.getElementById('bMassR');
  const n = document.getElementById('bMassN');
  const sync = (v) => {
    const m = parseFloat(v);
    if (Number.isNaN(m)) return;
    b.m = m; r.value = m; n.value = m;
    initialE = energies().total;
    renderBodyList();
  };
  r.addEventListener('input', e => sync(e.target.value));
  n.addEventListener('input', e => sync(e.target.value));
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
    document.getElementById('labPane').style.display = btn.dataset.tab === 'lab' ? 'block' : 'none';
    document.getElementById('bodiesPane').style.display = btn.dataset.tab === 'bodies' ? 'block' : 'none';
  });
});

function bindKnob(rId, nId) {
  const r = document.getElementById(rId);
  const n = document.getElementById(nId);
  const sync = (v) => {
    const val = parseFloat(v);
    if (Number.isNaN(val)) return;
    knob = val; r.value = val; n.value = val;
    loadPreset(preset, true);
  };
  r.addEventListener('input', e => sync(e.target.value));
  n.addEventListener('input', e => sync(e.target.value));
}
bindKnob('knobRange', 'knobNum');

function bindDt(rId, nId) {
  const r = document.getElementById(rId);
  const n = document.getElementById(nId);
  const sync = (v) => {
    const val = parseFloat(v);
    if (Number.isNaN(val)) return;
    dt = val; r.value = val; n.value = val;
  };
  r.addEventListener('input', e => sync(e.target.value));
  n.addEventListener('input', e => sync(e.target.value));
}
bindDt('dtRange', 'dtNum');

document.getElementById('presetSelect').addEventListener('change', e => loadPreset(e.target.value));
document.getElementById('resetBtn').addEventListener('click', () => loadPreset(preset, true));
document.getElementById('clearTrailsBtn').addEventListener('click', () => bodies.forEach(b => b.trail = []));
document.getElementById('pauseBtn').addEventListener('click', (e) => {
  running = !running;
  e.target.textContent = running ? 'Pause' : 'Play';
  const b = document.getElementById('statusBadge');
  b.textContent = running ? 'Running' : 'Paused';
  b.classList.toggle('paused', !running);
});

const modal = document.getElementById('notesModal');
document.getElementById('notesBtn').addEventListener('click', () => modal.classList.add('open'));
document.getElementById('closeNotesBtn').addEventListener('click', () => modal.classList.remove('open'));
modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

window.addEventListener('resize', resize);
resize();
loadPreset('two_body');
requestAnimationFrame(loop);