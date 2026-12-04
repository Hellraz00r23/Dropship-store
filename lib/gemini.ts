import { GoogleGenAI } from "@google/genai";

// Ensure server-side initialization with mandatory telemetry header
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});
