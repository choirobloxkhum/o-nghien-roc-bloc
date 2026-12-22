import dotenv from 'dotenv';
dotenv.config();
import { GoogleGenAI } from '@google/genai';
import { AI_SYSTEM_INSTRUCTION } from './src/constants/aiInstructions';
import {
  CANDIDATE_AI_MODELS,
  isNonRecoverableKeyError,
  runWithAiRetry,
} from './src/utils/aiErrorUtils';

export { AI_SYSTEM_INSTRUCTION };

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface ChatMessagePayload {
  role: 'user' | 'model' | 'assistant';
  content: string;
}

export async function generateRPDirective(messages: ChatMessagePayload[]) {
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  let lastError: any = null;

  for (let i = 0; i < CANDIDATE_AI_MODELS.length; i++) {
    const model = CANDIDATE_AI_MODELS[i];
    const maxRetries = i === 0 ? 2 : 1;

    try {
      console.log(`[AI Directive Engine] Attempting generation with model: ${model}...`);
      const response = await runWithAiRetry(
        () =>
          ai.models.generateContent({
            model,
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
              `[AI Directive Engine] Model ${model} busy, retry #${attempt} after ${delayMs}ms...`
            );
          },
        }
      );

      if (response && response.text) {
        console.log(`[AI Directive Engine] Successfully generated with model: ${model}`);
        return response.text;
      }
    } catch (err: any) {
      console.warn(`[AI Directive Engine] Model ${model} encountered error:`, err?.message || err);
      lastError = err;
      if (isNonRecoverableKeyError(err)) {
        throw err;
      }
      // Continue to next fallback model
    }
  }

  throw lastError || new Error('Không thể kết nối đến AI model lúc này.');
}
