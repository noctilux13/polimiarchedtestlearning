/**
 * Universal Multi-Provider AI Service
 * Supports DeepSeek, Claude, OpenAI, Groq, OpenRouter, and Custom OpenAI-compatible endpoints.
 * Includes intelligent key prefix detection and auto-routing.
 */

export const getAiApiKey = () => {
  return localStorage.getItem('aiApiKey') || localStorage.getItem('groqApiKey') || '';
};

export const getAiApiEndpoint = () => {
  return localStorage.getItem('aiApiEndpoint') || 'https://api.deepseek.com/v1';
};

export const getAiApiModel = () => {
  return localStorage.getItem('aiApiModel') || 'deepseek-chat';
};

export const getCloudflareWorkerUrl = () => {
  return localStorage.getItem('cfWorkerUrl') || '';
};

// Aliases for backward compatibility
export const getGroqApiKey = getAiApiKey;

/**
 * Clean reasoning/thinking tags from response if present
 */
function cleanAiContent(text) {
  if (!text) return '';
  return text.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();
}

/**
 * Universal AI caller supporting OpenAI-compatible and Anthropic endpoints
 */
export async function callAiService({ prompt, systemPrompt = '', jsonFormat = false }) {
  const rawKey = getAiApiKey().trim();
  let rawEndpoint = getAiApiEndpoint().trim() || 'https://api.deepseek.com/v1';
  let model = getAiApiModel().trim() || 'deepseek-chat';
  const cfWorkerUrl = getCloudflareWorkerUrl().trim();

  if (!rawKey && !cfWorkerUrl) {
    throw new Error('未检测到有效 API Key。请前往「系统设置」配置您的 AI 接口密钥。');
  }

  // ── Auto-Detect Provider by API Key Prefix ──
  if (rawKey.startsWith('gsk_')) {
    // Groq API Key detected
    if (rawEndpoint.includes('deepseek.com') || !rawEndpoint) {
      rawEndpoint = 'https://api.groq.com/openai/v1';
    }
    // Auto-update deprecated or non-groq models (preserving qwen3.8 and gpt-oss)
    if (
      model === 'deepseek-chat' ||
      model.includes('llama3') ||
      model.includes('llama-3.3') ||
      model.includes('llama-3.1') ||
      model.includes('mixtral') ||
      model.includes('gemma')
    ) {
      model = 'qwen/qwen3.8-27b';
    }
  } else if (rawKey.startsWith('sk-ant-')) {
    // Anthropic Claude Key detected
    if (!rawEndpoint.includes('anthropic.com')) {
      rawEndpoint = 'https://api.anthropic.com/v1';
      model = 'claude-3-5-sonnet-20241022';
    }
  } else if (rawKey.startsWith('sk-or-')) {
    // OpenRouter Key detected
    if (rawEndpoint.includes('deepseek.com')) {
      rawEndpoint = 'https://openrouter.ai/api/v1';
      model = 'deepseek/deepseek-r1';
    }
  }

  // 1. Anthropic Claude Direct API
  if (rawEndpoint.includes('api.anthropic.com')) {
    let endpoint = rawEndpoint;
    if (!endpoint.endsWith('/messages')) {
      endpoint = endpoint.replace(/\/+$/, '') + '/messages';
    }
    const headers = {
      'Content-Type': 'application/json',
      'x-api-key': rawKey,
      'anthropic-version': '2023-06-01',
      'dangerously-allow-browser': 'true'
    };

    const payload = {
      model: model || 'claude-3-5-sonnet-20241022',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }]
    };
    if (systemPrompt) payload.system = systemPrompt;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Claude API [${response.status}]: ${errText}`);
    }

    const data = await response.json();
    const rawText = data.content?.[0]?.text || '';
    return cleanAiContent(rawText);
  }

  // 2. Standard OpenAI-Compatible Endpoints (DeepSeek, OpenAI, Groq, OpenRouter, Moonshot, SiliconFlow, Ollama)
  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  const payload = {
    model: model || 'deepseek-chat',
    messages,
    temperature: 0.6,
    max_tokens: 2000,
  };

  if (jsonFormat) {
    payload.response_format = { type: 'json_object' };
  }

  let endpoint = rawEndpoint;
  if (!endpoint.includes('/chat/completions')) {
    endpoint = endpoint.replace(/\/+$/, '') + '/chat/completions';
  }

  const headers = {
    'Content-Type': 'application/json',
  };

  if (cfWorkerUrl) {
    endpoint = cfWorkerUrl;
    if (rawKey) headers['Authorization'] = `Bearer ${rawKey}`;
  } else if (rawKey) {
    headers['Authorization'] = `Bearer ${rawKey}`;
  }

  try {
    let response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    // If 429 Rate Limited on Groq with 120b, auto-fallback to lightweight 20b model
    if (response.status === 429 && endpoint.includes('groq.com') && payload.model === 'openai/gpt-oss-120b') {
      console.warn('Groq 120b rate limited, auto-falling back to openai/gpt-oss-20b...');
      const fallbackPayload = { ...payload, model: 'openai/gpt-oss-20b' };
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(fallbackPayload),
      });
    }

    if (!response.ok) {
      const errText = await response.text();
      let errorMsg = errText;
      try {
        const parsed = JSON.parse(errText);
        errorMsg = parsed.error?.message || errText;
      } catch (e) {}
      throw new Error(`API 响应异常 [${response.status}] (${payload.model}): ${errorMsg}`);
    }

    const data = await response.json();
    const rawText = data.choices?.[0]?.message?.content || '';
    return cleanAiContent(rawText);
  } catch (err) {
    console.error('AI Service Call Error:', err);
    throw err;
  }
}

/**
 * Generate AI Quiz
 */
export async function generateAiQuizFromContent(movementName, count = 3) {
  const systemPrompt = `You are a concise art history examination author. Return pure JSON only with a "questions" array. No preamble or markdown conversation.`;
  
  const prompt = `Generate ${count} multiple-choice quiz questions about "${movementName || '20th Century Modern Art movements like Futurism, Dadaism, Surrealism, De Stijl, Pop Art, and European Architecture'}".
