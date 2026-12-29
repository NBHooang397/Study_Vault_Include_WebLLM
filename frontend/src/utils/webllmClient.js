// WebLLM chạy trên GPU của người học; chỉ tải thư viện khi người dùng bật AI
import { toBatches } from './batches.js';

export const WEBLLM_MODELS = [
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', label: 'Qwen2.5 0.5B (nhẹ nhất, nhanh)' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Qwen2.5 1.5B (cân bằng)' },
  { id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', label: 'Qwen2.5 3B (cần GPU khá)' },
];

export const supportsWebGPU = () => typeof navigator !== 'undefined' && 'gpu' in navigator;

let engine = null;
let loaded = null;

async function getEngine(modelId, onProgress) {
  if (engine && loaded === modelId) return engine;
  const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
  await engine?.unload();
  engine = null;
  engine = await CreateMLCEngine(modelId, {
    initProgressCallback: (r) => onProgress?.(r.text),
  });
  loaded = modelId;
  return engine;
}

async function chat(client, system, user, onToken) {
  const stream = await client.chat.completions.create({
    stream: true,
    temperature: 0,
    max_tokens: 380,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  let text = '';
  for await (const chunk of stream) {
    text += chunk.choices?.[0]?.delta?.content || '';
    onToken?.(text);
  }
  return text;
}

const ANSWER_PROMPT =
  'Bạn là trợ giảng Vi sinh vật thú y. Chỉ dựa đúng vào các đoạn tài liệu được cung cấp để trả lời bằng tiếng Việt đầy đủ ý chính, rõ ràng (3–6 gạch đầu dòng). ' +
  'Giữ nguyên tên khoa học, đặc điểm hình thái, phản ứng sinh hóa (+)/(-), bệnh lý và gắn đúng nhãn nguồn trong ngoặc vuông [… · Trang X]. ' +
  'Tuyệt đối không suy đoán hay thêm kiến thức ngoài tài liệu; nếu không có thông tin, chỉ trả lời đúng câu: "Tài liệu không nói rõ điều này."';

const SUMMARY_PROMPT =
  'Tóm tắt bằng tiếng Việt thành các gạch đầu dòng ngắn. Chỉ dùng nội dung được cung cấp, ' +
  'giữ thuật ngữ, con số và số trang trong ngoặc vuông.';

export async function answerWithAI({ modelId, question, context, onProgress, onToken }) {
  const client = await getEngine(modelId, onProgress);
  return chat(client, ANSWER_PROMPT, `Tài liệu:\n${context}\n\nCâu hỏi: ${question}`, onToken);
}

export async function summarizeDeck({ modelId, pages, onProgress, onToken }) {
  const client = await getEngine(modelId, onProgress);
  let parts = toBatches(pages.map((p) => ({
    label: `[Trang ${p.page}]`,
    text: `${p.title}. ${p.text} ${p.visual ? `Hình: ${p.visual}` : ''}`,
  })));
  // Vòng 1 đọc hết mọi trang; các vòng sau gộp dần cho tới khi còn một bản
  for (let round = 1; ; round += 1) {
    const results = [];
    for (let i = 0; i < parts.length; i += 1) {
      onProgress?.(`Vòng ${round}: đang tóm tắt phần ${i + 1}/${parts.length}`);
      results.push(await chat(client, SUMMARY_PROMPT, parts[i], parts.length === 1 ? onToken : null));
    }
    if (results.length === 1) return results[0];
    const merged = toBatches(results.map((text) => ({ label: '-', text })), 900);
    // Không gộp nhỏ thêm được thì ghép lại, tránh lặp mãi
    if (merged.length >= parts.length) return results.join('\n');
    parts = merged;
  }
}
