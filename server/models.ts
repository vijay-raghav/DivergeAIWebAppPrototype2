export const MODEL_CATALOG = [
  { id: 'us.amazon.nova-pro-v1:0', name: 'Nova Pro', provider: 'Amazon', kind: 'Proprietary', comparator: false },
  { id: 'us.amazon.nova-lite-v1:0', name: 'Nova Lite', provider: 'Amazon', kind: 'Proprietary', comparator: false },
  { id: 'us.amazon.nova-micro-v1:0', name: 'Nova Micro', provider: 'Amazon', kind: 'Proprietary', comparator: false },
  { id: 'us.amazon.nova-premier-v1:0', name: 'Nova Premier', provider: 'Amazon', kind: 'Proprietary', comparator: false },
  { id: 'mistral.mistral-large-3-675b-instruct', name: 'Mistral Large 3', provider: 'Mistral', kind: 'Open weights · Apache 2.0', comparator: true },
  { id: 'mistral.ministral-3-14b-instruct', name: 'Ministral 3 14B', provider: 'Mistral', kind: 'Open weights · Apache 2.0', comparator: true },
  { id: 'us.meta.llama3-3-70b-instruct-v1:0', name: 'Llama 3.3 70B', provider: 'Meta', kind: 'Open weights · Llama license', comparator: false },
  { id: 'us.meta.llama4-scout-17b-instruct-v1:0', name: 'Llama 4 Scout', provider: 'Meta', kind: 'Open weights · Llama license', comparator: false },
]

// These entries are documented for us-east-1. Catalog inclusion does not grant
// model access, establish quotas, or attest to current account permissions.
export function modelCatalog(region: string) { return region === 'us-east-1' ? MODEL_CATALOG : [] }

export function validateSelection(answerModels: string[], comparator: string, region: string) {
  const catalog = modelCatalog(region)
  if (answerModels.length < 2 || answerModels.length > 3 || new Set(answerModels).size !== answerModels.length) throw new Error('Choose two or three distinct answering models.')
  if (answerModels.some(id => !catalog.some(m => m.id === id))) throw new Error('An answering model is not in the catalog for this Region.')
  if (!catalog.some(m => m.id === comparator && m.comparator)) throw new Error('Choose a comparator with native structured-output support.')
}
