/**
 * Bring-your-own-key provider catalogue. Logos are the providers' own marks
 * (via @lobehub/icons-static-svg, MIT). `wire` picks the request format the
 * Rust side speaks; everything OpenAI-compatible shares one client.
 */
import openai from '@lobehub/icons-static-svg/icons/openai.svg?raw'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg?raw'
import anthropic from '@lobehub/icons-static-svg/icons/anthropic.svg?raw'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg?raw'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg?raw'
import openrouter from '@lobehub/icons-static-svg/icons/openrouter.svg?raw'
import kimi from '@lobehub/icons-static-svg/icons/kimi.svg?raw'
import xai from '@lobehub/icons-static-svg/icons/xai.svg?raw'
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg?raw'
import groq from '@lobehub/icons-static-svg/icons/groq.svg?raw'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg?raw'
import perplexity from '@lobehub/icons-static-svg/icons/perplexity-color.svg?raw'
import ollama from '@lobehub/icons-static-svg/icons/ollama.svg?raw'

export type Wire = 'openai' | 'anthropic' | 'gemini'

export interface Provider {
  id: string
  name: string
  company: string
  wire: Wire
  baseUrl: string
  requiresKey: boolean
  /** Inline SVG markup of the provider's mark */
  logo: string
  /** Secondary wordmark-free mark for tiles (e.g. Anthropic's "A") */
  altLogo?: string
  /** Tile tint behind monochrome logos */
  tint: string
  keyUrl: string
  keyHint: string
  models: string[]
}

export const PROVIDERS: Provider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    company: 'OpenAI',
    wire: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    requiresKey: true,
    logo: openai,
    tint: '#ffffff',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
    models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1', 'gpt-4.1-mini'],
  },
  {
    id: 'anthropic',
    name: 'Claude',
    company: 'Anthropic',
    wire: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    requiresKey: true,
    logo: claude,
    altLogo: anthropic,
    tint: '#d97757',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'sk-ant-…',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    company: 'Google',
    wire: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    requiresKey: true,
    logo: gemini,
    tint: '#3186ff',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    keyHint: 'AIza…',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    company: 'DeepSeek',
    wire: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    requiresKey: true,
    logo: deepseek,
    tint: '#4d6bfe',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyHint: 'sk-…',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    company: 'OpenRouter',
    wire: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
    logo: openrouter,
    tint: '#94a3b8',
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyHint: 'sk-or-…',
    models: ['openrouter/auto', 'anthropic/claude-sonnet-5-5', 'openai/gpt-5', 'google/gemini-2.5-pro', 'deepseek/deepseek-chat'],
  },
  {
    id: 'kimi',
    name: 'Kimi',
    company: 'Moonshot AI',
    wire: 'openai',
    baseUrl: 'https://api.moonshot.ai/v1',
    requiresKey: true,
    logo: kimi,
    tint: '#ffffff',
    keyUrl: 'https://platform.moonshot.ai/console/api-keys',
    keyHint: 'sk-…',
    models: ['kimi-k2-turbo-preview', 'kimi-k2-0905-preview', 'kimi-latest'],
  },
  {
    id: 'xai',
    name: 'Grok',
    company: 'xAI',
    wire: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    requiresKey: true,
    logo: xai,
    tint: '#ffffff',
    keyUrl: 'https://console.x.ai',
    keyHint: 'xai-…',
    models: ['grok-4', 'grok-3-mini'],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    company: 'Mistral AI',
    wire: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    requiresKey: true,
    logo: mistral,
    tint: '#fa520f',
    keyUrl: 'https://console.mistral.ai/api-keys',
    keyHint: '…',
    models: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest'],
  },
  {
    id: 'groq',
    name: 'Groq',
    company: 'Groq',
    wire: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    logo: groq,
    tint: '#f55036',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_…',
    models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'moonshotai/kimi-k2-instruct'],
  },
  {
    id: 'qwen',
    name: 'Qwen',
    company: 'Alibaba Cloud',
    wire: 'openai',
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    requiresKey: true,
    logo: qwen,
    tint: '#615ced',
    keyUrl: 'https://modelstudio.console.alibabacloud.com',
    keyHint: 'sk-…',
    models: ['qwen-max', 'qwen-plus', 'qwen-turbo'],
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    company: 'Perplexity',
    wire: 'openai',
    baseUrl: 'https://api.perplexity.ai',
    requiresKey: true,
    logo: perplexity,
    tint: '#22b8cd',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    keyHint: 'pplx-…',
    models: ['sonar-pro', 'sonar', 'sonar-reasoning'],
  },
  {
    id: 'ollama',
    name: 'Ollama',
    company: 'Runs on this computer',
    wire: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    requiresKey: false,
    logo: ollama,
    tint: '#ffffff',
    keyUrl: 'https://ollama.com/download',
    keyHint: 'No key needed',
    models: ['llama3.2', 'qwen3', 'gemma3'],
  },
]

export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]
