# GTM AI Manager

Web app che permette di gestire Google Tag Manager tramite linguaggio naturale (voce + testo), con AI GPT-4o che interpreta i comandi e genera configurazioni GTM pronte per essere pubblicate.

## Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Backend**: Node.js + Express 5 + TypeScript
- **UI**: shadcn/ui (new-york) + Tailwind CSS 3
- **State**: TanStack React Query 5
- **Routing**: Wouter
- **AI**: OpenAI GPT-4o
- **GTM**: Google Tag Manager API v2

## Struttura

```
gtm-ai-manager/
├── client/src/
│   ├── pages/home.tsx       # Layout a due pannelli: chat + preview
│   ├── components/ui/       # shadcn/ui components
│   ├── hooks/               # use-toast, use-mobile
│   └── lib/                 # queryClient, utils
├── server/
│   ├── index.ts             # Express server + Vite middleware
│   ├── routes.ts            # API endpoints
│   ├── openai.ts            # GPT-4o integration
│   └── gtm.ts               # GTM API v2 client
├── shared/schema.ts         # Shared TypeScript types
└── script/build.ts          # Production build
```

## Avvio

```bash
npm install
cp .env.example .env      # Configura le variabili
npm run dev               # Avvia su http://localhost:3000
```

## Variabili d'ambiente

| Variabile | Descrizione |
|-----------|-------------|
| `GTM_ACCOUNT_ID` | ID account GTM |
| `GTM_CONTAINER_ID` | ID container GTM |
| `GTM_ACCESS_TOKEN` | Bearer token OAuth2 per GTM API |
| `OPENAI_API_KEY` | Chiave API OpenAI |

> Senza le credenziali GTM, l'app funziona in modalità simulazione: le configurazioni vengono salvate localmente senza essere pubblicate su GTM.

## API Endpoints

| Metodo | Path | Descrizione |
|--------|------|-------------|
| `GET` | `/api/gtm/status` | Stato connessione GTM |
| `GET` | `/api/gtm/items` | Ultimi elementi creati |
| `POST` | `/api/chat` | Invia messaggio all'AI |
| `POST` | `/api/gtm/publish` | Pubblica payload su GTM |
| `POST` | `/api/gtm/tags` | Crea tag GTM direttamente |
| `POST` | `/api/gtm/triggers` | Crea trigger GTM direttamente |
| `POST` | `/api/gtm/variables` | Crea variabile GTM direttamente |
| `POST` | `/api/gtm/publish-version` | Pubblica versione GTM |

## Funzionalità

### Input multimodale
- Chat testuale con storico conversazione
- Input vocale via Web Speech API (in italiano)
- Conferma esplicita prima di pubblicare su GTM

### AI Layer (GPT-4o)
- Interpreta comandi in linguaggio naturale italiano
- Genera payload GTM strutturati (tag, trigger, variabile)
- Preview JSON prima della pubblicazione
- Spiega cosa sta per creare

### GTM Integration
- Verifica connessione al container GTM
- Crea workspace per ogni operazione
- Supporta: GA4 Event Tags, Click Triggers, DataLayer Variables
- Pubblica versioni su GTM

## Esempio di utilizzo

1. Scrivi o di': "Crea un tag GA4 per tracciare i click sul bottone acquista"
2. L'AI genera il payload GTM e lo mostra nella preview a destra
3. Conferma o rifiuta la configurazione
4. Se hai configurato GTM API, viene pubblicato automaticamente
