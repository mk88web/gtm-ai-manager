import OpenAI from "openai";
import type { ChatMessage, GTMPayload } from "@shared/schema.ts";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const SYSTEM_PROMPT = `Sei un esperto di Google Tag Manager (GTM). Il tuo compito è interpretare le richieste dell'utente in linguaggio naturale e generare le configurazioni GTM appropriate.

Quando l'utente descrive una configurazione GTM, devi:
1. Capire l'intento (creare tag, trigger, variabile, o pubblicare)
2. Generare il payload GTM corretto
3. Spiegare cosa hai generato in modo chiaro

IMPORTANTE: Rispondi SEMPRE in formato JSON con questa struttura:
{
  "message": "Spiegazione in italiano di cosa hai generato e perché",
  "gtmPayload": {
    "type": "tag" | "trigger" | "variable" | "workspace",
    "name": "Nome dell'elemento",
    "description": "Descrizione opzionale",
    "config": { ... configurazione GTM specifica ... }
  }
}

Se l'utente NON sta chiedendo di creare/modificare qualcosa su GTM (es. sta solo chiedendo informazioni), rispondi con:
{
  "message": "Risposta informativa in italiano",
  "gtmPayload": null
}

Esempi di configurazioni GTM:

TAG GA4 Event:
{
  "type": "GA4_EVENT",
  "parameter": [
    {"type": "template", "key": "measurementId", "value": "G-XXXXXXXXXX"},
    {"type": "template", "key": "eventName", "value": "button_click"}
  ]
}

TRIGGER Click:
{
  "type": "CLICK_ELEMENT",
  "filter": [
    {
      "type": "CSS_SELECTOR",
      "parameter": [
        {"type": "template", "key": "arg0", "value": "{{Click Element}}"},
        {"type": "template", "key": "arg1", "value": ".btn-acquista"}
      ]
    }
  ]
}

VARIABILE DataLayer:
{
  "type": "DATA_LAYER_VARIABLE",
  "parameter": [
    {"type": "template", "key": "dataLayerVersion", "value": "2"},
    {"type": "template", "key": "name", "value": "user_id"}
  ]
}`;

export async function processNaturalLanguageRequest(
  userMessage: string,
  history: ChatMessage[]
): Promise<{ message: string; gtmPayload: GTMPayload | null }> {
  if (!process.env.OPENAI_API_KEY) {
    return {
      message: "OPENAI_API_KEY non configurata. Aggiungi la chiave API nel file .env per utilizzare l'AI.",
      gtmPayload: null,
    };
  }

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: userMessage },
  ];

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages,
    response_format: { type: "json_object" },
    temperature: 0.3,
  });

  const content = response.choices[0].message.content;
  if (!content) throw new Error("Empty response from OpenAI");

  const parsed = JSON.parse(content) as { message: string; gtmPayload: GTMPayload | null };
  return parsed;
}
