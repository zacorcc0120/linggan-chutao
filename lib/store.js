const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const CARD_ACCENTS = ['lime', 'pink', 'blue', 'yellow', 'cyan'];

const SCENE_OPTIONS = [
  { id: 'design', label: '设计创作', short: '设计创作', hint: '海报、短片、改稿、作品集', accent: 'pink' },
  { id: 'campus', label: '校园日常', short: '校园日常', hint: '学习、社团、搭子、复习', accent: 'yellow' },
  { id: 'webgame', label: '网页游戏', short: '网页游戏', hint: '互动网页、小游戏、工具', accent: 'blue' },
  { id: 'yanshan', label: '雁山生活', short: '雁山生活', hint: '吃啥、出行、宿舍日常', accent: 'lime' },
  { id: 'social', label: '社交整活', short: '社交整活', hint: '破冰、趣味互动、脑洞', accent: 'cyan' },
  { id: 'other', label: '随便脑洞', short: '随便脑洞', hint: '一直想做的个人点子', accent: 'yellow' }
];

const CAPABILITY_OPTIONS = [
  { id: 'vision', label: '看图诊断', desc: '拍照传稿直接看懂给建议', accent: 'pink' },
  { id: 'copy', label: '写文案脚本', desc: '短片分镜、润色与总结', accent: 'yellow' },
  { id: 'visual', label: '画图生视', desc: '生成插画、海报与创意图', accent: 'lime' },
  { id: 'code', label: '写码整活', desc: '自动做出网页和小游戏', accent: 'blue' },
  { id: 'voice', label: '语音陪聊', desc: '毒舌教练或温柔语音搭子', accent: 'cyan' },
  { id: 'agent', label: '自动干活', desc: '拆解任务自动整理推进', accent: 'lime' }
];

const STAGE_PRESETS = [
  {
    title: 'cody 正在进行分享汇报...',
    subtitle: '欢迎扫码入座！听讲的同时，随时在下方聊天广场回复互动或刷表情'
  },
  {
    title: 'Kakaluoter1014 正在进行分享汇报...',
    subtitle: '听讲的同时，随时在下方聊天广场回复互动、提问或刷表情上大屏'
  },
  {
    title: '现场互动提问：你觉得这个过程怎么样？',
    subtitle: '直接在下方聊天广场回复主持人，大屏会实时上墙！'
  },
  {
    title: '案例演示 & 审美交流中...',
    subtitle: '看到喜欢的效果点个 🔥 或在群里聊聊你的想法'
  },
  {
    title: '马上进入「灵感出逃」脑暴环节！',
    subtitle: '准备好一起出点子，票选今天要一起做出来的 AI 产品'
  }
];

function createInitialState() {
  return {
    eventInfo: {
      title: '灵感出逃',
      subtitle: '雁山区线下AI沙龙分享会',
      dateText: '12月27日 3:00-6:00 PM',
      location: '桂林雁山智慧谷',
      tags: '设计 / 创作 / AI / 交流'
    },
    phase: 'sharing', // 'sharing' | 'collect' | 'vote' | 'pk' | 'reveal'
    stage: {
      title: 'cody 正在进行分享汇报...',
      subtitle: '欢迎扫码入座！听讲的同时，随时在下方聊天广场回复互动或刷表情'
    },
    settings: {
      maxVotesPerUser: 3,
      maxIdeasPerUser: 1,
      allowSelfVote: false,
      hideVoteCountsWhileVoting: true,
      publicUrl: (process.env.PUBLIC_URL || '').trim()
    },
    timer: {
      endsAt: null,
      durationSec: 0,
      running: false
    },
    spotlightIdeaId: null,
    pkCandidateIds: [],
    pkWinnerIds: [],
    participants: {},
    messages: [], // [{ id, userId, userName, userAvatar, userTag, text, isHost, createdAt }]
    ideas: [],
    votes: {},
    pkVotes: {},
    nextIdeaNumber: 1,
    updatedAt: Date.now()
  };
}

let state = loadState();
const sseClients = new Set();

function loadState() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        eventInfo: { ...base.eventInfo, ...(parsed.eventInfo || {}) },
        stage: { ...base.stage, ...(parsed.stage || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) },
        timer: { ...base.timer, ...(parsed.timer || {}) },
        messages: Array.isArray(parsed.messages) ? parsed.messages : []
      };
    }
  } catch (err) {
    console.error('[store] Failed to load state.json, starting fresh:', err.message);
  }
  return createInitialState();
}

