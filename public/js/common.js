/* Shared helpers, bespoke pop-art SVG sticker icons, SSE sync, floating reactions & confetti */
window.LingganCommon = (() => {
  const PHASE_META = {
    sharing: { label: '分享互动中', short: '分享中', cls: 'phase-sharing', step: 0 },
    collect: { label: '灵感出逃中', short: '脑暴中', cls: 'phase-collect', step: 1 },
    vote: { label: '全员投票中', short: '投票中', cls: 'phase-vote', step: 2 },
    pk: { label: '冠军加赛 PK', short: '加赛 PK', cls: 'phase-pk', step: 2 },
    reveal: { label: '最终选题揭晓', short: '已揭晓', cls: 'phase-reveal', step: 3 }
  };

  const AGENDA_STEPS = [
    { id: 'sharing', label: '分享交流' },
    { id: 'collect', label: '灵感提取' },
    { id: 'vote', label: '全员投票' },
    { id: 'reveal', label: '揭晓选题' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info', duration = 2800) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'opacity 180ms ease-out, transform 180ms ease-out';
      setTimeout(() => el.remove(), 200);
    }, duration);
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatCountdown(endsAt) {
    if (!endsAt) return null;
    const diff = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    const min = Math.floor(diff / 60);
    const sec = diff % 60;
    return {
      remainingSec: diff,
      text: `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    };
  }

  function getSceneLabel(scenes, id) {
    return (scenes || []).find((s) => s.id === id)?.label || id || '其他';
  }

  function getCapLabel(capabilities, id) {
    return (capabilities || []).find((c) => c.id === id)?.label || id;
  }

  function renderAgendaBar(currentPhase) {
    const activeIdx = PHASE_META[currentPhase]?.step ?? 0;
    return `
      <nav class="agenda-bar" aria-label="活动全场进度">
        ${AGENDA_STEPS.map((s, idx) => {
          const cls = idx < activeIdx ? 'is-done' : idx === activeIdx ? 'is-now' : '';
          return `
            <div class="agenda-node ${cls}">
              <span class="agenda-dot">${idx < activeIdx ? '✓' : idx + 1}</span>
              <span class="agenda-label">${s.label}</span>
            </div>
            ${idx < AGENDA_STEPS.length - 1 ? `<span class="agenda-line ${idx < activeIdx ? 'is-done' : ''}"></span>` : ''}
          `;
        }).join('')}
      </nav>
    `;
  }

  function rankIdeas(ideas, pkCandidateIds = [], pkWinnerIds = []) {
    const hasPk = pkCandidateIds.length > 0 && ideas.some((i) => (i.pkVoteCount || 0) > 0);
    return [...ideas].sort((a, b) => {
      if (pkWinnerIds.length > 0) {
        const aWin = pkWinnerIds.includes(a.id) ? 1 : 0;
        const bWin = pkWinnerIds.includes(b.id) ? 1 : 0;
        if (aWin !== bWin) return bWin - aWin;
      }
      if (hasPk) {
        const aIn = pkCandidateIds.includes(a.id);
        const bIn = pkCandidateIds.includes(b.id);
        if (aIn && bIn && (a.pkVoteCount || 0) !== (b.pkVoteCount || 0)) {
          return (b.pkVoteCount || 0) - (a.pkVoteCount || 0);
        }
      }
      if ((b.voteCount || 0) !== (a.voteCount || 0)) {
        return (b.voteCount || 0) - (a.voteCount || 0);
      }
      if ((b.fireCount || 0) !== (a.fireCount || 0)) {
        return (b.fireCount || 0) - (a.fireCount || 0);
      }
      return a.number - b.number;
    });
  }

  /* ==================== BESPOKE POP-ART SVG STICKER LIBRARY ==================== */
  const SCENE_SVGS = {
    design: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="34" r="22" fill="#FF87C6" stroke="#111" stroke-width="2.8"/>
      <circle cx="24" cy="27" r="4.5" fill="#FFF024" stroke="#111" stroke-width="2.2"/>
      <circle cx="38" cy="24" r="4" fill="#B6FF2E" stroke="#111" stroke-width="2.2"/>
      <circle cx="43" cy="36" r="4" fill="#11A3FF" stroke="#111" stroke-width="2.2"/>
      <circle cx="27" cy="42" r="5" fill="#FFFFFF" stroke="#111" stroke-width="2.4"/>
      <path d="M46 10L54 18L42 30L34 22L46 10Z" fill="#FF2E93" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>`,
    campus: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 14L56 25L32 36L8 25L32 14Z" fill="#FFF024" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M18 30V43C18 47 24 50 32 50C40 50 46 47 46 43V30" fill="#B6FF2E" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M52 27V44" stroke="#FF2E93" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="52" cy="46" r="3.5" fill="#FF2E93" stroke="#111" stroke-width="2"/>
    </svg>`,
    webgame: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="18" width="48" height="30" rx="14" fill="#11A3FF" stroke="#111" stroke-width="2.8"/>
      <path d="M22 27V39M16 33H28" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="42" cy="30" r="3.5" fill="#FFF024" stroke="#111" stroke-width="2"/>
      <circle cx="47" cy="37" r="3.5" fill="#FF2E93" stroke="#111" stroke-width="2"/>
      <path d="M32 8L35 15L29 15L32 8Z" fill="#B6FF2E" stroke="#111" stroke-width="2" stroke-linejoin="round"/>
    </svg>`,
    yanshan: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M12 31H52C52 44 43 52 32 52C21 52 12 44 12 31Z" fill="#B6FF2E" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <rect x="22" y="51" width="20" height="5" rx="2" fill="#111"/>
      <path d="M20 26C20 20 24 19 24 14M32 25C32 19 36 18 36 13M42 26C42 21 45 20 45 16" stroke="#FF2E93" stroke-width="3" stroke-linecap="round"/>
      <path d="M14 27L52 18" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M18 29L54 24" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`,
    social: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="12" width="34" height="24" rx="10" fill="#FFF024" stroke="#111" stroke-width="2.8"/>
      <path d="M16 36L12 44L23 36" fill="#FFF024" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <rect x="24" y="26" width="32" height="22" rx="10" fill="#FF2E93" stroke="#111" stroke-width="2.8"/>
      <circle cx="34" cy="37" r="2.5" fill="#FFFFFF"/>
      <circle cx="40" cy="37" r="2.5" fill="#FFFFFF"/>
      <circle cx="46" cy="37" r="2.5" fill="#FFFFFF"/>
    </svg>`,
    other: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M44 12C33 14 24 22 20 34L30 44C42 40 50 31 52 20L44 12Z" fill="#B6FF2E" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="38" cy="26" r="5" fill="#11A3FF" stroke="#111" stroke-width="2.4"/>
      <path d="M20 34L12 36L16 44L24 40" fill="#FF2E93" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M15 48L10 54L18 52L15 48Z" fill="#FFF024" stroke="#111" stroke-width="2"/>
    </svg>`
  };

  const CAP_SVGS = {
    vision: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M8 32C14 20 23 15 32 15C41 15 50 20 56 32C50 44 41 49 32 49C23 49 14 44 8 32Z" fill="#FF87C6" stroke="#111" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="10" fill="#FFF024" stroke="#111" stroke-width="2.8"/>
      <circle cx="32" cy="32" r="4.5" fill="#111"/>
      <circle cx="35" cy="29" r="2" fill="#FFFFFF"/>
    </svg>`,
    copy: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="13" y="10" width="32" height="44" rx="6" fill="#FFFFFF" stroke="#111" stroke-width="2.8"/>
      <path d="M20 22H38M20 31H34M20 40H30" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M46 18L55 27L38 44L29 46L31 37L46 18Z" fill="#FFF024" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>
    </svg>`,
    visual: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="10" y="14" width="44" height="36" rx="8" fill="#11A3FF" stroke="#111" stroke-width="2.8"/>
      <path d="M12 44L25 30L35 40L43 32L52 44H12Z" fill="#B6FF2E" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="43" cy="24" r="5" fill="#FFF024" stroke="#111" stroke-width="2.2"/>
      <path d="M18 8L20 13L25 15L20 17L18 22L16 17L11 15L16 13L18 8Z" fill="#FF2E93" stroke="#111" stroke-width="1.8"/>
    </svg>`,
    code: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="9" y="13" width="46" height="38" rx="8" fill="#1E56F5" stroke="#111" stroke-width="2.8"/>
      <path d="M24 26L17 32L24 38M40 26L47 32L40 38M35 23L29 41" stroke="#B6FF2E" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    voice: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="23" y="10" width="18" height="28" rx="9" fill="#FF2E93" stroke="#111" stroke-width="2.8"/>
      <path d="M16 30C16 39 23 45 32 45C41 45 48 39 48 30" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M32 45V54M23 54H41" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M51 20C54 23 54 29 51 32M13 20C10 23 10 29 13 32" stroke="#11A3FF" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    agent: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="13" y="20" width="38" height="30" rx="10" fill="#B6FF2E" stroke="#111" stroke-width="2.8"/>
      <path d="M32 20V11" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="32" cy="9" r="4" fill="#FF2E93" stroke="#111" stroke-width="2.2"/>
      <circle cx="25" cy="33" r="4" fill="#111"/>
      <circle cx="39" cy="33" r="4" fill="#111"/>
      <path d="M25 42H39" stroke="#111" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  };

  function svgSceneIcon(id) {
    return SCENE_SVGS[id] || SCENE_SVGS.other;
  }

  function svgCapIcon(id) {
    return CAP_SVGS[id] || CAP_SVGS.agent;
  }

  function svgPinkSquiggle(className = 'poster-squiggle') {
    return `<svg class="${className}" viewBox="0 0 220 22" fill="none" aria-hidden="true">
      <path d="M4 17C38 11 76 6 105 9C118 10.5 92 16 104 16.5C130 17.5 178 6 215 11" stroke="#FF2E93" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="213" cy="17" r="3.5" fill="#FF2E93"/>
    </svg>`;
  }

  function svgPosterCloudArt(className = 'poster-banner-art') {
    return `<svg class="${className}" viewBox="0 0 220 190" fill="none" aria-hidden="true">
      <path d="M135 16L146 46L176 28L165 60L198 62L171 81L194 103L158 100L161 128L136 107L113 125L117 95L88 86L117 70L106 39L132 54L135 16Z" fill="#FF87C6" stroke="#111111" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M50 112C35 112 26 98 32 85C37 74 51 69 63 74C68 58 86 50 102 58C115 47 138 51 146 67C159 69 169 82 164 96C160 107 148 114 136 113L50 112Z" fill="#11A3FF" stroke="#111111" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M74 146C58 146 49 133 56 120C62 110 74 106 85 110C92 98 110 93 124 101C135 94 154 99 158 114C167 119 170 133 160 142C153 148 143 148 134 146H74Z" fill="#FFF024" stroke="#111111" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="114" cy="108" rx="92" ry="34" transform="rotate(-24 114 108)" stroke="#FF2E93" stroke-width="5" stroke-linecap="round"/>
      <path d="M54 34L58 46L70 50L58 54L54 66L50 54L38 50L50 46L54 34Z" fill="#FFFFFF" stroke="#111111" stroke-width="2"/>
      <circle cx="30" cy="58" r="5" fill="#FF2E93"/>
      <circle cx="195" cy="128" r="4.5" fill="#B6FF2E" stroke="#111111" stroke-width="1.5"/>
    </svg>`;
  }

  function svgSharingMicArt(className = 'stage-mic-art') {
    return `<svg class="${className}" viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <path d="M55 8L64 30L87 19L75 41L98 53L73 59L80 83L56 69L35 84L41 59L16 53L39 41L27 19L49 30L55 8Z" fill="#B6FF2E" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="43" y="28" width="24" height="36" rx="12" fill="#FF2E93" stroke="#111" stroke-width="2.8"/>
      <path d="M35 54C35 65 44 73 55 73C66 73 75 65 75 54" stroke="#111" stroke-width="3" stroke-linecap="round"/>
      <path d="M55 73V86M43 86H67" stroke="#111" stroke-width="3" stroke-linecap="round"/>
      <circle cx="88" cy="28" r="5" fill="#FFF024" stroke="#111" stroke-width="2"/>
      <circle cx="22" cy="74" r="4" fill="#11A3FF" stroke="#111" stroke-width="2"/>
    </svg>`;
  }

  function svgLimeStarburst(className = '') {
    return `<svg class="${className}" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="M60 4L73 36L107 20L87 51L117 70L82 77L90 112L60 90L31 112L39 77L4 70L34 51L14 20L48 36L60 4Z" fill="#2BF24B" stroke="#111111" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`;
  }

  /* Floating Live Emoji Reactions */
  function spawnFloatingReaction(emoji, userName = '') {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    let layer = document.getElementById('reaction-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'reaction-layer';
      layer.className = 'reaction-layer';
      document.body.appendChild(layer);
    }
    const item = document.createElement('div');
    item.className = 'float-reaction';
    const leftPct = 14 + Math.random() * 72;
    item.style.left = `${leftPct}%`;
    item.innerHTML = `<span class="float-reaction-emoji">${escapeHtml(emoji)}</span>${
      userName ? `<span class="float-reaction-name">${escapeHtml(userName)}</span>` : ''
    }`;
    layer.appendChild(item);
    setTimeout(() => item.remove(), 2200);
  }

  /* SSE Real-Time Subscription */
  function createRealtimeSync({ onSync, onEvent, onReaction }) {
    let es = null;
    let pollTimer = null;

    function connect() {
      if (es) {
        try { es.close(); } catch {}
      }
      es = new EventSource('/api/events');
      es.addEventListener('update', (ev) => {
        let payload = {};
        try { payload = JSON.parse(ev.data || '{}'); } catch {}
        if (onEvent) onEvent(payload);
        onSync(payload);
      });
      es.addEventListener('reaction', (ev) => {
        let payload = {};
        try { payload = JSON.parse(ev.data || '{}'); } catch {}
        if (onReaction) onReaction(payload);
      });
      es.addEventListener('connected', () => {
        onSync({ reason: 'connected' });
      });
    }

    connect();
    pollTimer = setInterval(() => onSync({ reason: 'poll' }), 12000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        onSync({ reason: 'visible' });
      }
    });

    return () => {
      if (es) es.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }

  /* Confetti Burst */
  function launchConfetti(durationMs = 3800) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    let canvas = document.getElementById('confetti-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'confetti-canvas';
      document.body.appendChild(canvas);
    }
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#B6FF2E', '#FF2E93', '#FFF024', '#1E56F5', '#11A3FF', '#2BF24B', '#111111'];
    const particles = Array.from({ length: 110 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -20 - Math.random() * 140,
      w: 8 + Math.random() * 8,
      h: 6 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    const start = performance.now();
    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rot += p.vrot;
        if (p.y < window.innerHeight + 40) alive = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1;
        ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < durationMs && alive) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }
    requestAnimationFrame(frame);
  }

  return {
    PHASE_META,
    AGENDA_STEPS,
    escapeHtml,
    showToast,
    formatTime,
    formatCountdown,
    getSceneLabel,
    getCapLabel,
    renderAgendaBar,
    rankIdeas,
    svgSceneIcon,
    svgCapIcon,
    svgPinkSquiggle,
    svgPosterCloudArt,
    svgSharingMicArt,
    svgLimeStarburst,
    spawnFloatingReaction,
    createRealtimeSync,
    launchConfetti
  };
})();
