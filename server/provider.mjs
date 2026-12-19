import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { streamText, stepCountIs, tool, generateText } from 'ai'
export const provider = { createOpenAICompatible, streamText, stepCountIs, tool, generateText }
