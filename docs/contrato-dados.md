# Contrato de Dados: Cardápio Digital (Homologação)

Projeto: Pizzeria Chefe Paulista. Fonte: Supabase de homologação, **somente leitura com a anon (publishable) key**.
Levantado em 2026-12-12 lendo as 8 tabelas com a anon key. O endpoint de schema (OpenAPI) exige chave secreta e não foi usado, então os tipos abaixo foram **inferidos dos dados reais** (ver "Pontos em aberto").

## 1. Conexão e regras gerais

| Item | Valor |
|---|---|
| Base REST | `${SUPABASE_URL}/rest/v1/<tabela>` |
| Header obrigatório | `apikey: ${SUPABASE_ANON_KEY}` |
| Chave proibida no front | `service_role` / secret key. Nunca. |
| Loja da homologação | `LOJA_ID = 00000000-0000-0000-0000-000000000001` |
| Escrita | Bloqueada (INSERT com anon retorna 401). O front só faz GET. |

Regras:
1. **Toda query filtra `loja_id=eq.<LOJA_ID>`**, inclusive as tabelas filhas (todas têm `loja_id`).
2. **Toda lista ordena por `posicao.asc`** (exceções na seção 3).
3. A URL e a anon key vêm de config do front (variáveis/`window.CONFIG`), nunca escritas no documento nem no repositório.
4. Com a chave `sb_publishable_...`, envie só o header `apikey`. Não use `Authorization: Bearer` com ela.
5. PostgREST limita a 1000 linhas por padrão. Hoje o maior volume é `opcoes` (278), sem paginação necessária.

## 2. Relações

```mermaid
erDiagram
  loja ||--o{ categorias : "loja_id"
  categorias ||--o{ produtos : "categoria_id"
  produtos ||--o{ grupos_opcoes : "produto_id"
  grupos_opcoes ||--o{ opcoes : "grupo_id"
  loja ||--o{ bairros : "loja_id"
  loja ||--o{ cupons : "loja_id"
  loja ||--o{ horarios : "loja_id"
```

Hierarquia do cardápio: `loja > categorias > produtos > grupos_opcoes > opcoes`.
`bairros`, `cupons` e `horarios` são independentes (só ligam à loja).

Estado verificado (loja 0001): 1 loja, 10 categorias, 23 produtos, 24 grupos, 278 opções, 10 bairros, 3 cupons, 7 horários. Sem órfãos (nenhum produto sem categoria, grupo sem produto ou opção sem grupo).

## 3. Tabelas, colunas e chaves

Legenda de tipos: `text`, `int`, `numeric` (vem como número JSON, ex.: `54.99`), `bool`. Nulo: "NULL" = pode vir `null` (observado).

### 3.1 `loja` (1 linha por loja)
Chave: `loja_id` (identifica a loja). A coluna `id` é `bool` sempre `true` (linha única), não use como chave.

| Coluna | Tipo | Nota |
|---|---|---|
| id | bool | sempre `true` |
| loja_id | uuid (text) | filtro |
| nome | text | |
| tagline | text | |
| endereco | text | |
| telefone | text | formato `(27) 99844-2939` |
| whatsapp | text | só dígitos com DDI: `5527998442939` |
| instagram | text | URL |
| logo_id | text | `logo` → arquivo `logo.webp` |
| atende_salao / atende_retirada / atende_delivery | bool | esconder a modalidade quando `false` |
| cidades | text | texto livre |
| pedido_minimo | numeric | R$ |
| taxa_servico | numeric | R$ |
| entrega_min / entrega_max | int | minutos |
| retirada_min / retirada_max | int | minutos |
| fuso | text | `America/Sao_Paulo`; usar para calcular "aberto agora" |

### 3.2 `categorias`
Chave: `id` (text, único). FK: `loja_id`.

| Coluna | Tipo | Nota |
|---|---|---|
| id | text | ex.: `promocoes`, `tradicionais` |
| posicao | int | **ordenar por esta** (0 a 9, sem buracos) |
| ordem | int | legado; tem buraco (falta o 8). **Ignorar**, usar `posicao` |
| titulo | text | |
| blurb | text | pode ser `''` (esconder subtítulo) |
| loja_id | text | |

