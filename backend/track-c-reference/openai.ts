import OpenAI from 'openai';

if (!process.env.OPENAI_API_KEY) {
  console.warn('[openai] OPENAI_API_KEY is not set – AI endpoints will fail.');
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 20_000,   // NFR4: fail fast, never hang the UI
  maxRetries: 1,
});

// Use any model that supports Structured Outputs (json_schema, strict:true).
// Check the current model list in OpenAI docs before the demo.
export const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
