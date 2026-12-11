/**
 * One-shot request to the AI provider the person configured, returning the
 * whole reply. Used for jobs like reading a bank statement, not for chat.
 */
import { aiApi, isTauri } from '../api'
import { providerById } from '../providers'
import { useSettings } from '@/store/settings'
import { currentModel } from '@/store/localModels'

export class AiUnavailable extends Error {}

export async function complete(system: string, user: string, opts: { maxTokens?: number; signal?: { cancelled: boolean } } = {}): Promise<string> {
  if (!isTauri) throw new AiUnavailable('ai.unavailable')
  const settings = useSettings.getState()
  const provider = providerById(settings.provider)
  const model = await currentModel(provider)
  if (!model) throw new Error('ai.err.noLocalModel')
  const requestId = crypto.randomUUID()
  let text = ''
  let error: string | null = null
  await aiApi.chat(
    {
      requestId,
      provider: provider.id,
      wire: provider.wire,
      baseUrl: settings.baseUrls[provider.id] || provider.baseUrl,
      model,
      system,
      messages: [{ role: 'user', content: user }],
      temperature: 0,
      maxTokens: opts.maxTokens ?? 8192,
      requiresKey: provider.requiresKey,
    },
    (e) => {
      if (opts.signal?.cancelled) return void aiApi.cancel(requestId)
      if (e.type === 'delta') text += e.text
      else if (e.type === 'error') error = e.message
    },
  )
  if (error) throw new Error(error)
  return text
}