### 3.3 `produtos`
Chave: `id` (text, único). FK: `categoria_id → categorias.id`.

| Coluna | Tipo | Nota |
|---|---|---|
| id | text | |
| categoria_id | text | FK |
| posicao | int | ordem dentro da categoria |
| titulo | text | |
| descricao | text | pode ser `''` |
| preco_base | numeric | preço fixo. `0` quando o preço depende das opções |
| preco_a_partir | numeric | usado quando `preco_base = 0` (ex.: `34`). Exibir "a partir de R$ x" |
| arte | text | fallback visual: `combo`, `pizza-classic`, `bottle`, `can`, `extra` |
| imagem_id | text NULL | foto antiga (ver seção 6) |
| imagem_id_nova | text NULL | foto nova; **tem prioridade** sobre `imagem_id` |
| sem_fundo | bool NULL | `true` = foto recortada (sem fundo) |
| esgotado | bool | `true` = mostrar indisponível, bloquear adicionar |
| tag | text | `''`, `Combo`, `A partir de`, `Chefe da casa` (selo) |
| loja_id | text | |

Regra de preço do produto: `preco = preco_base > 0 ? preco_base : preco_a_partir` (rótulo "a partir de" quando vier de `preco_a_partir`). Se ambos forem 0, mostrar sem preço e deixar o total ser calculado pelas opções.

Produtos sem grupo de opções (compra direta): `chefe-da-casa`, `cobertura-extra`, `adicional-ingredientes`, `b1` a `b12` (refrigerantes). Não tratar ausência de grupos como erro.

### 3.4 `grupos_opcoes`
Chave: `id` (text, único). FK: `produto_id → produtos.id`.

| Coluna | Tipo | Nota |
|---|---|---|
| id | text | ex.: `gt-t`, `c1-p1` |
| produto_id | text | FK |
| posicao | int | ordem das etapas no modal |
| titulo | text | ex.: `Tamanho`, `Sabores da pizza`, `Quer turbinar?` |
| minimo | int | 0 = opcional; ≥1 = obrigatório |
| maximo | int | limite de seleções (1 ou 2 hoje) |
| modelo_preco | text | `sum` = soma preços das opções escolhidas; `max` = vale o maior preço entre os sabores |
| fracionado | bool | `true` = sabores divididos (meio a meio) |
| loja_id | text | |

Validação no front: não permitir avançar com `selecionadas < minimo` nem escolher mais que `maximo`.

### 3.5 `opcoes`
Chave composta: **(`grupo_id`, `id`)**. O `id` **se repete entre grupos** (278 linhas, 44 ids distintos), então nunca use só `id` como chave/`key` de lista.

| Coluna | Tipo | Nota |
|---|---|---|
| grupo_id | text | FK → grupos_opcoes.id |
| id | text | ex.: `calabresa`, `coca` |
| posicao | int | ordem dentro do grupo |
| titulo | text | ex.: `33 · À Moda do Freguês` |
| descricao | text | pode ser `''` |
| preco | numeric | R$; `0` = sem custo ou preço vem do modelo do grupo |
| esgotado | bool | desabilitar a opção |
| imagem_id / imagem_id_nova / sem_fundo | text NULL / text NULL / bool NULL | mesma regra dos produtos |
| loja_id | text | |

### 3.6 `bairros`
Chave: `id` (text). Sem FK além de `loja_id`.

| Coluna | Tipo | Nota |
|---|---|---|
| id | text | `r1`…`r10` |
| posicao | int | ordem |
| cidade | text | agrupar por cidade (Cariacica, Vila Velha, Vitória) |
| nome | text | |
| taxa | numeric | taxa de entrega em R$ |
| ativo | bool | filtrar `ativo=eq.true` |
| loja_id | text | |

### 3.7 `cupons`
Chave: `codigo` (text, único). **Só exibir/validar cupons com `ativo=true`.**

| Coluna | Tipo | Nota |
|---|---|---|
| codigo | text | comparar sem diferenciar maiúsculas (`toUpperCase().trim()`) |
| posicao | int | |
| tipo | text | `percentual` (valor = %), `valor` (valor = R$ fixo), `frete` (zera a taxa de entrega; `valor` = 0) |
| valor | numeric | |
| rotulo | text | texto pronto para exibir |
| ativo | bool | |
| loja_id | text | |

