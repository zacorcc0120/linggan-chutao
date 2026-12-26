(() => {
  const {
    PHASE_META,
    escapeHtml,
    showToast,
    formatTime,
    formatCountdown,
    getSceneLabel,
    getCapLabel,
    rankIdeas,
    svgSharingMicArt,
    svgPinkSquiggle,
    svgLimeStarburst,
    spawnFloatingReaction,
    createRealtimeSync,
    launchConfetti
  } = window.LingganCommon;

  let state = null;
  let localSpotlightId = null;
  let lastPhase = null;
  let confettiPlayed = false;

  const phasePill = document.getElementById('s-phase-pill');
  const statUsers = document.getElementById('stat-users');
  const statIdeas = document.getElementById('stat-ideas');
  const statVoters = document.getElementById('stat-voters');
  const timerPill = document.getElementById('s-timer-pill');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const stageEl = document.getElementById('s-stage');
  const spotlightBackdrop = document.getElementById('spotlight-backdrop');
  const spotlightModal = document.getElementById('spotlight-modal');

  async function fetchState() {
    try {
      const resp = await fetch('/api/state');
      if (!resp.ok) return;
      const next = await resp.json();
      const prevPhase = lastPhase;
      state = next;
      lastPhase = state.phase;

      if (prevPhase && prevPhase !== state.phase && state.phase === 'reveal') {
        confettiPlayed = true;
        launchConfetti(4200);
      } else if (state.phase === 'reveal' && !confettiPlayed) {
        confettiPlayed = true;
        launchConfetti(3400);
      } else if (state.phase !== 'reveal') {
        confettiPlayed = false;
      }

      renderTopBar();
      renderStage();
      renderSpotlight();
    } catch (err) {
      console.error('[screen] fetchState error:', err);
    }
  }

  function renderTopBar() {
    if (!state) return;
    const meta = PHASE_META[state.phase] || PHASE_META.sharing;
    phasePill.textContent = meta.label;
    phasePill.className = `phase-status ${meta.cls}`;
    statUsers.textContent = String(state.stats.participantCount);
    statIdeas.textContent = String(state.stats.ideaCount);
    statVoters.textContent =
      state.phase === 'pk'
        ? String(state.stats.pkVotersCount)
        : String(state.stats.votedUsersCount);
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    if (!state || !state.timer?.running || !state.timer?.endsAt) {
      timerPill.classList.add('hidden');
      return;
    }
    const cd = formatCountdown(state.timer.endsAt);
    if (!cd || cd.remainingSec <= 0) {
      timerPill.classList.remove('hidden');
      timerPill.textContent = '⏱ 00:00 时间到';
      return;
    }
    timerPill.classList.remove('hidden');
    timerPill.textContent = `⏱ ${cd.text}`;
  }

  function renderStage() {
    if (!state) return;
    if (state.phase === 'sharing') renderSharingStage();
    else if (state.phase === 'collect') renderCollectStage();
    else if (state.phase === 'vote') renderVoteStage();
    else if (state.phase === 'pk') renderPkStage();
    else renderRevealStage();
  }

  function renderSharingStage() {
    const msgs = [...(state.messages || [])].reverse();
    const participants = state.participants || [];

    const attendeeBar =
      participants.length === 0
        ? '<span class="field-hint">等待第一位小伙伴进场...</span>'
        : participants
            .slice(0, 32)
            .map(
              (p) => `
              <span class="joined-chip ${p.hasIdea ? 'has-idea' : ''}">
                ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}
              </span>`
            )
            .join('');

    const chatHtml =
      msgs.length === 0
        ? `
          <div style="margin:auto; text-align:center; padding:44px 20px;">
            <h2 style="font-size:1.8rem; font-weight:900;">现场聊天广场已开启！</h2>
            <p style="font-size:var(--text-lg); color:var(--ink-muted); margin-top:8px;">
              在手机下方发消息或点表情，会实时出现在这里哦
            </p>
          </div>
        `
        : msgs
            .slice(0, 35)
            .map(
              (m) => `
              <div class="s-chat-item ${m.isHost ? 'is-host' : ''}">
                <span class="s-chat-avatar">${escapeHtml(m.userAvatar || '⚡')}</span>
                <div style="min-width:0; flex:1;">
                  <div style="font-size:var(--text-sm); font-weight:800; color:var(--ink-muted);">
                    ${escapeHtml(m.userName)}${m.userTag ? ` · ${escapeHtml(m.userTag)}` : ''} &nbsp;${formatTime(m.createdAt)}
                  </div>
                  <div class="s-chat-text">${escapeHtml(m.text)}</div>
                </div>
              </div>`
            )
            .join('');

    stageEl.innerHTML = `
      <div class="s-sharing-hero">
        ${svgSharingMicArt('stage-mic-art')}
        <div style="min-width:0; flex:1;">
          <h1 class="s-sharing-title"><span class="hl-lime">当前进行中</span> ${escapeHtml(state.stage?.title || 'cody 正在进行分享汇报...')}</h1>
          <p class="s-sharing-sub">${escapeHtml(state.stage?.subtitle || '')}</p>
          <div class="joined-avatars" style="margin-top:12px;">${attendeeBar}</div>
        </div>
      </div>

      <div class="wall-header">
        <h2 class="wall-title">现场实时聊天广场（${state.stats.messageCount} 条互动）</h2>
      </div>
      <div class="s-chat-wall" style="max-height: 54dvh;">${chatHtml}</div>
    `;
  }

  function renderCollectStage() {
    const ideas = [...state.ideas].reverse();
    if (ideas.length === 0) {
      stageEl.innerHTML = `
        <div class="s-empty-wall">
          <h1 class="s-empty-title">变出今天最想做的 AI 产品卡</h1>
          ${svgPinkSquiggle('poster-squiggle')}
          <p style="font-size: var(--text-lg); color: var(--ink-muted); max-width: 46ch;">
            在手机上挑个场景、吐槽痛点、选 1～2 个 AI 技能，DeepSeek 自动帮你拆出专属提案盲盒并实时登上大屏。
          </p>
          <p style="font-size: var(--text-lg); font-weight: 900; margin-top: 6px;">
            <span class="hl-lime">1. 选场景</span> &nbsp;→&nbsp; <span class="hl-yellow">2. 写痛点</span> &nbsp;→&nbsp; <span class="hl-lime">3. 挑 AI 技能</span> &nbsp;→&nbsp; <span class="hl-yellow">4. 盲盒发射</span>
          </p>
        </div>
      `;
      return;
    }

    stageEl.innerHTML = `
      <div class="wall-header">
        <h1 class="wall-title">实时灵感墙（已收集 ${ideas.length} 个点子）</h1>
        <span class="field-hint" style="font-weight: 700;">点击任意卡片可全屏放大</span>
      </div>
      <div class="wall-grid">
        ${ideas.map((idea) => renderBigIdeaCard(idea, false)).join('')}
      </div>
    `;
    bindCardClicks();
  }

  function renderVoteStage() {
    const totalParticipants = Math.max(state.stats.participantCount, 1);
    const votedUsers = state.stats.votedUsersCount;
    const pct = Math.min(100, Math.round((votedUsers / totalParticipants) * 100));
    const showLiveCounts = !state.settings.hideVoteCountsWhileVoting;

    stageEl.innerHTML = `
      <section class="vote-stage-banner">
        <div class="vote-stage-top">
          <div>
            <h1 class="vote-stage-title">限时投票中 · 每人 ${state.settings.maxVotesPerUser} 票</h1>
            <p style="font-size: var(--text-lg); color: var(--ink-muted); margin-top: 6px;">
              在手机上给最想一起做出来的 AI 产品投票${state.settings.hideVoteCountsWhileVoting ? '，票数保持悬念，截止后揭晓！' : ''}
            </p>
          </div>
          <div style="text-align: right;">
            <div class="vote-big-counter">${votedUsers} / ${state.stats.participantCount} 人已投票</div>
            <div style="font-size: var(--text-base); font-weight: 700; color: var(--ink-muted);">
              全场累计投出 ${state.stats.totalVotesCast} 票
            </div>
          </div>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width: ${pct}%;"></div></div>
      </section>
      <div class="wall-grid">
        ${state.ideas.map((idea) => renderBigIdeaCard(idea, showLiveCounts)).join('')}
      </div>
    `;
    bindCardClicks();
  }

  function renderPkStage() {
    const candidates = state.ideas.filter((i) => state.pkCandidateIds.includes(i.id));
    stageEl.innerHTML = `
      <section class="pk-stage-banner">
        <div>
          <h1 style="font-size: clamp(1.9rem, 3.2vw, 2.7rem); font-weight: 900;">⚡ 冠军加赛 PK 决胜轮</h1>
          <p style="font-size: var(--text-lg); opacity: 0.92; margin-top: 6px;">
            第一名平票！请在手机上为最想做的最终选题投出关键 1 票
          </p>
        </div>
        <div style="font-size: 2.2rem; font-weight: 900; color: var(--acid-lime);">
          ${state.stats.pkVotersCount} 人已投决胜票
        </div>
      </section>
      <div class="pk-grid">
        ${candidates
          .map((idea) => `
            <article class="pk-card accent-${escapeHtml(idea.accent)}" data-open-idea="${idea.id}" style="cursor:pointer;">
              <div class="s-idea-meta">
                <span class="s-idea-num">#${idea.number} · ${escapeHtml(getSceneLabel(state.meta.scenes, idea.scene))}</span>
                <span>原票数 ${idea.voteCount ?? '-'} 票</span>
              </div>
              <h2 style="font-size: 2rem; font-weight: 900; line-height: 1.15;">${escapeHtml(idea.title)}</h2>
              <p style="font-size: 1.2rem; font-weight: 700;">${escapeHtml(idea.tagline)}</p>
              <div class="s-idea-foot">
                <span>${escapeHtml(idea.authorAvatar)} ${escapeHtml(idea.authorName)}</span>
                <span>${!state.settings.hideVoteCountsWhileVoting ? `PK ${idea.pkVoteCount || 0} 票` : '点击放大'}</span>
              </div>
            </article>`)
          .join('')}
      </div>
    `;
    bindCardClicks();
  }

  function renderRevealStage() {
    const ranked = rankIdeas(state.ideas, state.pkCandidateIds, state.pkWinnerIds);
    if (ranked.length === 0) {
      stageEl.innerHTML = `<div class="s-empty-wall"><h1 class="s-empty-title">暂时没有收集到灵感</h1></div>`;
      return;
    }

    const champion = ranked[0];
    const maxVotes = Math.max(1, champion.voteCount || 0);
    const caps = (champion.capabilities || []).map((c) => getCapLabel(state.meta.capabilities, c));

    const tieNotice = state.hasTopTie
      ? `
        <div class="tie-callout">
          <div>
            <strong style="font-size: 1.3rem;">⚡ 第 1 名出现平票（${state.topTiedIds.length} 个点子并列最高票）</strong>
            <div style="font-size: var(--text-base); opacity: 0.92; margin-top: 4px;">
              等待主持人开启「每人 1 票」冠军加赛 PK 决胜轮！
            </div>
          </div>
        </div>
      `
      : '';

    stageEl.innerHTML = `
      ${tieNotice}
      <section class="champion-hero">
        ${svgLimeStarburst('champion-starburst')}
        <span class="champion-label">🏆 本场共创最终选题 · #${champion.number}</span>
        <h1 class="champion-title">${escapeHtml(champion.title)}</h1>
        <p class="champion-tagline">${escapeHtml(champion.tagline)}</p>
        <div class="champion-votes-box">
          <span>${champion.voteCount || 0} 票</span>
          ${champion.pkVoteCount ? `<span style="font-size: 1rem;">（PK ${champion.pkVoteCount} 票胜出）</span>` : ''}
        </div>
        <div class="champion-grid">
          <div style="display:flex; flex-direction:column; gap:10px;">
            <div style="font-size: var(--text-lg);"><strong>核心痛点：</strong>${escapeHtml(champion.painPoint)}</div>
            <div style="font-size: var(--text-base); color: var(--ink-muted);">
              <strong>提出者：</strong>${escapeHtml(champion.authorAvatar)} ${escapeHtml(champion.authorName)}
              &nbsp;·&nbsp; <strong>AI 技能：</strong>${escapeHtml(caps.join(' + '))}
            </div>
            ${
              champion.buildHint
                ? `<div style="font-size: var(--text-base); font-weight: 800;"><span class="hl-yellow">现场落地思路：${escapeHtml(champion.buildHint)}</span></div>`
                : ''
            }
          </div>
          <div>
            <div style="font-size: var(--text-base); font-weight: 900; margin-bottom: 8px;">MVP 核心功能</div>
            ${
              champion.mvpFeatures?.length
                ? `<ul style="padding-left: 20px; display:flex; flex-direction:column; gap:6px; font-size: var(--text-base); font-weight:700;">
                    ${champion.mvpFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
                  </ul>`
                : ''
            }
          </div>
        </div>
      </section>

      <div class="wall-header">
        <h2 class="wall-title">全场投票总榜单</h2>
      </div>
      <div class="leaderboard-list">
        ${ranked
          .map((idea, idx) => {
            const barPct = Math.round(((idea.voteCount || 0) / maxVotes) * 100);
            const medal = idx === 0 ? '🏆 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : `#${idx + 1}`;
            return `
            <div class="rank-row" data-open-idea="${idea.id}">
              <div class="rank-pos">${medal}</div>
              <div>
                <div style="font-size: 1.2rem; font-weight: 900;">
                  ${escapeHtml(idea.title)}
                  <span style="font-size: var(--text-sm); font-weight: 700; color: var(--ink-muted);">· ${escapeHtml(idea.authorAvatar)} ${escapeHtml(idea.authorName)}</span>
                </div>
                <div style="font-size: var(--text-sm); color: var(--ink-muted); margin-top: 2px;">${escapeHtml(idea.tagline)}</div>
              </div>
              <div class="rank-bar-wrap"><div class="rank-bar-fill" style="width: ${barPct}%;"></div></div>
              <div class="rank-votes">${idea.voteCount || 0} 票</div>
            </div>`;
          })
          .join('')}
      </div>
    `;
    bindCardClicks();
  }

  function renderBigIdeaCard(idea, showVoteCount) {
    const sceneName = getSceneLabel(state.meta.scenes, idea.scene);
    const caps = (idea.capabilities || []).map((c) => getCapLabel(state.meta.capabilities, c));
    return `
      <article class="s-idea-card accent-${escapeHtml(idea.accent || 'lime')}" data-open-idea="${idea.id}">
        <div class="s-idea-stripe"></div>
        <div class="s-idea-body">
          <div class="s-idea-meta">
            <span class="s-idea-num">#${idea.number} · ${escapeHtml(sceneName)}</span>
            <span>${escapeHtml(caps.join(' + '))}</span>
          </div>
          <h3 class="s-idea-title">${escapeHtml(idea.title)}</h3>
          <p class="s-idea-tagline">${escapeHtml(idea.tagline)}</p>
          ${
            idea.mvpFeatures?.length
              ? `<ul class="s-idea-mvp">${idea.mvpFeatures.slice(0, 3).map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
              : ''
          }
          <div class="s-idea-foot">
            <span>${escapeHtml(idea.authorAvatar || '⚡')} ${escapeHtml(idea.authorName)}</span>
            <span>${showVoteCount ? `${idea.voteCount || 0} 票` : `🔥 ${idea.fireCount}`}</span>
          </div>
        </div>
      </article>
    `;
  }

  function bindCardClicks() {
    stageEl.querySelectorAll('[data-open-idea]').forEach((el) => {
      el.addEventListener('click', () => {
        localSpotlightId = el.dataset.openIdea;
        renderSpotlight();
      });
    });
  }

  function renderSpotlight() {
    if (!state) return;
    const activeId = state.spotlightIdeaId || localSpotlightId;
    if (!activeId) {
      spotlightBackdrop.classList.add('hidden');
      return;
    }
    const idx = state.ideas.findIndex((i) => i.id === activeId);
    if (idx < 0) {
      localSpotlightId = null;
      spotlightBackdrop.classList.add('hidden');
      return;
    }

    const idea = state.ideas[idx];
    const sceneName = getSceneLabel(state.meta.scenes, idea.scene);
    const caps = (idea.capabilities || []).map((c) => getCapLabel(state.meta.capabilities, c));

    spotlightBackdrop.classList.remove('hidden');
    spotlightModal.className = `spotlight-modal accent-${escapeHtml(idea.accent || 'lime')}`;
    spotlightModal.innerHTML = `
      <div class="spotlight-stripe"></div>
      <div class="spotlight-body">
        <div class="s-idea-meta" style="font-size: var(--text-base);">
          <span class="s-idea-num" style="font-size: 1.25rem;">#${idea.number} · ${escapeHtml(sceneName)}</span>
          <span>${escapeHtml(caps.join(' + '))}</span>
        </div>
        <h2 class="spotlight-title">${escapeHtml(idea.title)}</h2>
        <p class="spotlight-tagline">${escapeHtml(idea.tagline)}</p>
        <div class="spotlight-section">
          <div><strong>解决的痛点：</strong>${escapeHtml(idea.painPoint)}</div>
          ${
            idea.mvpFeatures?.length
              ? `<div><strong>MVP 核心功能：</strong></div>
                 <ul style="padding-left: 22px; display:flex; flex-direction:column; gap:6px;">
                   ${idea.mvpFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
                 </ul>`
              : ''
          }
          ${idea.buildHint ? `<div><span class="hl-yellow"><strong>现场落地提示：</strong>${escapeHtml(idea.buildHint)}</span></div>` : ''}
        </div>
        <div class="spotlight-nav">
          <div style="font-size: var(--text-lg); font-weight: 900;">
            ${escapeHtml(idea.authorAvatar || '⚡')} ${escapeHtml(idea.authorName)} · 🔥 ${idea.fireCount}
          </div>
          <div style="display:flex; gap:10px;">
            <button id="btn-spot-prev" type="button" class="btn btn-sm" ${state.ideas.length <= 1 ? 'disabled' : ''}>← 上一个</button>
            <button id="btn-spot-next" type="button" class="btn btn-sm" ${state.ideas.length <= 1 ? 'disabled' : ''}>下一个 →</button>
            <button id="btn-spot-close" type="button" class="btn btn-sm btn-ink">关闭</button>
          </div>
        </div>
      </div>
    `;

    spotlightModal.querySelector('#btn-spot-prev')?.addEventListener('click', () => {
      localSpotlightId = state.ideas[(idx - 1 + state.ideas.length) % state.ideas.length].id;
      renderSpotlight();
    });
    spotlightModal.querySelector('#btn-spot-next')?.addEventListener('click', () => {
      localSpotlightId = state.ideas[(idx + 1) % state.ideas.length].id;
      renderSpotlight();
    });
    spotlightModal.querySelector('#btn-spot-close')?.addEventListener('click', () => {
      localSpotlightId = null;
      spotlightBackdrop.classList.add('hidden');
    });
  }

  spotlightBackdrop.addEventListener('click', (e) => {
    if (e.target === spotlightBackdrop) {
      localSpotlightId = null;
      spotlightBackdrop.classList.add('hidden');
    }
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // Hidden 5-click trigger on big-screen title
  (() => {
    const brandEl = document.querySelector('.s-brand-title');
    if (!brandEl) return;
    let clicks = 0;
    let timer = null;
    brandEl.style.userSelect = 'none';
    brandEl.addEventListener('click', () => {
      clicks += 1;
      clearTimeout(timer);
      if (clicks >= 5) {
        clicks = 0;
        window.location.href = '/cody-ctrl';
        return;
      }
      timer = setTimeout(() => {
        clicks = 0;
      }, 2200);
    });
  })();

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      localSpotlightId = null;
      spotlightBackdrop.classList.add('hidden');
    }
  });

  setInterval(updateTimerDisplay, 1000);
  fetchState();
  createRealtimeSync({
    onEvent: (ev) => {
      if (ev.reason === 'idea_new' && ev.ideaTitle) {
        showToast(`🚀 ${ev.authorName || '创作者'} 发射了新灵感：《${ev.ideaTitle}》`, 'success', 3400);
      }
    },
    onReaction: (payload) => spawnFloatingReaction(payload.emoji, payload.userName),
    onSync: () => fetchState()
  });
})();