function saveState() {
  state.updatedAt = Date.now();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error('[store] Failed to save state.json:', err.message);
  }
}

function getRawState() {
  return state;
}

function computeVoteCounts() {
  const counts = {};
  for (const idea of state.ideas) {
    counts[idea.id] = 0;
  }
  for (const list of Object.values(state.votes)) {
    if (!Array.isArray(list)) continue;
    for (const ideaId of list) {
      if (counts[ideaId] !== undefined) {
        counts[ideaId] += 1;
      }
    }
  }
  return counts;
}

function computePkVoteCounts() {
  const counts = {};
  for (const ideaId of state.pkCandidateIds) {
    counts[ideaId] = 0;
  }
  for (const ideaId of Object.values(state.pkVotes)) {
    if (counts[ideaId] !== undefined) {
      counts[ideaId] += 1;
    }
  }
  return counts;
}

function getRankedIdeas() {
  const counts = computeVoteCounts();
  const pkCounts = computePkVoteCounts();
  const hasPkResults = state.pkCandidateIds.length > 0 && Object.keys(state.pkVotes).length > 0;

  return [...state.ideas]
    .map((idea) => ({
      ...idea,
      voteCount: counts[idea.id] || 0,
      pkVoteCount: pkCounts[idea.id] || 0,
      fireCount: (idea.fires || []).length
    }))
    .sort((a, b) => {
      if (hasPkResults) {
        const aInPk = state.pkCandidateIds.includes(a.id);
        const bInPk = state.pkCandidateIds.includes(b.id);
        if (aInPk && bInPk && a.pkVoteCount !== b.pkVoteCount) {
          return b.pkVoteCount - a.pkVoteCount;
        }
      }
      if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
      if (b.fireCount !== a.fireCount) return b.fireCount - a.fireCount;
      return a.number - b.number;
    });
}

function getTopTiedIdeaIds() {
  const counts = computeVoteCounts();
  let maxVotes = 0;
  for (const v of Object.values(counts)) {
    if (v > maxVotes) maxVotes = v;
  }
  if (maxVotes === 0) return [];
  return state.ideas.filter((i) => (counts[i.id] || 0) === maxVotes).map((i) => i.id);
}

function buildPublicSnapshot({ userId = null, isHost = false, hasDeepSeekKey = false } = {}) {
  const counts = computeVoteCounts();
  const pkCounts = computePkVoteCounts();
  const hideVotes =
    !isHost &&
    state.settings.hideVoteCountsWhileVoting &&
    (state.phase === 'vote' || state.phase === 'pk');

  const myVotes = userId && Array.isArray(state.votes[userId]) ? state.votes[userId] : [];
  const myPkVote = userId ? state.pkVotes[userId] || null : null;

  const participantList = Object.values(state.participants).sort((a, b) => b.joinedAt - a.joinedAt);
  const votedUsersCount = Object.values(state.votes).filter((arr) => Array.isArray(arr) && arr.length > 0).length;
  const totalVotesCast = Object.values(state.votes).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
  const pkVotersCount = Object.keys(state.pkVotes).length;

  const ideas = state.ideas.map((idea) => {
    const base = {
      id: idea.id,
      number: idea.number,
      authorId: idea.authorId,
      authorName: idea.authorName,
      authorAvatar: idea.authorAvatar,
      authorTag: idea.authorTag,
      scene: idea.scene,
      painPoint: idea.painPoint,
      capabilities: idea.capabilities,
      customCapability: idea.customCapability || '',
      title: idea.title,
      tagline: idea.tagline,
      mvpFeatures: idea.mvpFeatures || [],
      buildHint: idea.buildHint || '',
      aiEnhanced: Boolean(idea.aiEnhanced),
      accent: idea.accent || 'lime',
      fireCount: (idea.fires || []).length,
      firedByMe: userId ? (idea.fires || []).includes(userId) : false,
      votedByMe: myVotes.includes(idea.id),
      pkVotedByMe: myPkVote === idea.id,
      inPk: state.pkCandidateIds.includes(idea.id),
      createdAt: idea.createdAt,
      updatedAt: idea.updatedAt
    };

    if (!hideVotes || state.phase === 'reveal') {
      base.voteCount = counts[idea.id] || 0;
      base.pkVoteCount = pkCounts[idea.id] || 0;
    } else {
      base.voteCount = null;
      base.pkVoteCount = null;
    }

    return base;
  });

  const topTiedIds = getTopTiedIdeaIds();
  const hasTopTie = state.phase === 'reveal' && topTiedIds.length > 1 && state.pkWinnerIds.length === 0;

  return {
    eventInfo: state.eventInfo,
    phase: state.phase,
    stage: state.stage,
    settings: { ...state.settings },
    timer: state.timer,
    spotlightIdeaId: state.spotlightIdeaId,
    pkCandidateIds: state.pkCandidateIds,
    pkWinnerIds: state.pkWinnerIds,
    hasTopTie,
    topTiedIds: state.phase === 'reveal' || isHost ? topTiedIds : [],
    stats: {
      participantCount: participantList.length,
      ideaCount: state.ideas.length,
      messageCount: state.messages.length,
      votedUsersCount,
      totalVotesCast,
      pkVotersCount
    },
    participants: participantList.slice(0, 120).map((p) => {
      const item = {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        tag: p.tag,
        joinedAt: p.joinedAt,
        hasIdea: state.ideas.some((i) => i.authorId === p.id),
        hasVoted: Array.isArray(state.votes[p.id]) && state.votes[p.id].length > 0
      };
      // Strictly expose contact info ONLY to verified hosts!
      if (isHost) {
        item.contact = p.contact || '';
      }
      return item;
    }),
    messages: state.messages.slice(-80),
    ideas,
    me: userId
      ? {
          id: userId,
          profile: state.participants[userId] || null,
          myVotes,
          myPkVote,
          myIdeaIds: state.ideas.filter((i) => i.authorId === userId).map((i) => i.id)
        }
      : null,
    meta: {
      scenes: SCENE_OPTIONS,
      capabilities: CAPABILITY_OPTIONS,
      stagePresets: STAGE_PRESETS,
      hasDeepSeekKey
    },
    updatedAt: state.updatedAt
  };
}

