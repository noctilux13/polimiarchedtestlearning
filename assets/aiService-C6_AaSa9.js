var e=()=>localStorage.getItem(`aiApiKey`)||localStorage.getItem(`groqApiKey`)||``,t=()=>localStorage.getItem(`aiApiEndpoint`)||`https://api.deepseek.com/v1`,n=()=>localStorage.getItem(`aiApiModel`)||`deepseek-chat`,r=()=>localStorage.getItem(`cfWorkerUrl`)||``;function i(e){return e?e.replace(/<think>[\s\S]*?<\/think>\s*/gi,``).trim():``}async function a({prompt:a,systemPrompt:o=``,jsonFormat:s=!1}){let c=e().trim(),l=t().trim()||`https://api.deepseek.com/v1`,u=n().trim()||`deepseek-chat`,d=r().trim();if(!c&&!d)throw Error(`未检测到有效 API Key。请前往「系统设置」配置您的 AI 接口密钥。`);if(c.startsWith(`gsk_`)?((l.includes(`deepseek.com`)||!l)&&(l=`https://api.groq.com/openai/v1`),(u===`deepseek-chat`||u.includes(`llama3`)||u.includes(`llama-3.3`)||u.includes(`llama-3.1`)||u.includes(`mixtral`)||u.includes(`gemma`))&&(u=`qwen/qwen3.8-27b`)):c.startsWith(`sk-ant-`)?l.includes(`anthropic.com`)||(l=`https://api.anthropic.com/v1`,u=`claude-3-5-sonnet-20241022`):c.startsWith(`sk-or-`)&&l.includes(`deepseek.com`)&&(l=`https://openrouter.ai/api/v1`,u=`deepseek/deepseek-r1`),l.includes(`api.anthropic.com`)){let e=l;e.endsWith(`/messages`)||(e=e.replace(/\/+$/,``)+`/messages`);let t={"Content-Type":`application/json`,"x-api-key":c,"anthropic-version":`2023-06-01`,"dangerously-allow-browser":`true`},n={model:u||`claude-3-5-sonnet-20241022`,max_tokens:2e3,messages:[{role:`user`,content:a}]};o&&(n.system=o);let r=await fetch(e,{method:`POST`,headers:t,body:JSON.stringify(n)});if(!r.ok){let e=await r.text();throw Error(`Claude API [${r.status}]: ${e}`)}return i((await r.json()).content?.[0]?.text||``)}let f=[];o&&f.push({role:`system`,content:o}),f.push({role:`user`,content:a});let p={model:u||`deepseek-chat`,messages:f,temperature:.6,max_tokens:2e3};s&&(p.response_format={type:`json_object`});let m=l;m.includes(`/chat/completions`)||(m=m.replace(/\/+$/,``)+`/chat/completions`);let h={"Content-Type":`application/json`};d&&(m=d),c&&(h.Authorization=`Bearer ${c}`);try{let e=await fetch(m,{method:`POST`,headers:h,body:JSON.stringify(p)});if(e.status===429&&m.includes(`groq.com`)&&p.model===`openai/gpt-oss-120b`){console.warn(`Groq 120b rate limited, auto-falling back to openai/gpt-oss-20b...`);let t={...p,model:`openai/gpt-oss-20b`};e=await fetch(m,{method:`POST`,headers:h,body:JSON.stringify(t)})}if(!e.ok){let t=await e.text(),n=t;try{n=JSON.parse(t).error?.message||t}catch{}throw Error(`API 响应异常 [${e.status}] (${p.model}): ${n}`)}return i((await e.json()).choices?.[0]?.message?.content||``)}catch(e){throw console.error(`AI Service Call Error:`,e),e}}async function o(e,t=3){let n=await a({prompt:`Generate ${t} multiple-choice quiz questions about "${e||`20th Century Modern Art movements like Futurism, Dadaism, Surrealism, De Stijl, Pop Art, and European Architecture`}".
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
}`,systemPrompt:`You are a concise art history examination author. Return pure JSON only with a "questions" array. No preamble or markdown conversation.`,jsonFormat:!0});try{let e=JSON.parse(n);return e.questions||e}catch(e){let t=n.match(/```(?:json)?\s*([\s\S]*?)\s*```/);if(t){let e=JSON.parse(t[1]);return e.questions||e}throw e}}async function s(e,t,n,r=[]){return await a({prompt:`请对以下艺术作品进行精炼学术解析：
- 作品名称：${e}
- 艺术家/建筑师：${t}
- 艺术流派：${n}
${r&&r.length>0?`- 核心要点：${r.join(`；`)}`:``}

请直接按以下三点精要阐述：
1. 【时代语境与思想源流】（概括历史背景与核心观念）
2. 【视觉语言与形式分析】（深入构图法则、色彩光影、线条动势或空间结构）
3. 【艺术史考点要义】（提炼该作在研考与艺术史谱系中的核心考点）`,systemPrompt:`你是一位精炼严谨的艺术史学者与学术导师。
【严格输出规范】
1. 直奔核心，严禁任何问候寒暄、讲课式口癖（如“大家好”、“今天我们来分析”）或结语套话。
2. 语言高密度、精炼沉稳、学术准确，杜绝空洞铺垫与浮夸修辞。
3. 篇幅严格控制在 250–350 字之间，条理清晰、一针见血。`})}async function c(e){let t=Object.entries(e.domainStats||{}).map(([e,t])=>{let n=t.total>0?Math.round(t.correct/t.total*100):0;return`  * ${e}: ${t.correct}/${t.total} (${n}%)`}).join(`
`),n=Object.values(e.wrongQuestions||{}).filter(e=>e.status===`active`).length,r=(e.examHistory||[]).length;return await a({prompt:`请根据研考学习数据生成精要复习建议：
- 已研读作品数：${(e.viewedArtworks||[]).length} 件
- 综合掌握度：${Math.round(e.masteryLevel||0)}%
- 测验轮次：${(e.quizScores||[]).length} 次 · 全真模考：${r} 场
- 当前待消错题数：${n} 题
${t?`- 五大考纲分域统计：\n${t}`:``}

按三项要点精炼列出：
1. 【进度与掌握度评估】
2. 【薄弱考点与查漏方向】
3. 【后续冲刺突破建议】`,systemPrompt:`你是一位精炼严谨的艺术史教学导师。
【准则】直奔要点，杜绝客套废话，结构清晰，篇幅控制在 300 字内。`})}async function l(t,n=null,{isZh:i=!0,archedTrack:o=`en`}={}){let s=i?t.questionZh||t.questionEn:t.questionEn||t.questionZh,c=i?t.optionsZh||t.optionsEn||[]:t.optionsEn||t.optionsZh||[],l=c[t.correctAnswer]||``,u=n==null?null:c[n],d=n!=null&&n!==t.correctAnswer,f=[`A`,`B`,`C`,`D`,`E`],p=!!(e().trim()||r().trim()),m=typeof navigator>`u`||navigator.onLine,h=()=>{let e=i?t.explanationZh||t.explanationEn:t.explanationEn||t.explanationZh,r={chronology:i?`年代序列与史纲演变 (Chronology)`:`Chronological Evolution`,visual_id:i?`图像识别与作者归属 (Visual ID)`:`Visual Recognition`,avant_garde:i?`20世纪先锋艺术与现代主义建筑`:`20th-Century Avant-Garde`,artist_movement:i?`流派归属与理论体系`:`Movement Categorization`,renaissance_classical:i?`文艺复兴与古典/巴洛克体系`:`Renaissance & Classical`}[t.domain]||t.domain||`ARCHED Core`;return i?[`【苏格拉底考点透视 · ${r}】`,d&&u?`1. 干扰项拆解：你选择了 ${f[n]||`?`}「${u}」。这类选项往往在年代分期、地理归属或流派特征上构成高频混淆陷阱。`:`1. 题干锚点：本题考查「${t.subCategory||r}」，注意锁定关键年代 (${t.era||`考纲分期`}) 与核心特征。`,`2. 正解逻辑 (${f[t.correctAnswer]||`A`})：「${l}」—— ${e}`,`3. 记忆锚点 (${o===`it`?`意语ARCHED视域`:`英语ARCHED视域`})：关联标签 ${(t.tags||[]).slice(0,4).join(` / `)}，建议在时间轴中对比前后代流派差异避免混淆。`].join(`

`):[`[Socratic Diagnostic · ${r}]`,d&&u?`1. Distractor Trap: You picked ${f[n]||`?`} ("${u}"). In CISIA ARCHED exams, plausible distractors often invert chronological sequence or swap neighboring movements.`:`1. Core Focus: This item tests "${t.subCategory||r}". Anchor your recall on period cues (${t.era||`ARCHED syllabus`}).`,`2. Verification (${f[t.correctAnswer]||`A`}): "${l}" — ${e}`,`3. Retrieval Anchor: Cross-link tags [${(t.tags||[]).slice(0,4).join(`, `)}] within your timeline & flashcard review.`].join(`

`)};if(!p||!m)return h();try{let e=i?`你是米兰理工大学 ARCHED 建筑与艺术史苏格拉底式备考导师（当前偏好命名轨：${o===`it`?`意大利语规范`:`英语规范`}）。严禁寒暄客套，直接剖析考生错因与干扰项陷阱，总篇幅 180-260 字。`:`You are a concise Politecnico di Milano ARCHED Socratic tutor (${o===`it`?`Italian`:`English`} canon naming). No greetings; pinpoint the exact distractor trap and core principle in 120-180 words.`;return await a({prompt:[`题目 / Question: ${s}`,`选项 / Options:\n${c.map((e,t)=>`${f[t]||t}. ${e}`).join(`
`)}`,`标准答案 / Correct: ${f[t.correctAnswer]} (${l})`,d&&u?`考生错选 / Selected Trap: ${f[n]} (${u})`:`考生请求深度考点拆解`,i?`请按以下三段直接拆解：
1. 【为何选项是干扰陷阱】（指出核心时代/构造/流派混淆点）
2. 【正解核心依据】
3. 【ARCHED 同类题避坑口诀】`:`Dissect concisely in 3 parts:
1. [Why the distractor misleads]
2. [Core scholarly proof]
3. [Exam heuristic for similar items]`].join(`

`),systemPrompt:e})}catch{return h()}}export{c as a,l as i,o as n,s as r,a as t};