Format strictly as a JSON object:
{
  "questions": [
    {
      "id": "q1",
      "text": "Question text here?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Brief explanation of why this answer is correct."
    }
  ]
}`;

  const jsonString = await callAiService({ prompt, systemPrompt, jsonFormat: true });
  try {
    const parsed = JSON.parse(jsonString);
    return parsed.questions || parsed;
  } catch (e) {
    const match = jsonString.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match) {
      const parsed = JSON.parse(match[1]);
      return parsed.questions || parsed;
    }
    throw e;
  }
}

/**
 * Generate Deep Explanation for Artwork (Concise & Razor-Sharp)
 */
export async function generateArtworkDeepDive(artworkTitle, artistName, movementName, knowledgePoints = []) {
  const systemPrompt = `你是一位精炼严谨的艺术史学者与学术导师。
【严格输出规范】
1. 直奔核心，严禁任何问候寒暄、讲课式口癖（如“大家好”、“今天我们来分析”）或结语套话。
2. 语言高密度、精炼沉稳、学术准确，杜绝空洞铺垫与浮夸修辞。
3. 篇幅严格控制在 250–350 字之间，条理清晰、一针见血。`;

  const prompt = `请对以下艺术作品进行精炼学术解析：
- 作品名称：${artworkTitle}
- 艺术家/建筑师：${artistName}
- 艺术流派：${movementName}
${knowledgePoints && knowledgePoints.length > 0 ? `- 核心要点：${knowledgePoints.join('；')}` : ''}

