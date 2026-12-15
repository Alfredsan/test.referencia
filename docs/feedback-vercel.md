# Feedback na Vercel: POST /api/feedback

Status em 2026-12-12: **código pronto e testado localmente. Sem deploy.**
Nenhuma mensagem real foi enviada ao Telegram.

## Rota

- `POST /api/feedback`, mesma origem do front (arquivo `api/feedback.js`).
- Entrada: `{ categoria, texto, anonimo }`
- Categorias aceitas: `elogio`, `sugestao`, `reclamacao` (ids de `FB_CATEGORIAS` no modal do `index.html`).
- `texto`: obrigatório após o trim, máximo de 1000 caracteres.
- `anonimo`: boolean, padrão `false`.
- Saída: `{ ok: true }` (HTTP 200) ou HTTP 4xx/5xx com `{ ok: false, erro }`.
  - 400 entrada inválida, 405 método diferente de POST, 429 limite por IP, 502 falha do Telegram, 503 configuração faltando.

## Limite por IP

**5 envios válidos por IP a cada 60 segundos** (janela fixa, em memória da
instância da função). Em serverless isso é best effort: instâncias novas
começam do zero. Sem banco e sem KV, por decisão desta homologação.

## Variáveis de ambiente (Vercel)

| Nome | Estado |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Cadastrar na Vercel a partir do cofre do OpenBot. Nunca no repo nem no front. |
| `TELEGRAM_CHAT_ID` | **Pendente**: ainda não informado pelo usuário. Sem ele, a rota responde 503 e não chama o Telegram. |

Ver `.env.example` (só nomes, nenhum valor).

## Projeto Vercel

Ainda não usado: o repo local não tem `.vercel/project.json` e o acesso MCP
à Vercel retornou 403 no escopo da conta, então nenhum projeto foi
identificado nem criado. A função está no repo e entra no projeto que o
Alfa ligar a este repositório. Deploy de produção e promoção para
homologação só com ok do Alfa.

## Teste local

```sh
node --test tests/feedback.test.js
```

O teste principal substitui o `fetch` global por um dublê que registra a
chamada: valida 400/405/429/502/503, o caminho 200 com env falsa e o caso
"sem chat ID" sem nenhuma chamada externa.