function addSseClient(res, meta = {}) {
  const client = { res, ...meta };
  sseClients.add(client);
  return client;
}

function removeSseClient(client) {
  sseClients.delete(client);
}

function broadcast(eventName = 'update', payload = {}) {
  const data = JSON.stringify({
    type: eventName,
    updatedAt: state.updatedAt,
    ...payload
  });
  for (const client of sseClients) {
    try {
      client.res.write(`event: ${eventName}\ndata: ${data}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function registerParticipant({ userId, name, contact, avatar, tag }) {
  const cleanName = String(name || '').trim().slice(0, 16);
  if (!cleanName) throw new Error('请先输入你的名字');

  const cleanContact = String(contact || '').trim().slice(0, 40);
  if (!cleanContact) throw new Error('请填写手机号或微信号完成签到');

  const id =
    userId && typeof userId === 'string' && userId.length <= 64
      ? userId
      : `u_${crypto.randomBytes(6).toString('hex')}`;

  const existing = state.participants[id];
  const participant = {
    id,
    name: cleanName,
    contact: cleanContact,
    avatar: String(avatar || '⚡').slice(0, 8),
    tag: String(tag || '').trim().slice(0, 14),
    joinedAt: existing ? existing.joinedAt : Date.now(),
    lastSeen: Date.now()
  };

  state.participants[id] = participant;

  for (const idea of state.ideas) {
    if (idea.authorId === id) {
      idea.authorName = participant.name;
      idea.authorAvatar = participant.avatar;
      idea.authorTag = participant.tag;
    }
  }

  saveState();
  return participant;
}

function addChatMessage({ userId, text, isHost = false, hostName = 'cody' }) {
  const cleanText = String(text || '').trim().slice(0, 200);
  if (!cleanText) throw new Error('消息不能为空');

  const safeHostName = String(hostName || 'cody').trim().slice(0, 24) || 'cody';
  let userName = `${safeHostName}（主持）`;
  let userAvatar = '🎤';
  let userTag = '主理人';
  let senderId = `host_${safeHostName}`;

  if (!isHost) {
    const p = state.participants[userId];
    if (!p) throw new Error('请先输入昵称加入活动');
    userName = p.name;
    userAvatar = p.avatar;
    userTag = p.tag || '';
    senderId = p.id;
  }

  const msg = {
    id: `msg_${crypto.randomBytes(5).toString('hex')}`,
    userId: senderId,
    userName,
    userAvatar,
    userTag,
    text: cleanText,
    isHost: Boolean(isHost),
    createdAt: Date.now()
  };

  state.messages.push(msg);
  if (state.messages.length > 150) {
    state.messages = state.messages.slice(-150);
  }
  saveState();
  return msg;
}

function updateStage({ title, subtitle }) {
  if (typeof title === 'string' && title.trim()) {
    state.stage.title = title.trim().slice(0, 60);
  }
  if (typeof subtitle === 'string') {
    state.stage.subtitle = subtitle.trim().slice(0, 120);
  }
  saveState();
  return state.stage;
}

function submitIdea({
  userId,
  ideaId,
  scene,
  painPoint,
  capabilities,
  customCapability,
  title,
  tagline,
  mvpFeatures,
  buildHint,
  aiEnhanced
}) {
  if (state.phase !== 'collect') {
    throw new Error('当前不在灵感征集环节，稍等主持人切换哦');
  }
  const participant = state.participants[userId];
  if (!participant) {
    throw new Error('请先输入昵称加入活动');
  }

  const cleanTitle = String(title || '').trim().slice(0, 32);
  const cleanTagline = String(tagline || '').trim().slice(0, 100);
  const cleanPain = String(painPoint || '').trim().slice(0, 180);

  if (!cleanTitle) throw new Error('先给产品起个名字吧');
  if (!cleanTagline) throw new Error('先填一句产品卖点吧');
  if (!cleanPain) throw new Error('先写下要解决的痛点吧');

  const cleanCaps = Array.isArray(capabilities)
    ? capabilities.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
    : [];
  const cleanMvp = Array.isArray(mvpFeatures)
    ? mvpFeatures.map((f) => String(f).trim().slice(0, 60)).filter(Boolean).slice(0, 4)
    : [];

  if (ideaId) {
    const existing = state.ideas.find((i) => i.id === ideaId && i.authorId === userId);
    if (!existing) throw new Error('找不到要修改的提案卡');
    existing.scene = String(scene || existing.scene || 'other');
    existing.painPoint = cleanPain;
    existing.capabilities = cleanCaps;
    existing.customCapability = String(customCapability || '').trim().slice(0, 24);
    existing.title = cleanTitle;
    existing.tagline = cleanTagline;
    existing.mvpFeatures = cleanMvp;
    existing.buildHint = String(buildHint || '').trim().slice(0, 100);
    existing.aiEnhanced = Boolean(aiEnhanced);
    existing.updatedAt = Date.now();
    saveState();
    return { idea: existing, isNew: false };
  }

  const userIdeas = state.ideas.filter((i) => i.authorId === userId);
  if (userIdeas.length >= state.settings.maxIdeasPerUser) {
    throw new Error(`每人最多提交 ${state.settings.maxIdeasPerUser} 个点子，可直接修改已发射的卡片`);
  }

  const number = state.nextIdeaNumber++;
  const accent = CARD_ACCENTS[(number - 1) % CARD_ACCENTS.length];
  const idea = {
    id: `idea_${crypto.randomBytes(5).toString('hex')}`,
    number,
    authorId: participant.id,
    authorName: participant.name,
    authorAvatar: participant.avatar,
    authorTag: participant.tag,
    scene: String(scene || 'other'),
    painPoint: cleanPain,
    capabilities: cleanCaps,
    customCapability: String(customCapability || '').trim().slice(0, 24),
    title: cleanTitle,
    tagline: cleanTagline,
    mvpFeatures: cleanMvp,
    buildHint: String(buildHint || '').trim().slice(0, 100),
    aiEnhanced: Boolean(aiEnhanced),
    accent,
    fires: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  state.ideas.push(idea);
  saveState();
  return { idea, isNew: true };
}

function toggleFire(userId, ideaId) {
  if (!state.participants[userId]) {
    throw new Error('请先输入昵称加入活动');
  }
  const idea = state.ideas.find((i) => i.id === ideaId);
  if (!idea) throw new Error('找不到该灵感卡片');

  if (!Array.isArray(idea.fires)) idea.fires = [];
  const idx = idea.fires.indexOf(userId);
  let active = false;
  if (idx >= 0) {
    idea.fires.splice(idx, 1);
  } else {
    idea.fires.push(userId);
    active = true;
  }
  saveState();
  return { ideaId, active, fireCount: idea.fires.length };
}

function toggleVote(userId, ideaId) {
  if (!state.participants[userId]) {
    throw new Error('请先输入昵称加入活动');
  }
  const idea = state.ideas.find((i) => i.id === ideaId);
  if (!idea) throw new Error('找不到该灵感卡片');

  if (state.phase === 'vote') {
    if (!state.settings.allowSelfVote && idea.authorId === userId) {
      throw new Error('不能投自己的点子哦，看看其他小伙伴的脑洞吧');
    }
    const list = Array.isArray(state.votes[userId]) ? [...state.votes[userId]] : [];
    const idx = list.indexOf(ideaId);
    let voted = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      if (list.length >= state.settings.maxVotesPerUser) {
        throw new Error(`每人最多投 ${state.settings.maxVotesPerUser} 票，取消一票后再改投吧`);
      }
      list.push(ideaId);
      voted = true;
    }
    state.votes[userId] = list;
    saveState();
    return { mode: 'vote', voted, myVotes: list };
  }

  if (state.phase === 'pk') {
    if (!state.pkCandidateIds.includes(ideaId)) {
      throw new Error('当前为平票加赛 PK，只能给入围点子投票');
    }
    if (state.pkVotes[userId] === ideaId) {
      delete state.pkVotes[userId];
      saveState();
      return { mode: 'pk', voted: false, myPkVote: null };
    }
    state.pkVotes[userId] = ideaId;
    saveState();
    return { mode: 'pk', voted: true, myPkVote: ideaId };
  }

  throw new Error('当前不在投票环节');
}

function setPhase(nextPhase) {
  const valid = ['sharing', 'collect', 'vote', 'pk', 'reveal'];
  if (!valid.includes(nextPhase)) {
    throw new Error('无效的阶段状态');
  }
  if (nextPhase === 'pk') {
    const tied = getTopTiedIdeaIds();
    if (tied.length < 2) {
      throw new Error('当前第一名没有平票，无需加赛 PK');
    }
    state.pkCandidateIds = tied;
    state.pkVotes = {};
    state.pkWinnerIds = [];
  } else if (nextPhase === 'reveal') {
    if (state.phase === 'pk' && state.pkCandidateIds.length > 0) {
      const pkCounts = computePkVoteCounts();
      let maxPk = 0;
      for (const v of Object.values(pkCounts)) {
        if (v > maxPk) maxPk = v;
      }
      if (maxPk > 0) {
        state.pkWinnerIds = state.pkCandidateIds.filter((id) => (pkCounts[id] || 0) === maxPk);
      }
    }
    state.timer = { endsAt: null, durationSec: 0, running: false };
    state.spotlightIdeaId = null;
  } else if (nextPhase === 'vote') {
    state.pkCandidateIds = [];
    state.pkVotes = {};
    state.pkWinnerIds = [];
    state.spotlightIdeaId = null;
  }
  state.phase = nextPhase;
  saveState();
  return state.phase;
}

function updateSettings(patch) {
  if (typeof patch.allowSelfVote === 'boolean') {
    state.settings.allowSelfVote = patch.allowSelfVote;
  }
  if (typeof patch.hideVoteCountsWhileVoting === 'boolean') {
    state.settings.hideVoteCountsWhileVoting = patch.hideVoteCountsWhileVoting;
  }
  if (typeof patch.maxVotesPerUser === 'number' && patch.maxVotesPerUser >= 1 && patch.maxVotesPerUser <= 10) {
    state.settings.maxVotesPerUser = Math.floor(patch.maxVotesPerUser);
  }
  if (typeof patch.maxIdeasPerUser === 'number' && patch.maxIdeasPerUser >= 1 && patch.maxIdeasPerUser <= 5) {
    state.settings.maxIdeasPerUser = Math.floor(patch.maxIdeasPerUser);
  }
  if (typeof patch.publicUrl === 'string') {
    state.settings.publicUrl = patch.publicUrl.trim().replace(/\/+$/, '');
  }
  if (patch.timer) {
    if (patch.timer.action === 'start' && Number(patch.timer.durationSec) > 0) {
      const sec = Math.min(3600, Math.max(10, Math.floor(Number(patch.timer.durationSec))));
      state.timer = {
        endsAt: Date.now() + sec * 1000,
        durationSec: sec,
        running: true
      };
    } else if (patch.timer.action === 'clear') {
      state.timer = { endsAt: null, durationSec: 0, running: false };
    }
  }
  saveState();
  return state.settings;
}

function setSpotlight(ideaId) {
  if (!ideaId) {
    state.spotlightIdeaId = null;
  } else {
    const exists = state.ideas.some((i) => i.id === ideaId);
    if (!exists) throw new Error('找不到该灵感卡片');
    state.spotlightIdeaId = ideaId;
  }
  saveState();
  return state.spotlightIdeaId;
}

function deleteIdea(ideaId) {
  const idx = state.ideas.findIndex((i) => i.id === ideaId);
  if (idx < 0) throw new Error('找不到该灵感卡片');
  state.ideas.splice(idx, 1);
  if (state.spotlightIdeaId === ideaId) state.spotlightIdeaId = null;
  for (const uid of Object.keys(state.votes)) {
    state.votes[uid] = (state.votes[uid] || []).filter((id) => id !== ideaId);
  }
  for (const uid of Object.keys(state.pkVotes)) {
    if (state.pkVotes[uid] === ideaId) delete state.pkVotes[uid];
  }
  state.pkCandidateIds = state.pkCandidateIds.filter((id) => id !== ideaId);
  saveState();
}

function seedDemoData() {
  const demoUsers = [
    { id: 'demo_1', name: '阿林', contact: '138****1024', avatar: '🎨', tag: '师大设计' },
    { id: 'demo_2', name: '小周同学', contact: 'wx_zhou_ai', avatar: '⚡', tag: '桂工开发' },
    { id: 'demo_3', name: '七七', contact: '159****7788', avatar: '🎬', tag: 'AI短片' },
    { id: 'demo_4', name: '土豆丝', contact: 'tudousi_gl', avatar: '🍜', tag: '桂院大三' },
    { id: 'demo_5', name: 'Echo', contact: '186****9012', avatar: '🕹️', tag: '独立游戏' },
    { id: 'demo_6', name: '野风', contact: 'yefeng2026', avatar: '🚀', tag: '零基础探索' }
  ];

  const demoIdeas = [
    {
      author: demoUsers[0],
      scene: 'design',
      painPoint: '每次做完海报和作品集总觉得哪里土，自己盯着看太久已经审美疲劳。',
      capabilities: ['vision', 'copy'],
      title: '毒舌改稿搭子',
      tagline: '上传设计稿 3 秒出「温柔/毒舌」双模式审美诊断与一键改版建议',
      mvpFeatures: ['拖入海报截图，标出排版与配色硬伤', '切换「甲方毒舌」或「学姐鼓励」人格', '自动生成 3 套配色与字体替换方案'],
      buildHint: '视觉模型识图 + 单页上传对比界面，2 小时就能跑通 Demo',
      aiEnhanced: true
    },
    {
      author: demoUsers[3],
      scene: 'yanshan',
      painPoint: '在雁山每天下课最难的课题就是「今天吃啥」，和室友互相推脱半小时。',
      capabilities: ['voice', 'code'],
      title: '雁山干饭大逃杀',
      tagline: '结合心情和预算的互动盲盒转盘，让 AI 用桂林话替你们做决定',
      mvpFeatures: ['选预算与口味，生成 3 道雁山周边觅食提案', '多人扫码一起摇手机投票大逃杀', '附带防踩雷一句话点评和干饭签文'],
      buildHint: '预置雁山周边美食库 + AI 趣味文案生成，手机扫码即玩',
      aiEnhanced: true
    },
    {
      author: demoUsers[2],
      scene: 'design',
      painPoint: '想用 AI 做个人短片，脑子里有感觉但写不出专业分镜词，人物老串脸。',
      capabilities: ['copy', 'visual'],
      title: '分镜出逃手册',
      tagline: '输入一句大白话故事，自动拆成带景别和一致性词条的 6 格分镜板',
      mvpFeatures: ['一句话故事拆解为 6 格可视化分镜卡片', '一键锁定主角外貌特征词，减少串脸', '一键复制适配即梦/可灵的提示词'],
      buildHint: 'DeepSeek 结构化输出分镜 JSON，渲染成漫画式分镜墙',
      aiEnhanced: true
    },
    {
      author: demoUsers[4],
      scene: 'webgame',
      painPoint: '线下沙龙破冰总是干巴巴自我介绍，大家低头刷手机放不开。',
      capabilities: ['code', 'voice'],
      title: '抽象人格生成器',
      tagline: '回答 3 个离谱问题，现场绘制专属「出逃通行证」并匹配全场合拍搭子',
      mvpFeatures: ['3 道脑洞快问快答，生成潮流人格卡片', '自动计算全场谁和你脑电波最合拍', '一键保存高清海报发朋友圈打卡'],
      buildHint: '前端 Canvas 合成海报 + DeepSeek 生成定制文案',
      aiEnhanced: true
    },
    {
      author: demoUsers[1],
      scene: 'campus',
      painPoint: '期末和比赛前堆了一堆 PDF 课件根本看不完，想快速抓重点又怕漏题。',
      capabilities: ['copy', 'agent'],
      title: '突击救命小抄机',
      tagline: '把凌乱笔记扔进去，30 秒压成一页高颜值闪卡 + 突击刷题机',
      mvpFeatures: ['粘贴笔记自动提炼高频考点卡片', '手机滑动刷题闪卡，坐公交也能背', 'AI 模拟严厉老师出 5 道易错题'],
      buildHint: '单页文本解析 + 闪卡交互，全校同学都刚需',
      aiEnhanced: true
    },
    {
      author: demoUsers[5],
      scene: 'webgame',
      painPoint: '零基础一直想做个人作品集主页，看了一堆教程还是卡在第一步。',
      capabilities: ['code', 'visual'],
      title: '3分钟作品集闪建',
      tagline: '和 AI 聊 3 句经历和喜欢的风格，自动拼出一套高审美个人主页源码',
      mvpFeatures: ['挑一种视觉风格（波普/极简/胶片）', '填空录入 3 个代表作品与联系方式', '实时预览并一键导出单文件 HTML'],
      buildHint: '预置 3 套高颜值模板 + DeepSeek 润色文案，现场直接用',
      aiEnhanced: true
    }
  ];

  for (const u of demoUsers) {
    state.participants[u.id] = {
      ...u,
      joinedAt: Date.now() - Math.floor(Math.random() * 180000),
      lastSeen: Date.now()
    };
  }

  if (state.messages.length === 0) {
    const baseTime = Date.now() - 90000;
    state.messages.push(
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        userId: 'host',
        userName: 'cody（主持）',
        userAvatar: '🎤',
        userTag: '主理人',
        text: '欢迎大家来到桂林雁山「灵感出逃」！刚刚这个 AI 案例流程大家感觉怎么样？直接在这里回复我～',
        isHost: true,
        createdAt: baseTime
      },
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        userId: 'demo_1',
        userName: '阿林',
        userAvatar: '🎨',
        userTag: '师大设计',
        text: '这个节奏太丝滑了！刚进场就看到大屏弹出来，好酷🔥',
        isHost: false,
        createdAt: baseTime + 15000
      },
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        userId: 'demo_4',
        userName: '土豆丝',
        userAvatar: '🍜',
        userTag: '桂院大三',
        text: '零基础也能听懂，期待等下大家一起脑暴做一个真的能用的小产品！',
        isHost: false,
        createdAt: baseTime + 32000
      }
    );
  }

  for (const item of demoIdeas) {
    if (state.ideas.some((i) => i.title === item.title)) continue;
    const number = state.nextIdeaNumber++;
    state.ideas.push({
      id: `idea_${crypto.randomBytes(5).toString('hex')}`,
      number,
      authorId: item.author.id,
      authorName: item.author.name,
      authorAvatar: item.author.avatar,
      authorTag: item.author.tag,
      scene: item.scene,
      painPoint: item.painPoint,
      capabilities: item.capabilities,
      customCapability: '',
      title: item.title,
      tagline: item.tagline,
      mvpFeatures: item.mvpFeatures,
      buildHint: item.buildHint,
      aiEnhanced: item.aiEnhanced,
      accent: CARD_ACCENTS[(number - 1) % CARD_ACCENTS.length],
      fires: demoUsers.slice(0, Math.floor(Math.random() * 4) + 1).map((u) => u.id),
      createdAt: Date.now() - Math.floor(Math.random() * 120000),
      updatedAt: Date.now()
    });
  }

  saveState();
  return state.ideas.length;
}

function resetAll() {
  const prevPublicUrl = state.settings.publicUrl;
  state = createInitialState();
  state.settings.publicUrl = prevPublicUrl;
  saveState();
}

function exportCheckinCsv() {
  const list = Object.values(state.participants).sort((a, b) => a.joinedAt - b.joinedAt);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['序号', '姓名/昵称', '联系方式', '标签', '签到时间', '是否已提灵感', '是否已投票'].map(esc).join(',')];

  list.forEach((p, idx) => {
    const t = new Date(p.joinedAt).toLocaleString('zh-CN', { hour12: false });
    const hasIdea = state.ideas.some((i) => i.authorId === p.id) ? '是' : '否';
    const hasVoted = Array.isArray(state.votes[p.id]) && state.votes[p.id].length > 0 ? '是' : '否';
    rows.push([idx + 1, p.name, p.contact || '', p.tag || '', t, hasIdea, hasVoted].map(esc).join(','));
  });

  // Add UTF-8 BOM so Windows Excel opens Chinese characters cleanly without mojibake
  return '\uFEFF' + rows.join('\r\n');
}

function exportMarkdown() {
  const ranked = getRankedIdeas();
  const sceneMap = Object.fromEntries(SCENE_OPTIONS.map((s) => [s.id, s.label]));
  const capMap = Object.fromEntries(CAPABILITY_OPTIONS.map((c) => [c.id, c.label]));
  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });

  const lines = [
    `# ${state.eventInfo.title} · ${state.eventInfo.subtitle} 共创结果`,
    '',
    `- **活动时间**：${state.eventInfo.dateText}`,
    `- **活动地点**：${state.eventInfo.location}`,
    `- **导出时间**：${nowStr}`,
    `- **参与人数**：${Object.keys(state.participants).length} 人`,
    `- **聊天互动**：${state.messages.length} 条`,
    `- **收集灵感**：${state.ideas.length} 个`,
    `- **累计票数**：${Object.values(state.votes).reduce((a, b) => a + (Array.isArray(b) ? b.length : 0), 0)} 票`,
    '',
    '---',
    '',
    '## 灵感排行榜与方案详情',
    ''
  ];

  if (ranked.length === 0) {
    lines.push('暂无已提交的灵感。');
  } else {
    ranked.forEach((idea, index) => {
      const rankBadge = index === 0 ? '🏆 第 1 名' : index === 1 ? '🥈 第 2 名' : index === 2 ? '🥉 第 3 名' : `第 ${index + 1} 名`;
      const pkNote = idea.pkVoteCount > 0 ? `（加赛 PK：${idea.pkVoteCount} 票）` : '';
      const caps = (idea.capabilities || []).map((c) => capMap[c] || c);
      if (idea.customCapability) caps.push(idea.customCapability);

      lines.push(`### ${rankBadge}｜#${idea.number} ${idea.title}（${idea.voteCount} 票${pkNote}）`);
      lines.push('');
      lines.push(`- **提出者**：${idea.authorAvatar} ${idea.authorName}${idea.authorTag ? `（${idea.authorTag}）` : ''}`);
      lines.push(`- **一句话卖点**：${idea.tagline}`);
      lines.push(`- **场景**：${sceneMap[idea.scene] || idea.scene}`);
      lines.push(`- **解决痛点**：${idea.painPoint}`);
      lines.push(`- **AI 能力**：${caps.join(' / ') || '未指定'}`);
      if (idea.mvpFeatures && idea.mvpFeatures.length > 0) {
        lines.push('- **MVP 核心功能**：');
        idea.mvpFeatures.forEach((f) => lines.push(`  - ${f}`));
      }
      if (idea.buildHint) {
        lines.push(`- **现场落地思路**：${idea.buildHint}`);
      }
      lines.push(`- **现场热度**：🔥 ${idea.fireCount}`);
      lines.push('');
    });
  }

  return lines.join('\n');
}

module.exports = {
  SCENE_OPTIONS,
  CAPABILITY_OPTIONS,
  STAGE_PRESETS,
  getRawState,
  buildPublicSnapshot,
  addSseClient,
  removeSseClient,
  broadcast,
  registerParticipant,
  addChatMessage,
  updateStage,
  submitIdea,
  toggleFire,
  toggleVote,
  setPhase,
  updateSettings,
  setSpotlight,
  deleteIdea,
  seedDemoData,
  resetAll,
  exportCheckinCsv,
  exportMarkdown
};
