/**
 * «صوتك يهمنا»: each type's celebration (the old app's per-type popup, in the home scene's own particles:
 * assets/js/xp/voice.js effect()). Small spans animated with the Web Animations API in a layer over the
 * dialog, removed when they end. Nothing at all with reduced motion or on a slow page (data-motion="lite").
 *
 *   celebrate(layer, kind, { x, y, r })   kind: confetti | calm | ripple | hearts | embers | heartBurst | stars
 */

const PALETTES = {
  confetti: ['#f2d28b', '#d7aa50', '#ffffff', '#5fa8ff', '#55d59a', '#ff8fb1'],
  calm: ['#a9c8ea', '#d2e4f8', '#82aadc'],
  gold: ['#f2d28b', '#ffe7b0', '#d7aa50'],
  hearts: ['#ff7a9c', '#ff9fb6', '#f2d28b', '#ffffff'],
  warmHearts: ['#f5d48f', '#f0b989', '#e8a0a0'],
  embers: ['#ffd98a', '#ffc266', '#fff1cc']
};

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

export function quiet() {
  return (globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.dataset.motion === 'lite';
}

function particle(layer, o) {
  const node = document.createElement('span');
  node.className = 'vm-p vm-p--' + o.kind;
  node.setAttribute('aria-hidden', 'true');
  if (o.text) node.textContent = o.text;
  if (o.ring) {
    node.style.width = node.style.height = o.ring + 'px';
    node.style.marginLeft = node.style.marginTop = -o.ring / 2 + 'px';
  }
  node.style.left = o.x + 'px';
  node.style.top = o.y + 'px';
  node.style.color = o.color;
  if (o.size) node.style.fontSize = o.size + 'em';
  layer.appendChild(node);
  const a = node.animate(o.frames, { duration: o.duration, delay: o.delay || 0, easing: o.easing || 'cubic-bezier(.2, .7, .3, 1)', fill: 'backwards' });
  a.onfinish = a.oncancel = () => node.remove();
}

export function celebrate(layer, kind, c) {
  if (!layer || !layer.animate || quiet()) return;
  const u = Math.max(layer.clientWidth, 320) / 100;
  const go = (count, make) => { for (let i = 0; i < count; i++) particle(layer, make()); };

  if (kind === 'confetti') {
    go(40, () => {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const s = rand(c.r * 1.4, c.r * 3.4);
      const spin = rand(-540, 540);
      return {
        kind: 'confetti', color: pick(PALETTES.confetti), x: c.x, y: c.y, duration: rand(2000, 2700), delay: rand(0, 120),
        frames: [
          { transform: 'translate(0, 0) rotate(0)', opacity: 1 },
          { transform: `translate(${Math.cos(a) * s}px, ${Math.sin(a) * s}px) rotate(${spin * 0.4}deg) scaleY(.4)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${Math.cos(a) * s * 1.25}px, ${Math.sin(a) * s * 0.6 + 26 * u}px) rotate(${spin}deg) scaleY(1)`, opacity: 0 }
        ]
      };
    });
  }

  if (kind === 'calm') {
    go(16, () => {
      const rise = rand(14, 28) * u;
      return {
        kind: 'dot', color: pick(PALETTES.calm), x: c.x + rand(-1.8, 1.8) * c.r, y: c.y + rand(0.6, 1.6) * c.r, duration: rand(2800, 3600), delay: rand(0, 1200), easing: 'linear', size: rand(0.7, 1.2),
        frames: [
          { transform: 'translate(0, 0)', opacity: 0 },
          { transform: `translate(${rand(-2, 2) * u}px, ${-rise * 0.4}px)`, opacity: 0.7, offset: 0.3 },
          { transform: `translate(${rand(-3, 3) * u}px, ${-rise}px)`, opacity: 0 }
        ]
      };
    });
  }

  if (kind === 'ripple') {
    for (let i = 0; i < 3; i++) {
      particle(layer, {
        kind: 'ring', ring: c.r * 2, color: '#f2d28b', x: c.x, y: c.y, duration: 1700, delay: i * 520, easing: 'cubic-bezier(.2, .6, .35, 1)',
        frames: [{ transform: 'scale(.95)', opacity: 0.75 }, { transform: 'scale(2.2)', opacity: 0 }]
      });
    }
    go(12, () => {
      const a = rand(0, Math.PI * 2);
      return {
        kind: 'dot', color: pick(PALETTES.gold), x: c.x + Math.cos(a) * c.r * 1.4, y: c.y + Math.sin(a) * c.r * 1.3, duration: rand(2200, 2800), delay: rand(0, 600), size: rand(0.6, 1),
        frames: [{ transform: 'translate(0, 0)', opacity: 0 }, { transform: `translate(0, ${-2 * u}px)`, opacity: 0.85, offset: 0.3 }, { transform: `translate(${rand(-2, 2) * u}px, ${-6 * u}px)`, opacity: 0 }]
      };
    });
  }

  if (kind === 'hearts') {
    go(12, () => {
      const rise = rand(26, 40) * u;
      const sway = rand(-4, 4) * u;
      return {
        kind: 'heart', text: '♥', color: pick(PALETTES.warmHearts), x: c.x + rand(-1.6, 1.6) * c.r, y: c.y + rand(1.1, 1.7) * c.r, duration: rand(2400, 3000), delay: rand(0, 1100), easing: 'linear', size: rand(1.2, 2),
        frames: [
          { transform: 'translate(0, 0) rotate(-8deg)', opacity: 0 },
          { transform: `translate(${sway}px, ${-rise * 0.35}px) rotate(6deg)`, opacity: 0.9, offset: 0.25 },
          { transform: `translate(${-sway}px, ${-rise * 0.7}px) rotate(-6deg)`, opacity: 0.8, offset: 0.65 },
          { transform: `translate(${sway}px, ${-rise}px) rotate(4deg)`, opacity: 0 }
        ]
      };
    });
  }

  if (kind === 'embers') {
    go(18, () => {
      const rise = rand(20, 38) * u;
      return {
        kind: 'dot', color: pick(PALETTES.embers), x: c.x + rand(-0.25, 0.25) * c.r, y: c.y - c.r * 0.45, duration: rand(1800, 2600), delay: rand(0, 1800), easing: 'cubic-bezier(.3, .5, .5, 1)', size: rand(0.5, 1),
        frames: [
          { transform: 'translate(0, 0)', opacity: 0 },
          { transform: `translate(${rand(-3, 3) * u}px, ${-rise * 0.3}px)`, opacity: 1, offset: 0.2 },
          { transform: `translate(${rand(-6, 6) * u}px, ${-rise}px) scale(.5)`, opacity: 0 }
        ]
      };
    });
  }

  if (kind === 'heartBurst' || kind === 'stars') {
    const star = kind === 'stars';
    go(star ? 20 : 18, () => {
      const a = star ? rand(0, Math.PI * 2) : rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const s = rand(c.r * 1.3, c.r * 2.6);
      return {
        kind: star ? 'star' : 'heart', text: star ? '★' : '♥',
        color: star ? pick([...PALETTES.gold, '#ffffff']) : pick(PALETTES.hearts),
        x: c.x, y: c.y, duration: rand(2000, 2700), delay: rand(0, 100), size: star ? rand(1, 1.7) : rand(1.3, 2.2),
        frames: [
          { transform: 'translate(0, 0) scale(.4)', opacity: 1 },
          { transform: `translate(${Math.cos(a) * s}px, ${Math.sin(a) * s - (star ? 4 * u : 0)}px) scale(1) rotate(${rand(-60, 60)}deg)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${Math.cos(a) * s * 1.2}px, ${Math.sin(a) * s + 18 * u}px) scale(.85) rotate(${rand(-120, 120)}deg)`, opacity: 0 }
        ]
      };
    });
  }
}
