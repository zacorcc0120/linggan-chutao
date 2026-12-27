(() => {
  const { PHASE_META, escapeHtml, showToast, formatTime, createRealtimeSync } = window.LingganCommon;

  const STORAGE_PIN = 'linggan_cody_pin_v1';
  const STORAGE_HOST_NAME = 'linggan_host_name_v1';
  const HOST_ROSTER = ['cody', 'Kakaluoter1014'];

  let pin = localStorage.getItem(STORAGE_PIN) || sessionStorage.getItem(STORAGE_PIN) || '';
  let currentHost = localStorage.getItem(STORAGE_HOST_NAME) || 'cody';
  if (!HOST_ROSTER.includes(currentHost)) currentHost = 'cody';
  let unlocked = false;
  let state = null;

  const root = document.getElementById('host-app');

  async function api(url, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (pin) headers['x-host-pin'] = pin;
    const resp = await fetch(url, { ...options, headers });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || '操作失败');
    return data;
  }

  async function fetchState() {
    if (!unlocked) return;
    try {
      state = await api('/api/state');
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        renderConsole();
      } else {
        updateStatsOnly();
      }
    } catch (err) {
      console.error('[host] fetchState error:', err);
    }
  }

  function updateStatsOnly() {
    if (!state) return;
    const u = document.getElementById('h-stat-users');
    const m = document.getElementById('h-stat-msgs');
    const i = document.getElementById('h-stat-ideas');
    const v = document.getElementById('h-stat-votes');
    if (u) u.textContent = state.stats.participantCount;
    if (m) m.textContent = state.stats.messageCount;
    if (i) i.textContent = state.stats.ideaCount;
    if (v) v.textContent = state.phase === 'pk' ? state.stats.pkVotersCount : state.stats.votedUsersCount;
  }

  function renderLockScreen() {
    root.innerHTML = `
      <div class="host-topbar">
        <a href="/" class="btn btn-sm btn-lime" style="text-decoration:none;">← 返回大厅</a>
        <strong style="font-size:1.05rem;">⚡ 专属控场台</strong>
      </div>
      <form id="pin-form" class="host-card">
        <div class="host-card-title">输入专属口令解锁控制权</div>
        <input id="pin-input" class="input" type="password" inputmode="numeric" placeholder="请输入控场口令" autofocus required />
        <button type="submit" class="btn btn-lime btn-block">解锁遥控台 →</button>
      </form>
    `;

    root.querySelector('#pin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      pin = root.querySelector('#pin-input').value.trim();
      try {
        await api('/api/host/verify', { method: 'POST' });
        unlocked = true;
        localStorage.setItem(STORAGE_PIN, pin);
        sessionStorage.setItem(STORAGE_PIN, pin);
        showToast('专属控场台已解锁', 'success');
        await fetchState();
      } catch (err) {
        unlocked = false;
        showToast(err.message, 'error');
      }
    });
  }

  function renderConsole() {
    if (!state) return;
    const p = state.phase;
    const meta = PHASE_META[p] || PHASE_META.sharing;
    const presets = state.meta.stagePresets || [];

    root.innerHTML = `
      <div class="host-topbar">
        <a href="/" class="btn btn-sm btn-lime" style="text-decoration:none;">← 返回大厅</a>
        <strong style="font-size:1.05rem;">🎛️ 双主持控场</strong>
        <span class="phase-status ${meta.cls}">${meta.label}</span>
      </div>

      <section class="host-card">
        <div class="host-card-title">当前操作主持人（本机记住身份）</div>
        <div class="segmented" role="tablist" aria-label="选择主持人身份">
          ${HOST_ROSTER.map(
            (name) =>
              `<button type="button" class="segmented-item" role="tab" aria-selected="${currentHost === name}" data-host-name="${escapeHtml(name)}">🎤 ${escapeHtml(name)}</button>`
          ).join('')}
        </div>
        <button id="h-btn-my-turn" type="button" class="btn btn-sm btn-yellow btn-block">
          一键同步大屏与手机：${escapeHtml(currentHost)} 正在进行分享汇报...
        </button>
      </section>

      <section class="host-card">
        <div class="host-stats-grid">
          <div class="host-stat-box">
            <div id="h-stat-users" class="host-stat-val">${state.stats.participantCount}</div>
            <div class="host-stat-lbl">已入场</div>
          </div>
          <div class="host-stat-box">
            <div id="h-stat-msgs" class="host-stat-val">${state.stats.messageCount}</div>
            <div class="host-stat-lbl">聊天条数</div>
          </div>
          <div class="host-stat-box">
            <div id="h-stat-ideas" class="host-stat-val">${state.stats.ideaCount}</div>
            <div class="host-stat-lbl">灵感卡片</div>
          </div>
          <div class="host-stat-box">
            <div id="h-stat-votes" class="host-stat-val">${p === 'pk' ? state.stats.pkVotersCount : state.stats.votedUsersCount}</div>
            <div class="host-stat-lbl">已投票人</div>
          </div>
        </div>
      </section>

      <section class="host-card">
        <div class="host-card-title">1. 一键切换全场进度（同步所有手机和大屏）</div>
        <div class="phase-grid">
          <button type="button" class="btn ${p === 'sharing' ? 'btn-blue' : ''}" data-phase="sharing">1. 分享 & 群聊</button>
          <button type="button" class="btn ${p === 'collect' ? 'btn-lime' : ''}" data-phase="collect">2. 开启灵感提取</button>
          <button type="button" class="btn ${p === 'vote' ? 'btn-pink' : ''}" data-phase="vote">3. 全员限时投票</button>
          <button type="button" class="btn ${p === 'reveal' ? 'btn-yellow' : ''}" data-phase="reveal">4. 揭晓最终选题</button>
        </div>
        ${
          state.hasTopTie || p === 'pk'
            ? `<button type="button" class="btn btn-pink btn-block" data-phase="pk">⚡ 第一名平票！发起 1 票决胜 PK</button>`
            : `<button type="button" class="btn btn-sm btn-ghost" data-phase="pk">⚡ 发起平票加赛 PK（仅平票时可用）</button>`
        }
      </section>

      <section class="host-card">
        <div class="host-card-title">2. 更新手机端「当前进行中」& 主持提问</div>
        <div class="preset-list">
          ${presets
            .map((pr, idx) => `<button type="button" class="preset-chip" data-preset="${idx}">${escapeHtml(pr.title.slice(0, 15))}</button>`)
            .join('')}
        </div>
        <div style="display:flex; gap:8px;">
          <input id="h-stage-title" class="input" style="flex:1;" value="${escapeHtml(state.stage?.title || '')}" placeholder="输入当前活动状态..." />
          <button id="h-btn-stage" type="button" class="btn btn-sm btn-lime">更新</button>
        </div>
        <div style="display:flex; gap:8px; padding-top:6px; border-top:1.5px dashed rgba(17,17,17,0.18);">
          <input id="h-host-msg" class="input" style="flex:1;" placeholder="以 ${escapeHtml(currentHost)}（主持）发高亮群聊提问..." />
          <button id="h-btn-chat" type="button" class="btn btn-sm btn-yellow">发送</button>
        </div>
      </section>

      <section class="host-card">
        <div class="host-card-title">3. 现场倒计时</div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-sm" data-timer="180">3 分钟</button>
          <button type="button" class="btn btn-sm" data-timer="300">5 分钟</button>
          <button type="button" class="btn btn-sm" data-timer="600">10 分钟</button>
          <button type="button" class="btn btn-sm btn-ghost" data-timer="0">清除倒计时</button>
        </div>
      </section>

      <section class="host-card">
        <div class="host-card-title">4. 远程控大屏放大 & 点子管理（${state.ideas.length} 个）</div>
        ${
          state.spotlightIdeaId
            ? `<button id="h-clear-spot" type="button" class="btn btn-sm btn-ink">关闭大屏当前放大卡片</button>`
            : ''
        }
        <div class="idea-ctrl-list">
          ${
            state.ideas.length === 0
              ? '<span class="field-hint">暂无提交的灵感卡片</span>'
              : state.ideas
                  .map(
                    (i) => `
                    <div class="idea-ctrl-row">
                      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                        <strong>#${i.number}</strong> ${escapeHtml(i.title)}（${escapeHtml(i.authorName)}）
                      </span>
                      <div style="display:flex; gap:6px; flex-shrink:0;">
                        <button type="button" class="btn btn-sm ${state.spotlightIdeaId === i.id ? 'btn-lime' : ''}" data-spot="${i.id}">大屏放大</button>
                        <button type="button" class="btn btn-sm btn-pink" data-del="${i.id}">删</button>
                      </div>
                    </div>`
                  )
                  .join('')
          }
        </div>
      </section>

      <section class="host-card">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <div class="host-card-title">5. 签到名单（已签到 ${state.participants.length} 人）</div>
          <button id="h-export-checkin" type="button" class="btn btn-sm btn-lime">导出签到表 CSV</button>
        </div>
        <div class="idea-ctrl-list">
          ${
            state.participants.length === 0
              ? '<span class="field-hint">暂时还没有人扫码签到</span>'
              : state.participants
                  .map(
                    (u, idx) => `
                    <div class="idea-ctrl-row" style="align-items:flex-start;">
                      <div style="min-width:0; flex:1;">
                        <div style="font-weight:900;">
                          ${state.participants.length - idx}. ${escapeHtml(u.avatar || '⚡')} ${escapeHtml(u.name)}
                          ${u.tag ? `<span style="color:var(--ink-muted); font-weight:700;">· ${escapeHtml(u.tag)}</span>` : ''}
                        </div>
                        <div style="font-size:var(--text-sm); color:var(--cobalt); font-weight:800; margin-top:2px; word-break:break-all;">
                          联系方式：${escapeHtml(u.contact || '未填')}
                        </div>
                      </div>
                      <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:700; flex-shrink:0;">
                        ${formatTime(u.joinedAt)}
                      </span>
                    </div>`
                  )
                  .join('')
          }
        </div>
      </section>

      <section class="host-card">
        <div class="host-card-title">6. 规则与工具箱</div>
        <label class="toggle-row">
          <span>投票中隐藏实时票数（保留悬念）</span>
          <input id="h-hide-votes" type="checkbox" ${state.settings.hideVoteCountsWhileVoting ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>允许投自己提交的点子</span>
          <input id="h-self-vote" type="checkbox" ${state.settings.allowSelfVote ? 'checked' : ''} />
        </label>
        <p class="field-hint">DeepSeek AI：<strong>${state.meta.hasDeepSeekKey ? '已内置接入 ✅' : '未配置'}</strong></p>
        <button id="h-export" type="button" class="btn btn-sm btn-yellow btn-block">导出全部共创结果（Markdown）</button>
        <button id="h-demo" type="button" class="btn btn-sm btn-block">填充演示数据（群聊 + 6 个点子）</button>
        <button id="h-reset" type="button" class="btn btn-sm btn-pink btn-block">清空重置全场数据（开场前清零）</button>
        <button id="h-lock" type="button" class="btn btn-sm btn-ghost btn-block">退出锁定（清除本机口令记忆）</button>
      </section>
    `;

    root.querySelectorAll('[data-host-name]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentHost = btn.dataset.hostName;
        localStorage.setItem(STORAGE_HOST_NAME, currentHost);
        showToast(`已切换主持人身份：${currentHost}`, 'success', 1600);
        renderConsole();
      });
    });

    root.querySelector('#h-btn-my-turn')?.addEventListener('click', async () => {
      try {
        await api('/api/host/stage', {
          method: 'POST',
          body: JSON.stringify({
            title: `${currentHost} 正在进行分享汇报...`,
            subtitle: '听讲的同时，随时在下方聊天广场回复互动、提问或刷表情上大屏'
          })
        });
        showToast(`已同步：${currentHost} 正在进行分享汇报`, 'success');
        await fetchState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-phase]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('/api/host/phase', { method: 'POST', body: JSON.stringify({ phase: btn.dataset.phase }) });
          showToast(`已切换：${PHASE_META[btn.dataset.phase]?.label || btn.dataset.phase}`, 'success');
          await fetchState();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pr = presets[Number(btn.dataset.preset)];
        if (!pr) return;
        await api('/api/host/stage', { method: 'POST', body: JSON.stringify(pr) });
        showToast('已更新当前活动状态', 'success');
        await fetchState();
      });
    });

    root.querySelector('#h-btn-stage')?.addEventListener('click', async () => {
      const title = root.querySelector('#h-stage-title').value.trim();
      if (!title) return;
      await api('/api/host/stage', { method: 'POST', body: JSON.stringify({ title }) });
      showToast('已同步到所有手机！', 'success');
      await fetchState();
    });

    root.querySelector('#h-btn-chat')?.addEventListener('click', async () => {
      const inp = root.querySelector('#h-host-msg');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      await api('/api/host/chat', { method: 'POST', body: JSON.stringify({ text, hostName: currentHost }) });
      showToast(`${currentHost} 主持提问已发送！`, 'success');
      await fetchState();
    });

    root.querySelectorAll('[data-timer]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sec = Number(btn.dataset.timer);
        await api('/api/host/settings', {
          method: 'POST',
          body: JSON.stringify({ timer: sec > 0 ? { action: 'start', durationSec: sec } : { action: 'clear' } })
        });
        showToast(sec > 0 ? `已开启 ${sec / 60} 分钟倒计时` : '倒计时已清除', 'success');
        await fetchState();
      });
    });

    root.querySelector('#h-clear-spot')?.addEventListener('click', async () => {
      await api('/api/host/spotlight', { method: 'POST', body: JSON.stringify({ ideaId: null }) });
      await fetchState();
    });

    root.querySelectorAll('[data-spot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextId = state.spotlightIdeaId === btn.dataset.spot ? null : btn.dataset.spot;
        await api('/api/host/spotlight', { method: 'POST', body: JSON.stringify({ ideaId: nextId }) });
        showToast(nextId ? '已在大屏全屏放大该卡片' : '已关闭大屏放大', 'success');
        await fetchState();
      });
    });

    root.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('确定删除这个点子吗？')) return;
        await api(`/api/host/ideas/${encodeURIComponent(btn.dataset.del)}`, { method: 'DELETE' });
        showToast('已删除', 'info');
        await fetchState();
      });
    });

    root.querySelector('#h-hide-votes')?.addEventListener('change', async (e) => {
      await api('/api/host/settings', { method: 'POST', body: JSON.stringify({ hideVoteCountsWhileVoting: e.target.checked }) });
      await fetchState();
    });

    root.querySelector('#h-self-vote')?.addEventListener('change', async (e) => {
      await api('/api/host/settings', { method: 'POST', body: JSON.stringify({ allowSelfVote: e.target.checked }) });
      await fetchState();
    });

    root.querySelector('#h-export-checkin')?.addEventListener('click', () => {
      window.open(`/api/host/checkin-export?pin=${encodeURIComponent(pin)}`, '_blank');
    });

    root.querySelector('#h-export')?.addEventListener('click', () => {
      window.open(`/api/host/export?pin=${encodeURIComponent(pin)}`, '_blank');
    });

    root.querySelector('#h-demo')?.addEventListener('click', async () => {
      await api('/api/host/demo', { method: 'POST' });
      showToast('已填充演示数据！', 'success');
      await fetchState();
    });

    root.querySelector('#h-reset')?.addEventListener('click', async () => {
      if (!window.confirm('确定清空所有参与人、聊天、灵感和投票？')) return;
      await api('/api/host/reset', { method: 'POST' });
      showToast('已清零重置！', 'success');
      await fetchState();
    });

    root.querySelector('#h-lock')?.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_PIN);
      sessionStorage.removeItem(STORAGE_PIN);
      pin = '';
      unlocked = false;
      renderLockScreen();
      showToast('已重新上锁', 'info');
    });
  }

  async function boot() {
    if (pin) {
      try {
        await api('/api/host/verify', { method: 'POST' });
        unlocked = true;
        await fetchState();
      } catch {
        pin = '';
        unlocked = false;
        renderLockScreen();
      }
    } else {
      renderLockScreen();
    }
    createRealtimeSync({ onSync: () => fetchState() });
  }

  boot();
})();
