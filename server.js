require('dotenv').config();

const express = require('express');
const path = require('path');
const os = require('os');

const store = require('./lib/store');
const { hasDeepSeekKey, setRuntimeApiKey, polishIdeaWithDeepSeek } = require('./lib/deepseek');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST_PIN = String(process.env.HOST_PIN || '1227').trim();
const HOST_PATH = String(process.env.HOST_PATH || '/ctrl').trim();

app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getLanIp() {
  const nets = os.networkInterfaces();
  const preferred = [];
  const fallback = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        if (/wi-?fi|wlan|en0|ethernet|以太网/i.test(name) && !/virtual|vmware|vbox|wsl|vethernet|hyper-v/i.test(name)) {
          preferred.push(net.address);
        } else if (!/virtual|vmware|vbox|wsl|vethernet|hyper-v/i.test(name)) {
          fallback.push(net.address);
        }
      }
    }
  }
  return preferred[0] || fallback[0] || '127.0.0.1';
}

function getEffectiveJoinUrl(req) {
  const configured = store.getRawState().settings.publicUrl;
  if (configured) return configured;

  const hostHeader = req?.headers?.host || '';
  if (hostHeader && !/^localhost(?::|$)|^127\.0\.0\.1(?::|$)/i.test(hostHeader)) {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    return `${proto}://${hostHeader}`;
  }
  return `http://${getLanIp()}:${PORT}`;
}

function requireHost(req, res, next) {
  const pin = String(req.headers['x-host-pin'] || req.query.pin || req.body?.pin || '').trim();
  if (pin !== HOST_PIN) {
    return res.status(403).json({ error: '主持人口令不正确' });
  }
  next();
}

// Page routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/screen', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'screen.html'));
});

// Secret host remote control route (served from private/, impossible to guess via static files)
app.get(HOST_PATH, (req, res) => {
  res.sendFile(path.join(__dirname, 'private', 'host.html'));
});

// Real-time SSE stream
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const client = store.addSseClient(res, { connectedAt: Date.now() });
  res.write(`event: connected\ndata: ${JSON.stringify({ updatedAt: store.getRawState().updatedAt })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      store.removeSseClient(client);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    store.removeSseClient(client);
  });
});

// Snapshot state
app.get('/api/state', (req, res) => {
  const userId = req.query.userId ? String(req.query.userId) : null;
  const pin = req.headers['x-host-pin'] ? String(req.headers['x-host-pin']) : '';
  const isHost = pin === HOST_PIN;
  const snapshot = store.buildPublicSnapshot({
    userId,
    isHost,
    hasDeepSeekKey: hasDeepSeekKey()
  });
  snapshot.joinUrl = getEffectiveJoinUrl(req);
  snapshot.lanUrl = `http://${getLanIp()}:${PORT}`;
  res.json(snapshot);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, phase: store.getRawState().phase });
});

