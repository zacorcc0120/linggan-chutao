const fs = require('fs');
const path = require('path');
const { SCENE_OPTIONS, CAPABILITY_OPTIONS } = require('./store');

const ENV_PATH = path.join(__dirname, '..', '.env');

let runtimeApiKey = (process.env.DEEPSEEK_API_KEY || '').trim();
const baseUrl = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
const modelName = (process.env.DEEPSEEK_MODEL || 'deepseek-chat').trim();

// Simple per-user sliding window rate limiter: max 8 calls / 60s
const rateBuckets = new Map();

function hasDeepSeekKey() {
  return Boolean(runtimeApiKey && runtimeApiKey.length > 8);
}

function setRuntimeApiKey(newKey) {
  const clean = String(newKey || '').trim();
  runtimeApiKey = clean;
  try {
    let content = '';
    if (fs.existsSync(ENV_PATH)) {
      content = fs.readFileSync(ENV_PATH, 'utf8');
    }
    if (/^DEEPSEEK_API_KEY=/m.test(content)) {
      content = content.replace(/^DEEPSEEK_API_KEY=.*$/m, `DEEPSEEK_API_KEY=${clean}`);
    } else {
      content = `${content.trimEnd()}\nDEEPSEEK_API_KEY=${clean}\n`;
    }
    fs.writeFileSync(ENV_PATH, content, 'utf8');
  } catch (err) {
    console.warn('[deepseek] Unable to persist API key to .env:', err.message);
  }
  return hasDeepSeekKey();
}

function checkRateLimit(userId) {
  const key = userId || 'anon';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxCalls = 8;
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxCalls) {
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return true;
}

function buildFallbackSuggestion({ scene, painPoint, capabilities, customCapability, draftTitle }) {
  const sceneObj = SCENE_OPTIONS.find((s) => s.id === scene);
  const capNames = (capabilities || [])
    .map((id) => CAPABILITY_OPTIONS.find((c) => c.id === id)?.label?.split(' / ')[0] || id)
    .filter(Boolean);
  if (customCapability) capNames.push(customCapability);

  const shortPain = String(painPoint || '').trim().slice(0, 18);
  const title =
    (draftTitle && draftTitle.trim()) ||
    `${sceneObj ? sceneObj.label.split(' / ')[0] : '灵感'}AI小帮手`;

  return {
    title: title.slice(0, 16),
    tagline: `用${capNames.join(' + ') || 'AI 能力'}一键搞定「${shortPain || '日常痛点'}」`,
    mvpFeatures: [
      `输入或上传你的「${shortPain || '当前困扰'}」素材`,
      `调用${capNames[0] || 'AI 智能分析'}3秒给出可执行方案`,
      '支持一键切换风格并导出结果直接分享'
    ],
    buildHint: '用单页网页 + 大模型接口，现场2小时内即可做出可体验的MVP',
    fallback: true
  };
}

async function polishIdeaWithDeepSeek({
  userId,
  scene,
  painPoint,
  capabilities,
  customCapability,
  draftTitle,
  draftTagline,
  mode = 'generate'
}) {
  const cleanPain = String(painPoint || '').trim();
  if (!cleanPain) {
    throw new Error('请先在第 1 步写下你的真实痛点，AI 才能帮你发散点子');
  }

  if (!checkRateLimit(userId)) {
    throw new Error('AI 刚刚帮你开了太多次脑洞啦，歇 15 秒再试吧');
  }

  if (!hasDeepSeekKey()) {
    return {
      ...buildFallbackSuggestion({ scene, painPoint: cleanPain, capabilities, customCapability, draftTitle }),
      notice: '当前未配置 DeepSeek API Key，已为你生成离线参考模板（可直接手动编辑，或由主持人在大屏后台配置 Key）'
    };
  }

  const sceneLabel = SCENE_OPTIONS.find((s) => s.id === scene)?.label || scene || '日常创意';
  const capLabels = (Array.isArray(capabilities) ? capabilities : [])
    .map((id) => {
      const found = CAPABILITY_OPTIONS.find((c) => c.id === id);
      return found ? `${found.label}（${found.desc}）` : id;
    });
  if (customCapability) capLabels.push(customCapability);

  const systemPrompt = [
    '你是「灵感出逃」桂林雁山区线下AI沙龙的创意产品策划师。',
    '现场是一群高校创作者、设计师、开发者和AI爱好者，大家要一起选出一个有趣、轻量化、而且能在几小时内用AI做出初版Demo的产品点子。',
    '请根据参与者提供的痛点和选中的AI能力，帮他们把灵感包装成一张让人眼前一亮、接地气、年轻好玩且可落地的AI产品提案卡。',
    '要求：',
    '1. 严格输出 JSON 对象，不要输出任何额外解释或 Markdown 代码块。',
    '2. 字段必须包含：',
    '   - title: 4~10个中文字的产品名，有网感、有记忆点，别太官话。',
    '   - tagline: 一句话卖点，15~32个字，让人一眼明白为什么想用它。',
    '   - mvpFeatures: 包含 3 条字符串的数组，每条 12~26 字，描述具体可落地的最小功能闭环。',
    '   - buildHint: 一句话（18~36字），说明现场怎么用AI快速拼出可玩的Demo。',
    '3. 文案禁止使用空泛套话，要具体、有画面感。'
  ].join('\n');

  const userPrompt = [
    `场景：${sceneLabel}`,
    `参与者的真实痛点：${cleanPain}`,
    `选中的 AI 超能力：${capLabels.length > 0 ? capLabels.join('；') : '自由搭配最合适的 AI 能力'}`,
    draftTitle ? `参与者草稿名称：${draftTitle}` : '',
    draftTagline ? `参与者草稿想法：${draftTagline}` : '',
    mode === 'remix'
      ? '请跳出常规思路，换一个更有反差感、更好玩、更让人想投票的新角度重新包装！'
      : '请输出一套最抓人眼球、在现场投票中容易脱颖而出的 AI 产品方案。'
  ]
    .filter(Boolean)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 22000);

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${runtimeApiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        temperature: mode === 'remix' ? 1.05 : 0.85,
        max_tokens: 450,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('[deepseek] API error:', resp.status, errText.slice(0, 300));
      return {
        ...buildFallbackSuggestion({ scene, painPoint: cleanPain, capabilities, customCapability, draftTitle }),
        notice: `DeepSeek 接口返回异常 (${resp.status})，已切换为离线参考模板，可直接手动编辑提交`
      };
    }

    const data = await resp.json();
    const rawContent = data?.choices?.[0]?.message?.content || '';
    const cleanedJson = rawContent
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleanedJson);
    const features = Array.isArray(parsed.mvpFeatures)
      ? parsed.mvpFeatures.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
      : [];

    return {
      title: String(parsed.title || '').trim().slice(0, 28) || 'AI 灵感实验室',
      tagline: String(parsed.tagline || '').trim().slice(0, 90) || cleanPain,
      mvpFeatures: features.length > 0 ? features : ['输入你的核心痛点', 'AI 自动生成定制结果', '一键保存分享'],
      buildHint: String(parsed.buildHint || '').trim().slice(0, 90),
      fallback: false
    };
  } catch (err) {
    clearTimeout(timeout);
    console.error('[deepseek] Request failed:', err.message);
    return {
      ...buildFallbackSuggestion({ scene, painPoint: cleanPain, capabilities, customCapability, draftTitle }),
      notice: 'DeepSeek 响应超时或网络波动，已生成离线参考模板，你可以直接修改后提交'
    };
  }
}

module.exports = {
  hasDeepSeekKey,
  setRuntimeApiKey,
  polishIdeaWithDeepSeek
};