请直接按以下三点精要阐述：
1. 【时代语境与思想源流】（概括历史背景与核心观念）
2. 【视觉语言与形式分析】（深入构图法则、色彩光影、线条动势或空间结构）
3. 【艺术史考点要义】（提炼该作在研考与艺术史谱系中的核心考点）`;

  return await callAiService({ prompt, systemPrompt });
}

/**
 * Generate Comprehensive Study Report (Concise & Actionable)
 */
export async function generateStudyReport(progressData) {
  const systemPrompt = `你是一位精炼严谨的艺术史教学导师。
【准则】直奔要点，杜绝客套废话，结构清晰，篇幅控制在 300 字内。`;

  const domainLines = Object.entries(progressData.domainStats || {})
    .map(([dom, stat]) => {
      const acc = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
      return `  * ${dom}: ${stat.correct}/${stat.total} (${acc}%)`;
    })
    .join('\n');
  const activeWrongCount = Object.values(progressData.wrongQuestions || {}).filter(w => w.status === 'active').length;
  const examCount = (progressData.examHistory || []).length;

  const prompt = `请根据研考学习数据生成精要复习建议：
- 已研读作品数：${(progressData.viewedArtworks || []).length} 件
- 综合掌握度：${Math.round(progressData.masteryLevel || 0)}%
- 测验轮次：${(progressData.quizScores || []).length} 次 · 全真模考：${examCount} 场
- 当前待消错题数：${activeWrongCount} 题
${domainLines ? `- 五大考纲分域统计：\n${domainLines}` : ''}