### 3.8 `horarios`
Chave composta: (`dia`, `posicao`). Sem `id`.

| Coluna | Tipo | Nota |
|---|---|---|
| dia | int | 0 a 6. **Convenção a confirmar** (ver pontos em aberto). Padrão JS `Date.getDay()`: 0 = domingo |
| posicao | int | faixa dentro do dia (permite mais de uma faixa por dia). Hoje só `0` |
| inicio / fim | text | `HH:MM` (24h), ex.: `18:00` e `23:30` |
| loja_id | text | |

Ordenar por `dia.asc,posicao.asc`. "Aberto agora": calcular no fuso `loja.fuso`, não no do aparelho.

## 4. Queries de leitura prontas

Defina `L = 00000000-0000-0000-0000-000000000001`. Todas usam `GET` com `apikey`.

```text
loja            /rest/v1/loja?select=*&loja_id=eq.L&limit=1
categorias      /rest/v1/categorias?select=id,posicao,titulo,blurb&loja_id=eq.L&order=posicao.asc
produtos        /rest/v1/produtos?select=*&loja_id=eq.L&order=posicao.asc
grupos          /rest/v1/grupos_opcoes?select=*&loja_id=eq.L&order=posicao.asc
opcoes          /rest/v1/opcoes?select=*&loja_id=eq.L&order=posicao.asc
bairros         /rest/v1/bairros?select=*&loja_id=eq.L&ativo=eq.true&order=posicao.asc
cupons          /rest/v1/cupons?select=*&loja_id=eq.L&ativo=eq.true&order=posicao.asc
horarios        /rest/v1/horarios?select=*&loja_id=eq.L&order=dia.asc,posicao.asc
```

### 4.1 Cardápio completo em 1 chamada (embed, testado e funcionando)

```text
/rest/v1/categorias
  ?select=id,posicao,titulo,blurb,
          produtos(id,posicao,titulo,descricao,preco_base,preco_a_partir,arte,imagem_id,imagem_id_nova,sem_fundo,esgotado,tag,
            grupos_opcoes(id,posicao,titulo,minimo,maximo,modelo_preco,fracionado,
              opcoes(id,grupo_id,posicao,titulo,descricao,preco,esgotado,imagem_id,imagem_id_nova,sem_fundo)))
  &loja_id=eq.L
  &order=posicao.asc
  &produtos.order=posicao.asc
  &produtos.grupos_opcoes.order=posicao.asc
  &produtos.grupos_opcoes.opcoes.order=posicao.asc
```

Atenção: o filtro `loja_id` do embed vale só para a tabela raiz. As filhas herdam via FK e, hoje, todas pertencem à mesma loja. Se um dia houver 2ª loja, acrescente `&produtos.loja_id=eq.L` (e equivalentes nos níveis internos).
Se o embed falhar (HTTP 400/404 ou erro de relação), use o **plano B**: 4 chamadas planas (categorias, produtos, grupos, opcoes) e monte a árvore no cliente agrupando por `categoria_id`, `produto_id`, `grupo_id`.

### 4.2 Exemplo `fetch`

```js
const L = '00000000-0000-0000-0000-000000000001';
const H = { apikey: CONFIG.SUPABASE_ANON_KEY };

async function sb(path, { signal } = {}) {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, { headers: H, signal });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  return r.json();
}
```

## 5. Loading, erro e fallback

Carregar em paralelo (`Promise.allSettled`), pois a falha de uma tabela não deve derrubar as outras.

| Bloco | Crítico? | Loading | Erro | Fallback |
|---|---|---|---|---|
| Cardápio (categorias/produtos/grupos/opcoes) | **Sim** | skeleton das categorias e cards, sem layout pulando | tela de erro com mensagem curta e botão "Tentar novamente" | não exibir cardápio hardcoded (AGENTS.md §3.3); manter último resultado em cache de sessão, se houver |
| loja | Não | usar placeholders neutros | manter nome/logo padrão do `index.html` | `LOGOTIPO` local; esconder campos nulos |
| bairros | Parcial | spinner no seletor de entrega | desabilitar delivery e avisar "Não foi possível carregar as taxas" | permitir retirada/salão |
| cupons | Não | none | campo de cupom informa "Cupons indisponíveis agora" | seguir sem desconto |
| horarios | Não | none | não bloquear o pedido | não exibir selo "aberto/fechado" |

