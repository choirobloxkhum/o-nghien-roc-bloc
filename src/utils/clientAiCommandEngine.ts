import { GoogleGenAI } from '@google/genai';
import { AI_SYSTEM_INSTRUCTION } from '../constants/aiInstructions';
import {
  CANDIDATE_AI_MODELS,
  isNonRecoverableKeyError,
  runWithAiRetry,
} from './aiErrorUtils';

export async function generateClientRPDirective(
  messages: Array<{ role: 'user' | 'model' | 'assistant'; content: string }>,
  customApiKey?: string
): Promise<string> {
  const apiKey = customApiKey || (import.meta as any).env?.VITE_GEMINI_API_KEY || '';

  if (!apiKey) {
    throw new Error('Chưa cấu hình VITE_GEMINI_API_KEY cho môi trường Static / GitHub Pages.');
  }

  const ai = new GoogleGenAI({
    apiKey,
  });

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  let lastError: any = null;

  for (let i = 0; i < CANDIDATE_AI_MODELS.length; i++) {
    const modelName = CANDIDATE_AI_MODELS[i];
    const maxRetries = i === 0 ? 2 : 1;

    try {
      const response = await runWithAiRetry(
        () =>
          ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction: AI_SYSTEM_INSTRUCTION,
            },
          }),
        {
          maxRetries,
          baseDelayMs: 800,
          onRetry: (attempt, delayMs) => {
            console.warn(
              `[Client-Side AI] Model ${modelName} busy, retry #${attempt} after ${delayMs}ms...`
            );
          },
        }
      );

      if (response && response.text) {
        return response.text;
      }
    } catch (err: any) {
      lastError = err;
      if (isNonRecoverableKeyError(err)) {
        throw err;
      }
      console.warn(`[Client-Side AI] Model ${modelName} encountered error, trying fallback...`, err);
    }
  }

  throw lastError || new Error('Không thể kết nối tới Google Gemini API.');
}
