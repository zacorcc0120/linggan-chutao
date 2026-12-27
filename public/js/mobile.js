(() => {
  const {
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
    spawnFloatingReaction,
    createRealtimeSync,
    launchConfetti
  } = window.LingganCommon;

  const AVATARS = ['⚡', '🎨', '🚀', '🎬', '🕹️', '🧠', '🌈', '🦊', '👾', '🎸', '🍜', '✨'];
  const ROLE_TAGS = ['师大', '桂工', '桂院', '桂旅', '设计师', '创作者', 'AI玩家', '零基础'];
  const SHORT_SPARKS = [
    { chip: '海报改8版还是丑', full: '改海报和作品集改到第8版还是觉得土，没人给直白靠谱的审美建议' },
    { chip: '雁山今天吃啥', full: '在雁山每天下课最纠结「今天吃啥」，和搭子互相推脱半小时' },
    { chip: '想做网页卡在第一步', full: '一直想用AI做个人作品集或小游戏，但卡在第一步不知道怎么动手' }
  ];

  const STORAGE_UID = 'linggan_uid_v1';
  const STORAGE_PROFILE = 'linggan_profile_v1';
  const STORAGE_DRAFT = 'linggan_draft_v2';

  let state = null;
  let userId = localStorage.getItem(STORAGE_UID) || '';
  let profile = loadJson(STORAGE_PROFILE, null);

  // Mobile navigation & 4-screen task state
  let viewingPlazaInCollect = false;
  let flowStep = 1; // 1: Scene | 2: Pain | 3: Skills | 4: Blind-Box Proposal Card
  let showManualEdit = false;
  let editingIdeaId = null;
  let isGenerating = false;
  let expandedIdeaIds = new Set();
  let lastPhase = null;
  let lastMsgCount = 0;
  let confettiPlayed = false;

  let draft = loadJson(STORAGE_DRAFT, {
    scene: '',
    painPoint: '',
    capabilities: [],
    title: '',
    tagline: '',
    mvpFeatures: ['', '', ''],
    buildHint: '',
    aiEnhanced: false
  });

  let selectedAvatar = profile?.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)];
  let selectedRole = profile?.tag || '';

  // DOM refs
  const appEl = document.getElementById('app');
  const viewOnboard = document.getElementById('view-onboard');
  const viewWorkspace = document.getElementById('view-workspace');
  const onboardForm = document.getElementById('onboard-form');
  const inputName = document.getElementById('input-name');
  const inputContact = document.getElementById('input-contact');
  const avatarGrid = document.getElementById('avatar-grid');
  const rolePicks = document.getElementById('role-picks');
  const btnJoin = document.getElementById('btn-join');

  const btnHeaderPlaza = document.getElementById('btn-header-plaza');
  const btnHeaderChat = document.getElementById('btn-header-chat');
  const btnEditProfile = document.getElementById('btn-edit-profile');
  const userAvatarEl = document.getElementById('m-user-avatar');
  const agendaWrap = document.getElementById('m-agenda-wrap');
  const timerBar = document.getElementById('m-timer-bar');
  const timerVal = document.getElementById('m-timer-value');
  const stageRoot = document.getElementById('m-stage-root');

  const chatComposer = document.getElementById('chat-composer');
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const voteDock = document.getElementById('vote-dock');
  const dockSlots = document.getElementById('dock-slots');
  const dockCopy = document.getElementById('dock-copy');

  const chatSheetBackdrop = document.getElementById('chat-sheet-backdrop');
  const btnCloseChatSheet = document.getElementById('btn-close-chat-sheet');
  const sheetChatFeed = document.getElementById('sheet-chat-feed');
  const sheetChatForm = document.getElementById('sheet-chat-form');
  const sheetChatInput = document.getElementById('sheet-chat-input');

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_DRAFT, JSON.stringify(draft));
    } catch {}
  }

  async function api(url, options = {}) {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || '请求失败');
    return data;
  }

  /* ==================== ONBOARDING ==================== */
  function initStaticArt() {
    document.getElementById('onboard-art').innerHTML = svgPosterCloudArt('poster-banner-art');
    document.getElementById('onboard-squiggle').innerHTML = svgPinkSquiggle('poster-squiggle');
  }

  function renderOnboardingSelectors() {
    avatarGrid.innerHTML = AVATARS.map(
      (av) => `<button type="button" class="avatar-opt" role="radio" aria-checked="${av === selectedAvatar}" data-avatar="${av}">${av}</button>`
    ).join('');
    rolePicks.innerHTML = ROLE_TAGS.map(
      (tag) => `<button type="button" class="role-opt" role="radio" aria-checked="${tag === selectedRole}" data-role="${tag}">${escapeHtml(tag)}</button>`
    ).join('');

    avatarGrid.querySelectorAll('.avatar-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedAvatar = btn.dataset.avatar;
        renderOnboardingSelectors();
      });
    });
    rolePicks.querySelectorAll('.role-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRole = selectedRole === btn.dataset.role ? '' : btn.dataset.role;
        renderOnboardingSelectors();
      });
    });
  }

  function showOnboarding(prefill = false) {
    viewWorkspace.classList.add('hidden');
    chatComposer.classList.add('hidden');
    voteDock.classList.add('hidden');
    appEl.classList.remove('has-chat-composer', 'has-vote-dock');
    viewOnboard.classList.remove('hidden');
    if (prefill && profile) {
      inputName.value = profile.name || '';
      if (inputContact) inputContact.value = profile.contact || '';
      selectedAvatar = profile.avatar || selectedAvatar;
      selectedRole = profile.tag || '';
      btnJoin.textContent = '保存签到信息并返回 →';
    } else {
      if (profile?.name && !inputName.value) inputName.value = profile.name;
      btnJoin.textContent = '立即签到，进入现场 →';
    }
    renderOnboardingSelectors();
  }

  function showWorkspace() {
    viewOnboard.classList.add('hidden');
    viewWorkspace.classList.remove('hidden');
    if (profile) {
      userAvatarEl.textContent = profile.avatar || '⚡';
    }
  }

  onboardForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = inputName.value.trim();
    const contact = inputContact ? inputContact.value.trim() : '';
    if (!name) {
      showToast('请先输入你的名字再签到', 'error');
      inputName.focus();
      return;
    }
    if (!contact) {
      showToast('请填写手机号或微信号完成签到', 'error');
      inputContact?.focus();
      return;
    }
    btnJoin.disabled = true;
    try {
      const res = await api('/api/join', {
        method: 'POST',
        body: JSON.stringify({
          userId: userId || undefined,
          name,
          contact,
          avatar: selectedAvatar,
          tag: selectedRole
        })
      });
      userId = res.participant.id;
      profile = res.participant;
      localStorage.setItem(STORAGE_UID, userId);
      localStorage.setItem(STORAGE_PROFILE, JSON.stringify(profile));
      showWorkspace();
      await fetchState(true);
      showToast(`签到成功！欢迎来到灵感出逃，${profile.name}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btnJoin.disabled = false;
    }
  });

  btnEditProfile.addEventListener('click', () => showOnboarding(true));

  // Hidden 5-tap secret entry on "灵感出逃" title (works on both check-in screen & workspace)
  (() => {
    function attachSecretEntry(el) {
      if (!el) return;
      let taps = 0;
      let resetTimer = null;
      el.addEventListener('click', () => {
        taps += 1;
        clearTimeout(resetTimer);
        if (taps >= 5) {
          taps = 0;
          window.location.href = '/cody-ctrl';
          return;
        }
        resetTimer = setTimeout(() => {
          taps = 0;
        }, 2200);
      });
    }
    attachSecretEntry(document.getElementById('m-brand-trigger'));
    attachSecretEntry(document.getElementById('onboard-brand-trigger'));
  })();

  btnHeaderPlaza.addEventListener('click', () => {
    viewingPlazaInCollect = !viewingPlazaInCollect;
    renderHeaderControls();
    renderStage(true);
  });

  btnHeaderChat.addEventListener('click', () => {
    chatSheetBackdrop.classList.remove('hidden');
    renderChatMessagesInto(sheetChatFeed, true);
  });

  btnCloseChatSheet.addEventListener('click', () => chatSheetBackdrop.classList.add('hidden'));
  chatSheetBackdrop.addEventListener('click', (e) => {
    if (e.target === chatSheetBackdrop) chatSheetBackdrop.classList.add('hidden');
  });

  /* ==================== CHAT & REACTIONS ==================== */
  async function sendChatText(text, inputEl) {
    const clean = text.trim();
    if (!clean) return;
    try {
      inputEl.value = '';
      await api('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ userId, text: clean })
      });
      await fetchState(false);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatText(chatInput.value, chatInput);
  });

  sheetChatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatText(sheetChatInput.value, sheetChatInput);
  });

  document.querySelectorAll('[data-react]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const emoji = btn.dataset.react;
      api('/api/react', {
        method: 'POST',
        body: JSON.stringify({ emoji, userName: profile?.name || '' })
      }).catch(() => {});
    });
  });

  /* ==================== STATE SYNC ==================== */
  async function fetchState(forceRenderStage = false) {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
      const next = await api(`/api/state${qs}`);
      const prevPhase = lastPhase;
      state = next;
      lastPhase = state.phase;

      // Quietly re-register if host reset the session (only when user already completed check-in with contact)
      if (profile && profile.contact && userId && state.me && !state.me.profile) {
        const rejoined = await api('/api/join', {
          method: 'POST',
          body: JSON.stringify({
            userId,
            name: profile.name,
            contact: profile.contact,
            avatar: profile.avatar,
            tag: profile.tag
          })
        }).catch(() => null);
        if (rejoined?.participant) return fetchState(true);
      }

      if (!profile || !userId || !profile.contact) {
        showOnboarding(false);
        return;
      }

      showWorkspace();
      agendaWrap.innerHTML = renderAgendaBar(state.phase);
      renderHeaderControls();
      updateTimerDisplay();

      const phaseChanged = Boolean(prevPhase && prevPhase !== state.phase);
      if (phaseChanged) {
        viewingPlazaInCollect = false;
        chatSheetBackdrop.classList.add('hidden');
        if (state.phase === 'collect') {
          showToast('⚡ 进入「灵感出逃」环节！挑个场景出点子吧', 'success', 3600);
        } else if (state.phase === 'vote') {
          showToast('🗳️ 全员投票开启！每人可投 3 票', 'success', 3600);
        } else if (state.phase === 'pk') {
          showToast('⚡ 第一名平票，进入 1 票决胜 PK！', 'success', 3800);
        } else if (state.phase === 'reveal') {
          showToast('🏆 本场最终选题揭晓啦！', 'success', 3800);
          if (!confettiPlayed) {
            confettiPlayed = true;
            launchConfetti(3600);
          }
        } else if (state.phase === 'sharing') {
          showToast('🎤 已切回分享交流与聊天广场', 'info');
        }
      } else if (state.phase === 'reveal' && !confettiPlayed) {
        confettiPlayed = true;
        launchConfetti(3200);
      } else if (state.phase !== 'reveal') {
        confettiPlayed = false;
      }

      // Avoid clobbering active typing in Step 2 or manual edit in Step 4 during background updates!
      const isTypingInFlow =
        state.phase === 'collect' &&
        !viewingPlazaInCollect &&
        (flowStep === 2 || (flowStep === 4 && showManualEdit));

      if (forceRenderStage || phaseChanged || !isTypingInFlow) {
        renderStage(phaseChanged);
      }

      if (!chatSheetBackdrop.classList.contains('hidden')) {
        renderChatMessagesInto(sheetChatFeed, false);
      }

      renderBottomBars();
    } catch (err) {
      console.error('[mobile] fetchState failed:', err);
    }
  }

  function renderHeaderControls() {
    if (!state) return;
    const isCollect = state.phase === 'collect';
    const isSharing = state.phase === 'sharing';

    btnHeaderPlaza.classList.toggle('hidden', !isCollect);
    if (isCollect) {
      btnHeaderPlaza.textContent = viewingPlazaInCollect
        ? '← 回去出点子'
        : `广场 (${state.ideas.length})`;
      btnHeaderPlaza.className = `btn btn-sm ${viewingPlazaInCollect ? 'btn-lime' : ''}`;
    }

    btnHeaderChat.classList.toggle('hidden', isSharing);
  }

  function updateTimerDisplay() {
    if (!state || !state.timer?.running || !state.timer?.endsAt) {
      timerBar.classList.add('hidden');
      return;
    }
    const cd = formatCountdown(state.timer.endsAt);
    if (!cd || cd.remainingSec <= 0) {
      timerBar.classList.remove('hidden');
      timerVal.textContent = '00:00 时间到';
      return;
    }
    timerBar.classList.remove('hidden');
    timerVal.textContent = cd.text;
  }

  function renderBottomBars() {
    if (!state) return;
    const isSharing = state.phase === 'sharing';
    const isVoting = state.phase === 'vote' || state.phase === 'pk';

    chatComposer.classList.toggle('hidden', !isSharing);
    appEl.classList.toggle('has-chat-composer', isSharing);

    voteDock.classList.toggle('hidden', !isVoting);
    appEl.classList.toggle('has-vote-dock', isVoting);

    if (isVoting) {
      if (state.phase === 'vote') {
        const max = state.settings.maxVotesPerUser;
        const used = state.me?.myVotes?.length || 0;
        const left = Math.max(0, max - used);
        dockSlots.innerHTML = Array.from({ length: max }, (_, i) => {
          const filled = i < used;
          return `<span class="ticket-slot ${filled ? 'filled' : ''}">${filled ? '★' : '☆'}</span>`;
        }).join('');
        dockCopy.innerHTML =
          left === 0
            ? `<span style="color: var(--acid-lime);">✓ ${max} 票已投完</span><br/>等待开奖`
            : `已投 ${used}/${max} 票<br/>还可投 <span style="color: var(--yellow);">${left} 票</span>`;
      } else {
        const done = Boolean(state.me?.myPkVote);
        dockSlots.innerHTML = `<span class="ticket-slot ${done ? 'filled' : ''}">${done ? '⚡' : '1'}</span>`;
        dockCopy.innerHTML = done
          ? `<span style="color: var(--acid-lime);">✓ 决胜票已投</span><br/>等待冠军揭晓`
          : `平票加赛 PK<br/><span style="color: var(--yellow);">投出 1 张决胜票</span>`;
      }
    }
  }

  /* ==================== STAGE RENDER ROUTER ==================== */
  function renderStage(autoScrollChat = false) {
    if (!state) return;
    if (state.phase === 'sharing') {
      renderSharingStage(autoScrollChat);
    } else if (state.phase === 'collect') {
      if (viewingPlazaInCollect) {
        renderPlazaAndVoteStage();
      } else {
        renderFourScreenFlow();
      }
    } else {
      renderPlazaAndVoteStage();
    }
  }

  /* ==================== STAGE 1: SHARING + LIVE CHAT PLAZA ==================== */
  function renderSharingStage(forceScroll) {
    const participants = state.participants || [];
    const msgs = state.messages || [];
    const hasNewMsg = msgs.length > lastMsgCount;
    lastMsgCount = msgs.length;

    stageRoot.innerHTML = `
      <section class="stage-now-card">
        <div class="stage-now-top">
          ${svgSharingMicArt('stage-mic-art')}
          <div style="min-width:0;">
            <div class="stage-now-title">${escapeHtml(state.stage?.title || 'cody 正在进行分享汇报...')}</div>
            <p class="stage-now-sub">${escapeHtml(state.stage?.subtitle || '')}</p>
          </div>
        </div>
        <div class="attendance-strip">
          <span class="attendance-count"><span class="hl-lime">${state.stats.participantCount} 人已入场</span></span>
          <div class="attendance-avatars">
            ${participants
              .slice(0, 14)
              .map((p) => `<span class="mini-av" title="${escapeHtml(p.name)}">${escapeHtml(p.avatar)}</span>`)
              .join('')}
          </div>
        </div>
      </section>

      <div class="chat-section-head">
        <span>💬 实时聊天广场（${msgs.length} 条）</span>
        <span>发消息或点下方表情上大屏</span>
      </div>

      <div id="live-chat-feed" class="chat-feed"></div>
    `;

    const feedEl = document.getElementById('live-chat-feed');
    renderChatMessagesInto(feedEl, forceScroll || hasNewMsg);
  }

  function renderChatMessagesInto(containerEl, scrollToBottom) {
    if (!containerEl || !state) return;
    const msgs = state.messages || [];
    if (msgs.length === 0) {
      containerEl.innerHTML = `
        <div class="chat-empty">
          现场聊天广场已开启！<br/>在下方发一句“我来啦”或点个 🔥 试试看大屏效果吧
        </div>
      `;
      return;
    }

    containerEl.innerHTML = msgs
      .map((m) => {
        const isMine = !m.isHost && m.userId === userId;
        const cls = m.isHost ? 'is-host' : isMine ? 'is-mine' : '';
        return `
          <div class="chat-msg ${cls}">
            <span class="chat-av">${escapeHtml(m.userAvatar || '⚡')}</span>
            <div class="chat-bubble-wrap">
              <div class="chat-meta">
                <span>${escapeHtml(m.userName)}</span>
                <span>${formatTime(m.createdAt)}</span>
              </div>
              <div class="chat-bubble">${escapeHtml(m.text)}</div>
            </div>
          </div>
        `;
      })
      .join('');

    if (scrollToBottom) {
      if (containerEl === sheetChatFeed) {
        containerEl.scrollTop = containerEl.scrollHeight;
      } else {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      }
    }
  }

  /* ==================== STAGE 2: 4-SCREEN VISUAL FLOW (ONE THING PER SCREEN) ==================== */
  function getMySubmittedIdea() {
    if (!state || !userId) return null;
    return state.ideas.find((i) => i.authorId === userId) || null;
  }

  function renderFourScreenFlow() {
    const myIdea = getMySubmittedIdea();
    if (myIdea && !editingIdeaId && state.settings.maxIdeasPerUser <= 1) {
      renderSubmittedSuccessCard(myIdea);
      return;
    }

    const pct = Math.round((flowStep / 4) * 100);
    const topProgress = `
      <div class="flow-top-bar">
        ${flowStep > 1 ? `<button id="btn-flow-back" type="button" class="flow-back-btn">← 返回</button>` : ''}
        <div class="flow-progress-track"><div class="flow-progress-fill" style="width:${pct}%;"></div></div>
        <span class="flow-step-text">${flowStep} / 4</span>
      </div>
    `;

    let bodyHtml = '';
    if (flowStep === 1) bodyHtml = renderScreen1Scene();
    else if (flowStep === 2) bodyHtml = renderScreen2Pain();
    else if (flowStep === 3) bodyHtml = renderScreen3Skills();
    else bodyHtml = renderScreen4BlindBox();

    stageRoot.innerHTML = topProgress + bodyHtml;
    bindFourScreenEvents();
  }

  /* Screen 1: Visual 2x3 Scene Sticker Cards (ZERO Descriptions!) */
  function renderScreen1Scene() {
    const scenes = state.meta.scenes || [];
    return `
      <section class="flow-screen">
        <h2 class="flow-title">你想在哪搞点事？</h2>
        <div class="sticker-grid" role="radiogroup" aria-label="选择场景">
          ${scenes
            .map(
              (s) => `
              <button type="button" class="sticker-card" role="radio" aria-checked="${draft.scene === s.id}" data-pick-scene="${s.id}">
                <span class="sticker-check-mark">✓</span>
                <span class="sticker-card-icon">${svgSceneIcon(s.id)}</span>
                <span class="sticker-card-label">${escapeHtml(s.short || s.label)}</span>
              </button>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  /* Screen 2: One Clean Focused Pain-Point Input */
  function renderScreen2Pain() {
    const sceneName = getSceneLabel(state.meta.scenes, draft.scene);
    return `
      <section class="flow-screen">
        <h2 class="flow-title">在「<span class="hl-yellow">${escapeHtml(sceneName)}</span>」里，<br/>最让你烦或卡壳的是啥？</h2>
        <textarea
          id="input-pain"
          class="textarea pain-textarea"
          maxlength="180"
          placeholder="一句话大白话吐槽出来就好..."
        >${escapeHtml(draft.painPoint)}</textarea>

        <div class="spark-chips">
          ${SHORT_SPARKS.map(
            (sp, i) => `<button type="button" class="spark-chip" data-spark="${i}">💡 ${escapeHtml(sp.chip)}</button>`
          ).join('')}
        </div>

        <button id="btn-s2-next" type="button" class="btn btn-lime btn-block" style="margin-top:auto;">
          下一步：选 AI 技能 →
        </button>
      </section>
    `;
  }

  /* Screen 3: Visual 2x3 AI Skill Sticker Cards (ZERO Descriptions!) */
  function renderScreen3Skills() {
    const caps = state.meta.capabilities || [];
    const count = draft.capabilities.length;
    return `
      <section class="flow-screen">
        <h2 class="flow-title">派 1～2 个 AI 技能上场 <span style="font-size:var(--text-base); color:var(--ink-muted);">(${count}/2)</span></h2>
        <div class="sticker-grid" role="group" aria-label="AI 技能">
          ${caps
            .map((c) => {
              const checked = draft.capabilities.includes(c.id);
              return `
                <button type="button" class="sticker-card" role="checkbox" aria-checked="${checked}" data-pick-cap="${c.id}">
                  <span class="sticker-check-mark">✓</span>
                  <span class="sticker-card-icon">${svgCapIcon(c.id)}</span>
                  <span class="sticker-card-label">${escapeHtml(c.label)}</span>
                </button>`;
            })
            .join('')}
        </div>

        <button id="btn-s3-generate" type="button" class="btn btn-pink btn-block" ${count === 0 ? 'disabled' : ''}>
          ✨ 让 AI 变出我的产品卡
        </button>
        <button id="btn-s3-manual" type="button" class="btn btn-ghost btn-sm btn-block">
          跳过 AI，我自己手写
        </button>
      </section>
    `;
  }

  /* Screen 4: Blind-Box Finished Poster Card (Form Hidden By Default!) */
  function renderScreen4BlindBox() {
    if (isGenerating) {
      return `
        <section class="flow-screen">
          <div class="blindbox-loading">
            <span class="spinner" style="width:36px; height:36px; border-width:4px; color: var(--hot-pink);"></span>
            <h2 class="flow-title">正在为你拆开灵感盲盒...</h2>
            <p class="field-hint">DeepSeek 正在把你的痛点拼成一张酷炫产品卡</p>
          </div>
        </section>
      `;
    }

    const sceneName = getSceneLabel(state.meta.scenes, draft.scene);
    const caps = (draft.capabilities || []).map((c) => getCapLabel(state.meta.capabilities, c));
    const features = (draft.mvpFeatures || []).filter((x) => x.trim());

    const editFormHtml = showManualEdit
      ? `
        <div class="inline-edit-panel">
          <div class="field">
            <label class="field-label" for="edit-title">产品名称</label>
            <input id="edit-title" class="input" maxlength="32" value="${escapeHtml(draft.title)}" placeholder="起个酷名字" />
          </div>
          <div class="field">
            <label class="field-label" for="edit-tagline">一句话卖点</label>
            <textarea id="edit-tagline" class="textarea" style="min-height:70px;" maxlength="100" placeholder="一句话说清怎么玩">${escapeHtml(draft.tagline)}</textarea>
          </div>
          <div class="field">
            <label class="field-label">核心亮点（选填）</label>
            <input class="input mvp-edit" data-mvp="0" maxlength="60" value="${escapeHtml(draft.mvpFeatures[0] || '')}" placeholder="亮点 1" />
            <input class="input mvp-edit" data-mvp="1" maxlength="60" value="${escapeHtml(draft.mvpFeatures[1] || '')}" placeholder="亮点 2" />
            <input class="input mvp-edit" data-mvp="2" maxlength="60" value="${escapeHtml(draft.mvpFeatures[2] || '')}" placeholder="亮点 3" />
          </div>
          <button id="btn-done-edit" type="button" class="btn btn-sm btn-ink">完成微调</button>
        </div>
      `
      : '';

    return `
      <section class="flow-screen">
        ${
          !showManualEdit
            ? `
          <div class="poster-proposal-card">
            <div class="proposal-top-bar">
              <span>${escapeHtml(sceneName)}</span>
              <span>${escapeHtml(caps.join(' + '))}</span>
            </div>
            <div class="proposal-content">
              <h2 class="proposal-title"><span class="hl-yellow">${escapeHtml(draft.title || '未命名 AI 产品')}</span></h2>
              <p class="proposal-tagline">${escapeHtml(draft.tagline || '点击下方微调或让 AI 重新生成')}</p>
              ${
                features.length
                  ? `<ul class="proposal-features">${features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
                  : ''
              }
            </div>
          </div>
        `
            : editFormHtml
        }

        <div class="proposal-actions">
          <button id="btn-launch-idea" type="button" class="btn btn-lime btn-block">
            ${editingIdeaId ? '保存修改并同步大屏 ✓' : '🚀 发射到灵感大屏'}
          </button>
          <div class="proposal-secondary-row">
            <button id="btn-remix-idea" type="button" class="btn btn-yellow" style="flex:1;">🎲 换个脑洞</button>
            <button id="btn-toggle-edit" type="button" class="btn" style="flex:1;">
              ${showManualEdit ? '👀 看卡片预览' : '✏️ 微调文字'}
            </button>
          </div>
          ${
            editingIdeaId
              ? `<button id="btn-cancel-edit" type="button" class="btn btn-ghost btn-sm btn-block">取消修改</button>`
              : ''
          }
        </div>
      </section>
    `;
  }

  function renderSubmittedSuccessCard(idea) {
    const sceneName = getSceneLabel(state.meta.scenes, idea.scene);
    stageRoot.innerHTML = `
      <section class="flow-screen">
        <div class="poster-proposal-card">
          <div class="proposal-top-bar">
            <span>✓ 已发射到大屏 · #${idea.number}</span>
            <span>${escapeHtml(sceneName)}</span>
          </div>
          <div class="proposal-content">
            <h2 class="proposal-title"><span class="hl-lime">${escapeHtml(idea.title)}</span></h2>
            <p class="proposal-tagline">${escapeHtml(idea.tagline)}</p>
            ${
              idea.mvpFeatures?.length
                ? `<ul class="proposal-features">${idea.mvpFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
                : ''
            }
          </div>
        </div>
        <div class="proposal-actions">
          <button id="btn-go-plaza" type="button" class="btn btn-lime btn-block">去广场逛大家的脑洞 →</button>
          <button id="btn-edit-submitted" type="button" class="btn btn-block">修改我的卡片</button>
        </div>
      </section>
    `;

    stageRoot.querySelector('#btn-go-plaza')?.addEventListener('click', () => {
      viewingPlazaInCollect = true;
      renderHeaderControls();
      renderStage(false);
    });

    stageRoot.querySelector('#btn-edit-submitted')?.addEventListener('click', () => {
      editingIdeaId = idea.id;
      draft = {
        scene: idea.scene || 'design',
        painPoint: idea.painPoint || '',
        capabilities: [...(idea.capabilities || [])],
        title: idea.title || '',
        tagline: idea.tagline || '',
        mvpFeatures: [idea.mvpFeatures?.[0] || '', idea.mvpFeatures?.[1] || '', idea.mvpFeatures?.[2] || ''],
        buildHint: idea.buildHint || '',
        aiEnhanced: Boolean(idea.aiEnhanced)
      };
      saveDraft();
      flowStep = 4;
      showManualEdit = false;
      renderStage(false);
    });
  }

  function bindFourScreenEvents() {
    stageRoot.querySelector('#btn-flow-back')?.addEventListener('click', () => {
      if (flowStep === 4 && showManualEdit) {
        showManualEdit = false;
        renderFourScreenFlow();
        return;
      }
      flowStep = Math.max(1, flowStep - 1);
      renderFourScreenFlow();
    });

    // Screen 1: Tap scene -> pop & auto-advance!
    stageRoot.querySelectorAll('[data-pick-scene]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.scene = btn.dataset.pickScene;
        saveDraft();
        stageRoot.querySelectorAll('[data-pick-scene]').forEach((b) => {
          b.setAttribute('aria-checked', String(b.dataset.pickScene === draft.scene));
        });
        setTimeout(() => {
          flowStep = 2;
          renderFourScreenFlow();
        }, 170);
      });
    });

    // Screen 2: Pain input & short spark chips
    const painEl = stageRoot.querySelector('#input-pain');
    if (painEl) {
      painEl.addEventListener('input', (e) => {
        draft.painPoint = e.target.value;
        saveDraft();
      });
    }
    stageRoot.querySelectorAll('[data-spark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = SHORT_SPARKS[Number(btn.dataset.spark)];
        if (!sp) return;
        draft.painPoint = sp.full;
        saveDraft();
        if (painEl) painEl.value = sp.full;
      });
    });
    stageRoot.querySelector('#btn-s2-next')?.addEventListener('click', () => {
      if (!draft.painPoint.trim()) {
        showToast('写一句痛点，或点下方小气泡填入吧', 'error');
        painEl?.focus();
        return;
      }
      flowStep = 3;
      renderFourScreenFlow();
    });

    // Screen 3: Skill cards & AI trigger
    stageRoot.querySelectorAll('[data-pick-cap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickCap;
        const idx = draft.capabilities.indexOf(id);
        if (idx >= 0) {
          draft.capabilities.splice(idx, 1);
        } else {
          if (draft.capabilities.length >= 2) {
            showToast('最多选 2 个技能，保持方案聚焦', 'info', 1600);
            return;
          }
          draft.capabilities.push(id);
        }
        saveDraft();
        renderFourScreenFlow();
      });
    });

    stageRoot.querySelector('#btn-s3-generate')?.addEventListener('click', () => {
      if (draft.capabilities.length === 0) {
        showToast('至少挑 1 个 AI 技能吧', 'error');
        return;
      }
      flowStep = 4;
      showManualEdit = false;
      triggerDeepSeek('generate');
    });

    stageRoot.querySelector('#btn-s3-manual')?.addEventListener('click', () => {
      flowStep = 4;
      showManualEdit = true;
      renderFourScreenFlow();
    });

    // Screen 4: Blind-box card actions
    stageRoot.querySelector('#btn-remix-idea')?.addEventListener('click', () => {
      showManualEdit = false;
      triggerDeepSeek('remix');
    });

    stageRoot.querySelector('#btn-toggle-edit')?.addEventListener('click', () => {
      showManualEdit = !showManualEdit;
      renderFourScreenFlow();
    });

    stageRoot.querySelector('#btn-done-edit')?.addEventListener('click', () => {
      showManualEdit = false;
      renderFourScreenFlow();
    });

    stageRoot.querySelector('#edit-title')?.addEventListener('input', (e) => {
      draft.title = e.target.value;
      saveDraft();
    });
    stageRoot.querySelector('#edit-tagline')?.addEventListener('input', (e) => {
      draft.tagline = e.target.value;
      saveDraft();
    });
    stageRoot.querySelectorAll('.mvp-edit').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        draft.mvpFeatures[Number(inp.dataset.mvp)] = e.target.value;
        saveDraft();
      });
    });

    stageRoot.querySelector('#btn-cancel-edit')?.addEventListener('click', () => {
      editingIdeaId = null;
      showManualEdit = false;
      renderFourScreenFlow();
    });

    stageRoot.querySelector('#btn-launch-idea')?.addEventListener('click', launchIdeaToWall);
  }

  async function triggerDeepSeek(mode) {
    isGenerating = true;
    renderFourScreenFlow();
    try {
      const res = await api('/api/ai/polish', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          scene: draft.scene || 'other',
          painPoint: draft.painPoint,
          capabilities: draft.capabilities,
          draftTitle: mode === 'remix' ? '' : draft.title,
          draftTagline: mode === 'remix' ? '' : draft.tagline,
          mode
        })
      });
      const r = res.result;
      draft.title = r.title || draft.title;
      draft.tagline = r.tagline || draft.tagline;
      draft.mvpFeatures = [r.mvpFeatures?.[0] || '', r.mvpFeatures?.[1] || '', r.mvpFeatures?.[2] || ''];
      draft.buildHint = r.buildHint || '';
      draft.aiEnhanced = !r.fallback;
      saveDraft();
    } catch (err) {
      showToast(err.message, 'error');
      showManualEdit = true;
    } finally {
      isGenerating = false;
      renderFourScreenFlow();
    }
  }

  async function launchIdeaToWall() {
    if (!draft.title.trim() || !draft.tagline.trim()) {
      showToast('先填好产品名和一句话卖点再发射哦', 'error');
      showManualEdit = true;
      renderFourScreenFlow();
      return;
    }
    const btn = stageRoot.querySelector('#btn-launch-idea');
    if (btn) btn.disabled = true;
    try {
      await api('/api/ideas', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          ideaId: editingIdeaId || undefined,
          scene: draft.scene || 'other',
          painPoint: draft.painPoint,
          capabilities: draft.capabilities,
          title: draft.title,
          tagline: draft.tagline,
          mvpFeatures: (draft.mvpFeatures || []).filter((x) => x.trim()),
          buildHint: draft.buildHint,
          aiEnhanced: draft.aiEnhanced
        })
      });
      editingIdeaId = null;
      showManualEdit = false;
      showToast('🚀 灵感已发射到大屏！', 'success');
      await fetchState(true);
    } catch (err) {
      showToast(err.message, 'error');
      if (btn) btn.disabled = false;
    }
  }

  /* ==================== COMPACT EXPANDABLE PLAZA / VOTE / PK / REVEAL ==================== */
  function renderPlazaAndVoteStage() {
    const phase = state.phase;
    let headerHtml = '';
    let ideas = [...state.ideas];

    if (phase === 'vote') {
      headerHtml = `
        <div class="phase-callout">
          <h2 class="flow-title" style="font-size:1.35rem;">挑出最想一起做的 ${state.settings.maxVotesPerUser} 个点子！</h2>
          <p class="field-hint">轻点卡片可展开看详情，截止前可随时改票</p>
        </div>
      `;
    } else if (phase === 'pk') {
      ideas = state.ideas.filter((i) => state.pkCandidateIds.includes(i.id));
      headerHtml = `
        <div class="phase-callout pk-callout">
          <h2 class="flow-title" style="font-size:1.35rem;">⚡ 冠军加赛 PK 轮</h2>
          <p style="font-size:var(--text-sm); opacity:0.92;">第一名平票！请投出你最关键的 1 票</p>
        </div>
      `;
    } else if (phase === 'reveal') {
      ideas = rankIdeas(state.ideas, state.pkCandidateIds, state.pkWinnerIds);
      const top = ideas[0];
      headerHtml = top
        ? `
          <div class="phase-callout reveal-callout">
            <h2 class="flow-title" style="font-size:1.35rem;">🏆 本场最终选题</h2>
            <p style="font-size:1.15rem; font-weight:900;">#${top.number}《${escapeHtml(top.title)}》 · ${top.voteCount || 0} 票</p>
            <p style="font-size:var(--text-sm); font-weight:700;">${escapeHtml(top.tagline)}</p>
          </div>
        `
        : '';
    }

    const listHtml =
      ideas.length === 0
        ? `
          <div class="empty-state">
            <p style="font-weight:900; font-size:var(--text-lg);">广场还在等第一张灵感卡</p>
            <p class="field-hint">点右上角「← 回去出点子」发射第一颗火花吧！</p>
          </div>
        `
        : `<div class="idea-list">${ideas.map((idea, idx) => renderCompactIdeaCard(idea, idx)).join('')}</div>`;

    stageRoot.innerHTML = headerHtml + listHtml;

    stageRoot.querySelectorAll('[data-toggle-expand]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.toggleExpand;
        if (expandedIdeaIds.has(id)) expandedIdeaIds.delete(id);
        else expandedIdeaIds.add(id);
        renderPlazaAndVoteStage();
      });
    });

    stageRoot.querySelectorAll('[data-fire-id]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await api(`/api/ideas/${encodeURIComponent(btn.dataset.fireId)}/fire`, {
            method: 'POST',
            body: JSON.stringify({ userId })
          });
          await fetchState(false);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    stageRoot.querySelectorAll('[data-vote-id]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          const res = await api('/api/vote', {
            method: 'POST',
            body: JSON.stringify({ userId, ideaId: btn.dataset.voteId })
          });
          showToast(res.voted ? '已投票 ✓' : '已取消该票', res.voted ? 'success' : 'info', 1300);
          await fetchState(false);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function renderCompactIdeaCard(idea, rankIndex) {
    const phase = state.phase;
    const isMine = idea.authorId === userId;
    const isVoted = phase === 'pk' ? idea.pkVotedByMe : idea.votedByMe;
    const isWinner = phase === 'reveal' && rankIndex === 0 && (idea.voteCount || 0) > 0;
    const expanded = expandedIdeaIds.has(idea.id);
    const sceneName = getSceneLabel(state.meta.scenes, idea.scene);

    let prefix = `#${idea.number}`;
    if (phase === 'reveal') {
      prefix = rankIndex === 0 ? '🏆 第1名' : rankIndex === 1 ? '🥈 第2名' : rankIndex === 2 ? '🥉 第3名' : `第${rankIndex + 1}名`;
    }

    let actionBtn = '';
    if (phase === 'collect') {
      actionBtn = `<button type="button" class="fire-btn" aria-pressed="${idea.firedByMe}" data-fire-id="${idea.id}">🔥 ${idea.fireCount}</button>`;
    } else if (phase === 'vote') {
      actionBtn =
        isMine && !state.settings.allowSelfVote
          ? `<span class="field-hint" style="font-weight:800;">我的点子</span>`
          : `<button type="button" class="btn btn-sm ${isVoted ? 'btn-pink' : 'btn-lime'}" data-vote-id="${idea.id}">${isVoted ? '已投 ✓' : '投它一票'}</button>`;
    } else if (phase === 'pk') {
      actionBtn = `<button type="button" class="btn btn-sm ${isVoted ? 'btn-pink' : 'btn-yellow'}" data-vote-id="${idea.id}">${isVoted ? '已选 ✓' : '投决胜票'}</button>`;
    } else {
      actionBtn = `<span class="vote-count-pill">${idea.voteCount || 0} 票</span>`;
    }

    return `
      <article class="idea-card accent-${escapeHtml(idea.accent || 'lime')} ${isVoted ? 'is-voted' : ''} ${isWinner ? 'is-winner' : ''}">
        <div class="idea-stripe"></div>
        <div class="idea-body">
          <div class="idea-tap-area" data-toggle-expand="${idea.id}">
            <div class="idea-top-row">
              <span>${prefix} · ${escapeHtml(sceneName)}</span>
              <span>${expanded ? '收起 ▴' : '详情 ▾'}</span>
            </div>
            <h3 class="idea-title">${escapeHtml(idea.title)}</h3>
            <p class="idea-tagline">${escapeHtml(idea.tagline)}</p>
          </div>
          ${
            expanded
              ? `
            <div class="idea-expand-body">
              <div><strong>痛点：</strong>${escapeHtml(idea.painPoint)}</div>
              ${
                idea.mvpFeatures?.length
                  ? `<ul class="idea-mvp-list">${idea.mvpFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
                  : ''
              }
            </div>
          `
              : ''
          }
          <div class="idea-footer">
            <div class="idea-author">
              <span>${escapeHtml(idea.authorAvatar || '⚡')}</span>
              <span>${escapeHtml(idea.authorName)}</span>
            </div>
            ${actionBtn}
          </div>
        </div>
      </article>
    `;
  }

  /* ==================== BOOTSTRAP ==================== */
  initStaticArt();
  setInterval(updateTimerDisplay, 1000);

  if (profile && userId && profile.contact) {
    showWorkspace();
  } else {
    showOnboarding(false);
  }

  fetchState(true);
  createRealtimeSync({
    onSync: () => fetchState(false),
    onReaction: (payload) => spawnFloatingReaction(payload.emoji, payload.userName)
  });
})();