// Participant endpoints
app.post('/api/join', (req, res) => {
  try {
    const participant = store.registerParticipant(req.body || {});
    store.broadcast('update', { reason: 'join', participantName: participant.name });
    res.json({ ok: true, participant });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Live Chat Plaza
app.post('/api/chat', (req, res) => {
  try {
    const msg = store.addChatMessage({
      userId: req.body?.userId,
      text: req.body?.text,
      isHost: false
    });
    store.broadcast('update', {
      reason: 'chat_new',
      messageId: msg.id,
      userName: msg.userName,
      text: msg.text
    });
    res.json({ ok: true, message: msg });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Ephemeral Floating Emoji Reaction
const ALLOWED_REACTIONS = ['🔥', '👏', '🤯', '❤️', '😂', '⚡'];
app.post('/api/react', (req, res) => {
  const emoji = String(req.body?.emoji || '🔥').trim();
  const safeEmoji = ALLOWED_REACTIONS.includes(emoji) ? emoji : '🔥';
  const userName = String(req.body?.userName || '').trim().slice(0, 12);
  store.broadcast('reaction', { emoji: safeEmoji, userName });
  res.json({ ok: true });
});

// DeepSeek AI Polish
app.post('/api/ai/polish', async (req, res) => {
  try {
    const result = await polishIdeaWithDeepSeek(req.body || {});
    res.json({ ok: true, result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Ideas & Voting
app.post('/api/ideas', (req, res) => {
  try {
    const { idea, isNew } = store.submitIdea(req.body || {});
    store.broadcast('update', {
      reason: isNew ? 'idea_new' : 'idea_edit',
      ideaId: idea.id,
      ideaTitle: idea.title,
      authorName: idea.authorName
    });
    res.json({ ok: true, idea, isNew });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/ideas/:id/fire', (req, res) => {
  try {
    const result = store.toggleFire(req.body?.userId, req.params.id);
    store.broadcast('update', { reason: 'fire', ideaId: req.params.id });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/vote', (req, res) => {
  try {
    const result = store.toggleVote(req.body?.userId, req.body?.ideaId);
    store.broadcast('update', { reason: 'vote' });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Host endpoints
app.post('/api/host/verify', requireHost, (req, res) => {
  res.json({ ok: true, hasDeepSeekKey: hasDeepSeekKey() });
});

app.post('/api/host/phase', requireHost, (req, res) => {
  try {
    const phase = store.setPhase(req.body?.phase);
    store.broadcast('update', { reason: 'phase', phase });
    res.json({ ok: true, phase });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/host/stage', requireHost, (req, res) => {
  try {
    const stage = store.updateStage(req.body || {});
    store.broadcast('update', { reason: 'stage', stage });
    res.json({ ok: true, stage });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/host/chat', requireHost, (req, res) => {
  try {
    const msg = store.addChatMessage({
      text: req.body?.text,
      hostName: req.body?.hostName,
      isHost: true
    });
    store.broadcast('update', {
      reason: 'chat_host',
      messageId: msg.id,
      userName: msg.userName,
      text: msg.text
    });
    res.json({ ok: true, message: msg });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/host/settings', requireHost, (req, res) => {
  try {
    const patch = req.body || {};
    if (typeof patch.deepseekApiKey === 'string') {
      setRuntimeApiKey(patch.deepseekApiKey);
    }
    const settings = store.updateSettings(patch);
    store.broadcast('update', { reason: 'settings' });
    res.json({ ok: true, settings, hasDeepSeekKey: hasDeepSeekKey() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/host/spotlight', requireHost, (req, res) => {
  try {
    const spotlightIdeaId = store.setSpotlight(req.body?.ideaId || null);
    store.broadcast('update', { reason: 'spotlight', spotlightIdeaId });
    res.json({ ok: true, spotlightIdeaId });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/host/ideas/:id', requireHost, (req, res) => {
  try {
    store.deleteIdea(req.params.id);
    store.broadcast('update', { reason: 'idea_delete' });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/host/demo', requireHost, (req, res) => {
  const count = store.seedDemoData();
  store.broadcast('update', { reason: 'demo' });
  res.json({ ok: true, count });
});

app.post('/api/host/reset', requireHost, (req, res) => {
  store.resetAll();
  store.broadcast('update', { reason: 'reset' });
  res.json({ ok: true });
});

app.get('/api/host/export', requireHost, (req, res) => {
  const md = store.exportMarkdown();
  const filename = encodeURIComponent('灵感出逃-共创结果.md');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
  res.send(md);
});

app.get('/api/host/checkin-export', requireHost, (req, res) => {
  const csv = store.exportCheckinCsv();
  const filename = encodeURIComponent('灵感出逃-签到名单.csv');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
  res.send(csv);
});

app.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log('');
  console.log('======================================================');
  console.log('  ⚡ 灵感出逃 · 雁山区线下AI沙龙分享会 — 全场互动系统');
  console.log('======================================================');
  console.log(`  📱 参与者手机端：     http://localhost:${PORT}`);
  console.log(`  🖥️  现场投影大屏：     http://localhost:${PORT}/screen`);
  console.log(`  🎛️  主持专属遥控台：   http://localhost:${PORT}${HOST_PATH}`);
  console.log(`  🤖 DeepSeek API：     ${hasDeepSeekKey() ? '已配置 ✅' : '未配置'}`);
  console.log('======================================================');
  console.log('');
});