按三项要点精炼列出：
1. 【进度与掌握度评估】
2. 【薄弱考点与查漏方向】
3. 【后续冲刺突破建议】`;

  return await callAiService({ prompt, systemPrompt });
}

/**
 * Socratic Tutor: Dissect why the user's selected option was a trap vs the correct ARCHED principle.
 * Includes a deterministic offline academic fallback when no API key is configured.
 */
export async function generateSocraticQuestionAnalysis(question, selectedIdx = null, { isZh = true, archedTrack = 'en' } = {}) {
  const stem = isZh ? (question.questionZh || question.questionEn) : (question.questionEn || question.questionZh);
  const opts = isZh ? (question.optionsZh || question.optionsEn || []) : (question.optionsEn || question.optionsZh || []);
  const correctOpt = opts[question.correctAnswer] || '';
  const selectedOpt = (selectedIdx !== null && selectedIdx !== undefined) ? opts[selectedIdx] : null;
  const isWrong = selectedIdx !== null && selectedIdx !== undefined && selectedIdx !== question.correctAnswer;
  const letters = ['A', 'B', 'C', 'D', 'E'];

  const hasKey = Boolean(getAiApiKey().trim() || getCloudflareWorkerUrl().trim());
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  const buildDeterministicSocratic = () => {
    const exp = isZh ? (question.explanationZh || question.explanationEn) : (question.explanationEn || question.explanationZh);
    const domainLabels = {
      chronology: isZh ? '年代序列与史纲演变 (Chronology)' : 'Chronological Evolution',
      visual_id: isZh ? '图像识别与作者归属 (Visual ID)' : 'Visual Recognition',
      avant_garde: isZh ? '20世纪先锋艺术与现代主义建筑' : '20th-Century Avant-Garde',
      artist_movement: isZh ? '流派归属与理论体系' : 'Movement Categorization',
      renaissance_classical: isZh ? '文艺复兴与古典/巴洛克体系' : 'Renaissance & Classical'
    };
    const domainName = domainLabels[question.domain] || question.domain || 'ARCHED Core';

    if (isZh) {
      return [
        `【苏格拉底考点透视 · ${domainName}】`,
        isWrong && selectedOpt
          ? `1. 干扰项拆解：你选择了 ${letters[selectedIdx] || '?'}「${selectedOpt}」。这类选项往往在年代分期、地理归属或流派特征上构成高频混淆陷阱。`
          : `1. 题干锚点：本题考查「${question.subCategory || domainName}」，注意锁定关键年代 (${question.era || '考纲分期'}) 与核心特征。`,
        `2. 正解逻辑 (${letters[question.correctAnswer] || 'A'})：「${correctOpt}」—— ${exp}`,
        `3. 记忆锚点 (${archedTrack === 'it' ? '意语ARCHED视域' : '英语ARCHED视域'})：关联标签 ${(question.tags || []).slice(0, 4).join(' / ')}，建议在时间轴中对比前后代流派差异避免混淆。`
      ].join('\n\n');
    }

    return [
      `[Socratic Diagnostic · ${domainName}]`,
      isWrong && selectedOpt
        ? `1. Distractor Trap: You picked ${letters[selectedIdx] || '?'} ("${selectedOpt}"). In CISIA ARCHED exams, plausible distractors often invert chronological sequence or swap neighboring movements.`
        : `1. Core Focus: This item tests "${question.subCategory || domainName}". Anchor your recall on period cues (${question.era || 'ARCHED syllabus'}).`,
      `2. Verification (${letters[question.correctAnswer] || 'A'}): "${correctOpt}" — ${exp}`,
      `3. Retrieval Anchor: Cross-link tags [${(question.tags || []).slice(0, 4).join(', ')}] within your timeline & flashcard review.`
    ].join('\n\n');
  };

  if (!hasKey || !isOnline) {
    return buildDeterministicSocratic();
  }

  try {
    const systemPrompt = isZh
      ? `你是米兰理工大学 ARCHED 建筑与艺术史苏格拉底式备考导师（当前偏好命名轨：${archedTrack === 'it' ? '意大利语规范' : '英语规范'}）。严禁寒暄客套，直接剖析考生错因与干扰项陷阱，总篇幅 180-260 字。`
      : `You are a concise Politecnico di Milano ARCHED Socratic tutor (${archedTrack === 'it' ? 'Italian' : 'English'} canon naming). No greetings; pinpoint the exact distractor trap and core principle in 120-180 words.`;

    const prompt = [
      `题目 / Question: ${stem}`,
      `选项 / Options:\n${opts.map((o, i) => `${letters[i] || i}. ${o}`).join('\n')}`,
      `标准答案 / Correct: ${letters[question.correctAnswer]} (${correctOpt})`,
      isWrong && selectedOpt ? `考生错选 / Selected Trap: ${letters[selectedIdx]} (${selectedOpt})` : '考生请求深度考点拆解',
      isZh
        ? `请按以下三段直接拆解：\n1. 【为何选项是干扰陷阱】（指出核心时代/构造/流派混淆点）\n2. 【正解核心依据】\n3. 【ARCHED 同类题避坑口诀】`
        : `Dissect concisely in 3 parts:\n1. [Why the distractor misleads]\n2. [Core scholarly proof]\n3. [Exam heuristic for similar items]`
    ].join('\n\n');

    return await callAiService({ prompt, systemPrompt });
  } catch {
    return buildDeterministicSocratic();
  }
}

/**
 * Interactive Assistant Chat Response (Concise & Direct)
 */
export async function generateAssistantChatResponse(userMessage, context = {}) {
  const systemPrompt = `你是一位精练严谨的艺术史随身学术助教。
【严格准则】
1. 直截了当回答问题，严禁寒暄问候、自我介绍或多余客套。
2. 语言精炼高密、论述客观，紧扣艺术史事实、形式语言与考点逻辑。
3. 篇幅适度精简（通常 150–250 字），重点明确，拒绝冗长车轱辘话。`;
  return await callAiService({ prompt: userMessage, systemPrompt });
}

export async function chatWithFloatingAssistant(contextText, userMessage) {
  const systemPrompt = `你是一位精练严谨的艺术史随身学术助教。当前研学语境：${contextText}。
【严格准则】
1. 直截了当回答问题，严禁任何寒暄问候（如“你好”、“很高兴解答”）、自我介绍或讲课式口吻。
2. 语言精炼高密、论述客观，紧扣艺术史事实、形式语言与考点逻辑。
3. 篇幅适度精简（通常 150–250 字），直击要害，避免冗长铺垫。`;
  return await callAiService({ prompt: userMessage, systemPrompt });
}