Regras:
1. **Timeout** de 10 s por requisição (`AbortController`), 1 retry automático com espera de 800 ms para erro de rede ou 5xx. Não repetir 4xx.
2. **Lista vazia ≠ erro**: se `categorias` voltar `[]` com HTTP 200, mostrar "Cardápio indisponível no momento" (não o estado de erro de rede).
3. **Erro de rede** (`TypeError` do fetch/offline) e **erro HTTP** têm mensagens distintas. Nunca mostrar a mensagem técnica ao cliente; logar no `console` só o status.
4. **Sem `console.error` de ruído** no fluxo normal (gate de homologação exige console limpo).
5. Item com `esgotado=true`: mostrar, desabilitado, com selo "Esgotado". Não esconder.
6. Campos tolerantes: `descricao`, `blurb`, `tag` podem ser `''`; `imagem_*` podem ser `null`. Tratar sem quebrar.
7. Valores monetários chegam como `numeric` JSON. Formatar com `Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})` e calcular totais em centavos para evitar erro de ponto flutuante.
8. O front guarda só a anon key. Qualquer 401/403 inesperado deve virar o estado de erro, nunca pedir credencial ao usuário.

## 6. Imagens

O banco guarda **identificadores**, não URLs. A pasta local é `./public/fotos/`.

Ordem de resolução da foto (produto ou opção):
1. `imagem_id_nova` (se não nulo) → `./public/fotos/<imagem_id_nova>.webp`. Quando `sem_fundo=true` o valor já traz o sufixo `-sem-fundo` (ex.: `coca-cola-1-5-sem-fundo`).
2. senão `imagem_id` → `./public/fotos/<imagem_id>.webp`
3. senão `./public/fotos/generico.webp` (`FOTO_PADRAO` já existe no front) ou o desenho de `arte`.

Exceção: `combo-1` é `.jpg` (`combo-1.jpg`); `combo-2` e `combo-3` são `.webp`. Tratar com `onerror` para tentar a outra extensão e cair em `generico.webp`.
Logo da loja: `loja.logo_id = 'logo'` → `./public/fotos/logo.webp`.

## 7. Pontos em aberto

1. **Schema por inferência**: tipos e nulos vieram dos dados, não do catálogo do banco (OpenAPI exige chave secreta; não usada de propósito). Constraints `NOT NULL`, FKs formais e índices não foram confirmados. Para fechar, o Claude Code (dono do banco) pode enviar o `\d` das 8 tabelas.
2. **Convenção de `horarios.dia`**: há 7 linhas (0 a 6), todas 18:00 a 23:30, então não dá para deduzir se 0 = domingo. Confirmar com o dono do banco. Como o horário é igual todos os dias, o impacto hoje é nulo.
3. **RLS**: a anon key lê tudo e não escreve. Não foi possível ver as policies; confirmar que a anon só enxerga o que é público (ex.: `cupons` expõe todos os códigos ativos a qualquer visitante).
4. **`categorias.ordem` x `posicao`**: coexistem; `ordem` tem buraco no 8. Contrato adota `posicao`. Confirmar que `ordem` é legado e pode sair do banco.
5. **Regra de preço dos grupos** (`modelo_preco` `sum`/`max` + `fracionado`) está descrita pela leitura dos dados; a fórmula final de cálculo deve ser validada contra a lógica de produção (`alfredsiteloja`), que não foi acessada nesta tarefa.
6. **Mapa de imagens**: `index.html` hoje usa IDs de artefato em `FOTOS_DO_ARTEFATO`; o contrato usa `imagem_id`/`imagem_id_nova` do banco. O Guardião da Interface precisa remover esse mapa ao integrar.
7. Encoding: as respostas vieram em UTF-8; ao salvar fixtures de teste, preservar UTF-8.
