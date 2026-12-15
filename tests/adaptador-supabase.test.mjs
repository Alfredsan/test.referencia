/* Testes do adaptador Supabase ligado ao index.html (contrato de dados v1 §8).
   O adaptador é extraído do próprio index.html e roda em contexto Node com
   fetch simulado: nenhuma rede real, nenhuma chave real. As regras de preço
   também são extraídas do index.html para o teste de cenário ponta a ponta. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');

const URL_BASE = 'https://homolog.supabase.test';
const CHAVE = 'sb_publishable_teste_local';
const LOJA_ID = '00000000-0000-0000-0000-000000000001';
const FILTRO = 'loja_id=eq.' + LOJA_ID;

/* ── extração do código real do index.html ── */
const marcaAdaptador = '/* ═══ LEITURA DO CARDÁPIO';
const inicioAdaptador = html.indexOf(marcaAdaptador);
const fimAdaptador = html.indexOf('</script>', inicioAdaptador);
assert.ok(inicioAdaptador > 0 && fimAdaptador > inicioAdaptador, 'adaptador não encontrado no index.html');
const codigoAdaptador = html.slice(inicioAdaptador, fimAdaptador);

const inicioRegras = html.indexOf('/* Arredonda só aqui');
const fimRegras = html.indexOf('/* ═══ ILUSTRAÇÕES');
assert.ok(inicioRegras > 0 && fimRegras > inicioRegras, 'regras não encontradas no index.html');
const codigoRegras = html.slice(inicioRegras, fimRegras);
const NOMES_REGRAS = [
  'precoCard', 'groupPrice', 'linePrice', 'groupError', 'isValid', 'alternarSelecao',
  'rotuloFracao', 'chaveOpcao', 'calcularTotais', 'validarCupom', 'estaAtivo',
  'ordenarPorPosicao', 'normalizarMenu', 'horaLoja', 'statusLoja',
  'CUPOM_NAO_ENCONTRADO', 'CUPOM_SO_ENTREGA', 'CUPOM_JA_USADO',
];

/* ── dados de homologação simulados, com campos snake_case do contrato ── */
function bancoSimulado() {
  return {
    loja: [{
      id: true, loja_id: LOJA_ID, nome: 'Pizzaria do Contrato', tagline: 'Tagline do banco',
      endereco: 'Rua do Banco, 10', telefone: '(27) 90000-0000', whatsapp: '5527900000000',
      instagram: 'https://instagram.example/banco', logo_id: 'logo',
      atende_salao: true, atende_retirada: true, atende_delivery: true,
      cidades: 'Cariacica e Vitória', pedido_minimo: 20, taxa_servico: 1.5,
      entrega_min: 25, entrega_max: 50, retirada_min: 5, retirada_max: 20,
      fuso: 'America/Sao_Paulo',
    }],
    menu: [
      {
        id: 'c-bebidas', posicao: 3, titulo: 'Bebidas', blurb: 'Geladas',
        produtos: [{
          id: 'b2', posicao: 1, categoria_id: 'c-bebidas', titulo: 'Suco', descricao: '', preco_base: 8,
          preco_a_partir: 0, arte: 'bottle', imagem_id: null, imagem_id_nova: null, sem_fundo: null,
          esgotado: false, tag: '', grupos_opcoes: [],
        }],
      },
      {
        id: 'c-pizzas', posicao: 2, titulo: 'Pizzas', blurb: '',
        produtos: [
          {
            id: 'pizza-meio', posicao: 2, categoria_id: 'c-pizzas', titulo: 'Grande — meio a meio',
            descricao: 'Até 2 sabores.', preco_base: 10, preco_a_partir: 38, arte: 'pizza-classic',
            imagem_id: null, imagem_id_nova: null, sem_fundo: null, esgotado: false, tag: 'Mais pedida',
            grupos_opcoes: [
              {
                id: 'sabores', posicao: 2, produto_id: 'pizza-meio', titulo: 'Escolha os sabores',
                minimo: 1, maximo: 2, modelo_preco: 'max', fracionado: true,
                opcoes: [
                  { id: 'camarao', grupo_id: 'sabores', posicao: 3, titulo: 'Camarão', descricao: '', preco: 74.9, esgotado: true, imagem_id: null, imagem_id_nova: null, sem_fundo: null },
                  { id: 'bacon', grupo_id: 'sabores', posicao: 2, titulo: 'Bacon', descricao: '', preco: 42, esgotado: false, imagem_id: 'bacon-sem-fundo', imagem_id_nova: null, sem_fundo: true },
                  { id: 'calabresa', grupo_id: 'sabores', posicao: 1, titulo: 'Calabresa', descricao: '', preco: 39.9, esgotado: false, imagem_id: 'calabresa-antiga', imagem_id_nova: 'calabresa-nova', sem_fundo: null },
                ],
              },
              {
                id: 'extras', posicao: 1, produto_id: 'pizza-meio', titulo: 'Extras',
                minimo: 0, maximo: 2, modelo_preco: 'sum', fracionado: false,
                opcoes: [
                  { id: 'catupiry', grupo_id: 'extras', posicao: 2, titulo: 'Catupiry', descricao: '', preco: 9, esgotado: false, imagem_id: null, imagem_id_nova: null, sem_fundo: null },
                  { id: 'borda', grupo_id: 'extras', posicao: 1, titulo: 'Borda', descricao: '', preco: 8, esgotado: false, imagem_id: null, imagem_id_nova: null, sem_fundo: null },
                ],
              },
            ],
          },
          {
            id: 'combo-1', posicao: 1, categoria_id: 'c-pizzas', titulo: 'Combo 1', descricao: 'Combo',
            preco_base: 54.99, preco_a_partir: 0, arte: 'combo', imagem_id: 'combo-1', imagem_id_nova: null,
            sem_fundo: null, esgotado: false, tag: 'Combo', grupos_opcoes: [],
          },
          {
            id: 'produto-avg', posicao: 3, categoria_id: 'c-pizzas', titulo: 'Média', descricao: '',
            preco_base: 5, preco_a_partir: 0, arte: 'pizza-classic', imagem_id: null, imagem_id_nova: null,
            sem_fundo: null, esgotado: false, tag: '',
            grupos_opcoes: [{
              id: 'media-g', posicao: 0, produto_id: 'produto-avg', titulo: 'Metades', minimo: 0, maximo: 2,
              modelo_preco: 'avg', fracionado: false,
              opcoes: [
                { id: 'bacon', grupo_id: 'media-g', posicao: 1, titulo: 'Bacon', descricao: '', preco: 20, esgotado: false, imagem_id: null, imagem_id_nova: null, sem_fundo: null },
                { id: 'calabresa', grupo_id: 'media-g', posicao: 0, titulo: 'Calabresa', descricao: '', preco: 10, esgotado: false, imagem_id: null, imagem_id_nova: null, sem_fundo: null },
              ],
            }],
          },
          {
            id: 'produto-esgotado', posicao: 4, categoria_id: 'c-pizzas', titulo: 'Esgotado', descricao: '',
            preco_base: 12.34, preco_a_partir: 0, arte: 'pizza-supreme', imagem_id: 'antigo', imagem_id_nova: 'novo-do-banco',
            sem_fundo: true, esgotado: true, tag: '', grupos_opcoes: [],
          },
          {
            id: 'produto-sem-foto', posicao: 5, categoria_id: 'c-pizzas', titulo: 'Sem foto', descricao: '',
            preco_base: 9, preco_a_partir: 0, arte: 'pizza-classic', imagem_id: null, imagem_id_nova: null,
            sem_fundo: null, esgotado: false, tag: '', grupos_opcoes: [],
          },
        ],
      },
      {
        id: 'c-promo', posicao: 1, titulo: 'Promoções', blurb: 'Combos',
        produtos: [{
          id: 'promo-1', posicao: 0, categoria_id: 'c-promo', titulo: 'Promo', descricao: '', preco_base: 49.9,
          preco_a_partir: 0, arte: 'combo', imagem_id: null, imagem_id_nova: null, sem_fundo: null,
          esgotado: false, tag: '', grupos_opcoes: [],
        }],
      },
    ],
    horarios: [
      { dia: 6, posicao: 0, inicio: '18:00', fim: '02:00' },
      { dia: 1, posicao: 1, inicio: '18:00', fim: '23:30' },
      { dia: 1, posicao: 0, inicio: '11:00:00', fim: '14:00:00' },
      { dia: 0, posicao: 0, inicio: '18:00', fim: '23:59' },
    ],
    bairros: [
      { id: 'b2', posicao: 2, cidade: 'Vitória', nome: 'Praia do Canto', taxa: 18, ativo: true },
      { id: 'b0', posicao: 0, cidade: 'Vila Velha', nome: 'Glória', taxa: 12, ativo: true },
      { id: 'b1', posicao: 1, cidade: 'Cariacica', nome: 'Bela Aurora', taxa: 3.5, ativo: true },
    ],
    cupons: [
      { codigo: 'CHEFEPS10', posicao: 2, tipo: 'percentual', valor: 10, rotulo: '10% de desconto', ativo: true },
      { codigo: 'MENOS5', posicao: 3, tipo: 'valor', valor: 5, rotulo: 'R$ 5,00 de desconto', ativo: true },
      { codigo: 'FRETE', posicao: 1, tipo: 'frete', valor: 0, rotulo: 'Entrega grátis', ativo: true },
    ],
  };
}

/* ── ambiente Node com fetch simulado ── */
function criarAmbiente({ storeInicial = {}, falha = null, dados = bancoSimulado() } = {}) {
  const store = { ...storeInicial };
  const chamadas = [];

  function resposta(obj, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => obj };
  }
  async function fetchSimulado(url, opcoes = {}) {
    chamadas.push({ url, opcoes });
    const alvo = url === '/api/config' ? 'config'
      : url.includes('/rest/v1/loja?') ? 'loja'
      : url.includes('/rest/v1/categorias?') ? 'menu'
      : url.includes('/rest/v1/bairros?') ? 'bairros'
      : url.includes('/rest/v1/cupons?') ? 'cupons'
      : url.includes('/rest/v1/horarios?') ? 'horarios'
      : 'desconhecido';
    if (falha && falha.alvo === alvo) {
      if (falha.tipo === 'rede') throw new TypeError('Failed to fetch');
      if (falha.tipo === 'json') return { ok: true, status: 200, json: async () => { throw new SyntaxError('JSON inválido'); } };
      return resposta({ erro: 'falha simulada' }, falha.status || 500);
    }
    if (alvo === 'config') {
      if (falha && falha.tipo === 'configSemChave') return resposta({ supabaseUrl: URL_BASE });
      return resposta({ supabaseUrl: URL_BASE, supabaseAnonKey: CHAVE });
    }
    if (alvo === 'desconhecido') return resposta({}, 404);
    return resposta(dados[alvo]);
  }

  const sandbox = {
    console, setTimeout, clearTimeout, AbortController, Promise, URL,
    fetch: fetchSimulado,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
      key: (i) => Object.keys(store)[i] ?? null,
      get length() { return Object.keys(store).length; },
    },
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(codigoAdaptador, ctx);
  return { ctx, store, chamadas, dados };
}

const esperar = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const json = (x) => JSON.parse(JSON.stringify(x));

async function ouvirTudo(db, ms = 25) {
  const ev = { menu: [], loja: [], entrega: [], cupons: [] };
  db.collection('menu').orderBy('order').onSnapshot((s) => ev.menu.push({ ok: s }), (e) => ev.menu.push({ erro: e }));
  db.doc('config/loja').onSnapshot((s) => ev.loja.push({ ok: s }), (e) => ev.loja.push({ erro: e }));
  db.doc('config/entrega').onSnapshot((s) => ev.entrega.push({ ok: s }), (e) => ev.entrega.push({ erro: e }));
  db.doc('config/cupons').onSnapshot((s) => ev.cupons.push({ ok: s }), (e) => ev.cupons.push({ erro: e }));
  await esperar(ms);
  return ev;
}

/* ═══ 1. Configuração e as 5 consultas ═══ */
test('busca /api/config uma vez e faz exatamente os 5 GETs da seção 8, com apikey e sem Authorization', async () => {
  const amb = criarAmbiente();
  const db = await amb.ctx.claude.use('db');
  const ev = await ouvirTudo(db);
  for (const lista of Object.values(ev)) assert.equal(lista.length, 1);

  const config = amb.chamadas.filter((c) => c.url === '/api/config');
  assert.equal(config.length, 1);
  assert.equal(config[0].opcoes.method, 'GET');
  assert.equal(config[0].opcoes.cache, 'no-store');

  const rest = amb.chamadas.filter((c) => c.url !== '/api/config');
  assert.equal(rest.length, 5, 'só as 5 consultas do contrato');
  assert.equal(new Set(rest.map((c) => c.url)).size, 5);
  assert.ok(amb.chamadas.every((c) => c.opcoes.method === 'GET'));

  for (const c of rest) {
    const url = new URL(c.url);
    assert.equal(url.origin, URL_BASE);
    assert.ok(url.pathname.startsWith('/rest/v1/'));
    assert.equal(c.opcoes.headers.apikey, CHAVE);
    assert.equal(c.opcoes.headers.Authorization, undefined);
    assert.equal(c.opcoes.headers.authorization, undefined);
    assert.ok(c.url.includes(FILTRO), 'toda consulta filtra loja_id');
    assert.equal(c.opcoes.body, undefined);
  }

  const achar = (tabela) => rest.find((c) => c.url.startsWith(URL_BASE + '/rest/v1/' + tabela + '?'))?.url || '';
  assert.match(achar('loja'), /^.*\/loja\?select=\*&loja_id=eq\.[^&]+&limit=1$/);
  assert.match(achar('bairros'), /select=id,posicao,cidade,nome,taxa,ativo/);
  assert.match(achar('bairros'), /ativo=eq\.true/);
  assert.match(achar('bairros'), /order=posicao\.asc/);
  assert.match(achar('cupons'), /select=codigo,posicao,tipo,valor,rotulo,ativo/);
  assert.match(achar('cupons'), /ativo=eq\.true/);
  assert.match(achar('cupons'), /order=posicao\.asc/);
  assert.match(achar('horarios'), /select=dia,posicao,inicio,fim/);
  assert.match(achar('horarios'), /order=dia\.asc,posicao\.asc/);

  const menuUrl = achar('categorias');
  for (const trecho of [
    'select=id,posicao,titulo,blurb,produtos(id,posicao,titulo,descricao,preco_base,preco_a_partir,arte,imagem_id,imagem_id_nova,sem_fundo,esgotado,tag,grupos_opcoes(id,posicao,titulo,minimo,maximo,modelo_preco,fracionado,opcoes(id,grupo_id,posicao,titulo,descricao,preco,esgotado,imagem_id,imagem_id_nova,sem_fundo)))',
    FILTRO,
    'order=posicao.asc',
    'produtos.order=posicao.asc',
    'produtos.grupos_opcoes.order=posicao.asc',
    'produtos.grupos_opcoes.opcoes.order=posicao.asc',
  ]) assert.ok(menuUrl.includes(trecho), 'faltou no embed: ' + trecho);

  // Nova assinatura/leitura reaproveita a mesma carga: não repete GET.
  await new Promise((res) => db.collection('menu').onSnapshot(() => res()));
  await db.doc('config/loja').get();
  await db.doc('config/entrega').get();
  await db.doc('config/cupons').get();
  assert.equal(amb.chamadas.filter((c) => c.url === '/api/config').length, 1);
  assert.equal(amb.chamadas.filter((c) => c.url !== '/api/config').length, 5);
});

/* ═══ 2. Mapeamento do cardápio ═══ */
test('mapeia o cardápio: ordem por posicao, preços, esgotado, chave composta e imagens', async () => {
  const amb = criarAmbiente();
  const db = await amb.ctx.claude.use('db');
  const ev = await ouvirTudo(db);
  const snap = ev.menu[0].ok;
  const cats = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  assert.deepEqual(json(cats.map((c) => c.id)), ['c-promo', 'c-pizzas', 'c-bebidas']);
  assert.deepEqual(json(cats.map((c) => c.posicao)), [1, 2, 3]);
  assert.equal(cats[0].order, 1);
  assert.equal(cats[0].title, 'Promoções');
  assert.equal(cats[0].blurb, 'Combos');
  assert.equal(cats[2].blurb, 'Geladas');

  const pizzas = cats[1];
  assert.deepEqual(json(pizzas.products.map((p) => p.id)), ['combo-1', 'pizza-meio', 'produto-avg', 'produto-esgotado', 'produto-sem-foto']);

  const combo = pizzas.products[0];
  assert.equal(combo.title, 'Combo 1');
  assert.equal(combo.basePrice, 54.99);
  assert.equal(combo.fromPrice, 0);
  assert.equal(combo.art, 'combo');
  assert.equal(combo.tag, 'Combo');
  assert.equal(combo.soldOut, false);
  assert.equal(combo.imageId, './public/fotos/combo-1.jpg');

  const meio = pizzas.products[1];
  assert.equal(meio.basePrice, 10);
  assert.equal(meio.fromPrice, 38);
  assert.equal(meio.soldOut, false);
  assert.equal(meio.tag, 'Mais pedida');
  assert.equal(meio.imageId, '');
  assert.deepEqual(json(meio.groups.map((g) => g.id)), ['extras', 'sabores']);

  const extras = meio.groups[0];
  assert.equal(extras.title, 'Extras');
  assert.equal(extras.min, 0);
  assert.equal(extras.max, 2);
  assert.equal(extras.priceModel, 'sum');
  assert.equal(extras.fractional, false);
  assert.deepEqual(json(extras.options.map((o) => o.id)), ['borda', 'catupiry']);
  assert.deepEqual(json(extras.options.map((o) => o.price)), [8, 9]);
  assert.ok(extras.options.every((o) => o.imageId === '' && o.soldOut === false));

  const sabores = meio.groups[1];
  assert.equal(sabores.title, 'Escolha os sabores');
  assert.equal(sabores.min, 1);
  assert.equal(sabores.max, 2);
  assert.equal(sabores.priceModel, 'max');
  assert.equal(sabores.fractional, true);
  assert.deepEqual(json(sabores.options.map((o) => o.id)), ['calabresa', 'bacon', 'camarao']);
  assert.deepEqual(json(sabores.options.map((o) => o.price)), [39.9, 42, 74.9]);
  assert.deepEqual(json(sabores.options.map((o) => o.soldOut)), [false, false, true]);
  assert.equal(sabores.options[0].title, 'Calabresa');
  assert.equal(sabores.options[0].imageId, './public/fotos/calabresa-nova.webp', 'imagem_id_nova tem prioridade');
  assert.equal(sabores.options[0].semFundo, false);
  assert.equal(sabores.options[1].imageId, './public/fotos/bacon-sem-fundo.webp', 'usa imagem_id quando não há nova');
  assert.equal(sabores.options[1].semFundo, true);
  assert.equal(sabores.options[2].imageId, '', 'sem imagem fica vazio para a arte de reserva');

  const media = pizzas.products[2];
  assert.equal(media.groups[0].priceModel, 'avg');
  assert.deepEqual(json(media.groups[0].options.map((o) => o.id)), ['calabresa', 'bacon']);
  // O id 'calabresa' e 'bacon' se repete em grupos diferentes: a chave é (grupo_id, id).
  const chaves = [];
  for (const p of pizzas.products) for (const g of p.groups) for (const o of g.options) chaves.push([g.id, o.id].join(':'));
  assert.ok(chaves.includes('sabores:calabresa') && chaves.includes('media-g:calabresa'));
  assert.equal(new Set(chaves).size, chaves.length);

  const esgotado = pizzas.products[3];
  assert.equal(esgotado.soldOut, true);
  assert.equal(esgotado.basePrice, 12.34);
  assert.equal(esgotado.imageId, './public/fotos/novo-do-banco.webp');
  assert.equal(esgotado.semFundo, true);
  assert.equal(esgotado.tag, '');

  const semFoto = pizzas.products[4];
  assert.equal(semFoto.art, 'pizza-classic');
  assert.equal(semFoto.imageId, '');
  assert.equal(semFoto.fromPrice, 0);
});

/* ═══ 3. Loja e horários ═══ */
test('loja vem só do banco, com logo e semana montada dos horários ordenados (dia, posicao)', async () => {
  const amb = criarAmbiente();
  const db = await amb.ctx.claude.use('db');
  const ev = await ouvirTudo(db);
  const loja = ev.loja[0].ok.data();

  assert.equal(loja.nome, 'Pizzaria do Contrato');
  assert.equal(loja.tagline, 'Tagline do banco');
  assert.equal(loja.endereco, 'Rua do Banco, 10');
  assert.equal(loja.telefone, '(27) 90000-0000');
  assert.equal(loja.whatsapp, '5527900000000');
  assert.equal(loja.instagram, 'https://instagram.example/banco');
  assert.equal(loja.logoId, './public/fotos/logo.webp');
  assert.equal(loja.pedidoMinimo, 20);
  assert.equal(loja.taxaServico, 1.5);
  assert.equal(loja.entregaMin, 25);
  assert.equal(loja.entregaMax, 50);
  assert.equal(loja.retiradaMin, 5);
  assert.equal(loja.retiradaMax, 20);
  assert.equal(loja.atendeSalao, true);
  assert.equal(loja.atendeRetirada, true);
  assert.equal(loja.atendeDelivery, true);
  assert.equal(loja.fuso, 'America/Sao_Paulo');
  assert.equal(loja.cidades, 'Cariacica e Vitória');
  // Nada do LOJA_PADRAO do arquivo (15, 0.99, telefone fixo, semana fixa).
  assert.notEqual(loja.pedidoMinimo, 15);
  assert.notEqual(loja.taxaServico, 0.99);
  assert.deepEqual(json(loja.semana), {
    0: [['18:00', '23:59']],
    1: [['11:00', '14:00'], ['18:00', '23:30']],
    6: [['18:00', '02:00']],
  });
});

/* ═══ 4. Bairros e cupons ═══ */
test('bairros e cupons vêm ordenados por posicao e com ativo estrito', async () => {
  const amb = criarAmbiente();
  const db = await amb.ctx.claude.use('db');
  const ev = await ouvirTudo(db);

  const bairros = ev.entrega[0].ok.data().bairros;
  assert.deepEqual(json(bairros.map((b) => b.id)), ['b0', 'b1', 'b2']);
  assert.deepEqual(json(bairros.map((b) => b.nome)), ['Glória', 'Bela Aurora', 'Praia do Canto']);
  assert.deepEqual(json(bairros.map((b) => b.taxa)), [12, 3.5, 18]);
  assert.ok(bairros.every((b) => b.ativo === true));

  const cupons = ev.cupons[0].ok.data().lista;
  assert.deepEqual(json(cupons.map((c) => c.codigo)), ['FRETE', 'CHEFEPS10', 'MENOS5']);
  assert.deepEqual(json(cupons.map((c) => c.tipo)), ['frete', 'percentual', 'valor']);
  assert.deepEqual(json(cupons.map((c) => c.valor)), [0, 10, 5]);
  assert.equal(cupons[1].rotulo, '10% de desconto');
  assert.ok(cupons.every((c) => c.ativo === true));
});

/* ═══ 5. Cache local, escrita e usuário ═══ */
test('limpa cardápio/loja antigos do navegador, preserva dados do aparelho e recusa escrita remota', async () => {
  const storeInicial = {
    'chefepaulista/db/menu/promocoes': '{"velho":true}',
    'chefepaulista/db/menu/bebidas': '{"velho":true}',
    'chefepaulista/db/config/loja': '{"nome":"Loja velha"}',
    'chefepaulista/db/config/entrega': '{"bairros":[{"taxa":999}]}',
    'chefepaulista/db/config/cupons': '{"lista":[{"codigo":"VELHO"}]}',
    'chefepaulista/seed-versao': '2026-12-02-mapa',
    'chefepaulista/db/data/users/u1/favoritos': '{"itens":{"pizza":1}}',
    'chefepaulista/db/data/users/u1/perfil': '{"pedidos":[{"id":"ped-1"}]}',
    'chefepaulista/db/config/tema': '{"id":"noturno"}',
    'chefepaulista/cart/v1': '[{"productId":"pizza","qty":1}]',
  };
  const amb = criarAmbiente({ storeInicial });
  for (const k of ['menu/promocoes', 'menu/bebidas', 'config/loja', 'config/entrega', 'config/cupons']) {
    assert.equal(amb.store['chefepaulista/db/' + k], undefined, 'cache remoto antigo removido: ' + k);
  }
  assert.equal(amb.store['chefepaulista/seed-versao'], undefined);
  assert.equal(amb.store['chefepaulista/db/data/users/u1/favoritos'], '{"itens":{"pizza":1}}');
  assert.equal(amb.store['chefepaulista/db/data/users/u1/perfil'], '{"pedidos":[{"id":"ped-1"}]}');
  assert.equal(amb.store['chefepaulista/db/config/tema'], '{"id":"noturno"}');
  assert.equal(amb.store['chefepaulista/cart/v1'], '[{"productId":"pizza","qty":1}]');

  const db = await amb.ctx.claude.use('db');
  const user = await amb.ctx.claude.use('user');
  assert.equal(await user.canEdit(), false);
  assert.deepEqual(json(await user.me()), json({ id: json(await user.me()).id, name: 'Cliente', avatarUrl: '' }));
  assert.equal(await user.id(), (await user.me()).id);

  for (const ref of [
    db.doc('config/loja'), db.doc('config/entrega'), db.doc('config/cupons'),
    db.collection('menu').doc('c-pizzas'),
  ]) {
    await assert.rejects(ref.set({}), { code: 'read_only' });
    await assert.rejects(ref.update({}), { code: 'read_only' });
    await assert.rejects(ref.delete(), { code: 'read_only' });
  }
  const assets = await amb.ctx.claude.use('assets');
  await assert.rejects(assets.upload(), { code: 'read_only' });

  // Dados do aparelho continuam gravando no localStorage.
  await db.doc('data/users/u1/favoritos').set({ itens: { calabresa: 2 } });
  assert.equal((await db.doc('data/users/u1/favoritos').get()).data().itens.calabresa, 2);
  await db.doc('data/users/u1/favoritos').update({ visto: true });
  assert.equal((await db.doc('data/users/u1/favoritos').get()).data().visto, true);
  const snapFav = await new Promise((res) => db.doc('data/users/u1/favoritos').onSnapshot(res));
  assert.equal(snapFav.exists, true);
  assert.equal(snapFav.data().itens.calabresa, 2);
  await db.doc('config/tema').set({ id: 'claro' });
  assert.equal((await db.doc('config/tema').get()).data().id, 'claro');
  assert.deepEqual(json((await db.collection('feedbacks').get()).docs), []);
  assert.equal(amb.chamadas.filter((c) => c.url !== '/api/config').length, 0, 'nenhuma escrita gerou chamada ao Supabase');
});

/* ═══ 6. Falhas: estado de erro, nunca seed/fallback ═══ */
const FALHAS = [
  ['config indisponível (503)', { alvo: 'config', status: 503 }, ['menu', 'loja', 'entrega', 'cupons'], 4],
  ['config sem chave', { alvo: 'config', tipo: 'configSemChave' }, ['menu', 'loja', 'entrega', 'cupons'], 4],
  ['config fora do ar (rede)', { alvo: 'config', tipo: 'rede' }, ['menu', 'loja', 'entrega', 'cupons'], 4],
  ['cardápio 500', { alvo: 'menu', status: 500 }, ['menu'], 1],
  ['cardápio 401', { alvo: 'menu', status: 401 }, ['menu'], 1],
  ['cardápio com JSON inválido', { alvo: 'menu', tipo: 'json' }, ['menu'], 1],
  ['loja 500', { alvo: 'loja', status: 500 }, ['loja'], 1],
  ['horários 400', { alvo: 'horarios', status: 400 }, ['loja'], 1],
  ['bairros 403', { alvo: 'bairros', status: 403 }, ['entrega'], 1],
  ['cupons 500', { alvo: 'cupons', status: 500 }, ['cupons'], 1],
  ['loja fora do ar (rede)', { alvo: 'loja', tipo: 'rede' }, ['loja'], 1],
];
for (const [nome, falha, fontesComErro, totalErros] of FALHAS) {
  test(`falha em ${nome} vira erro, sem entregar dado de exemplo`, async () => {
    const amb = criarAmbiente({ falha });
    const db = await amb.ctx.claude.use('db');
    const precisaRetry = falha.tipo === 'rede' || (falha.status || 0) >= 500;
    const ev = await ouvirTudo(db, precisaRetry ? 950 : 25);
    const erros = Object.values(ev).flat().filter((x) => x.erro);
    assert.equal(erros.length, totalErros, 'erros reportados ao App');
    for (const fonte of fontesComErro) {
      assert.equal(ev[fonte].filter((x) => x.erro).length, 1, 'fonte com erro: ' + fonte);
      assert.equal(ev[fonte].filter((x) => x.ok).length, 0, 'fonte não entrega sucesso parcial: ' + fonte);
    }
    for (const lista of Object.values(ev)) assert.equal(lista.filter((x) => x.ok && x.ok.docs && x.ok.docs.length === 0 && fonteVazia(x)).length, 0);
    if (fontesComErro.includes('menu')) await assert.rejects(db.collection('menu').get());
    if (fontesComErro.includes('loja')) await assert.rejects(db.doc('config/loja').get());
    if (fontesComErro.includes('entrega')) await assert.rejects(db.doc('config/entrega').get());
    if (fontesComErro.includes('cupons')) await assert.rejects(db.doc('config/cupons').get());
  });
}
function fonteVazia() { return false; }

test('loja ausente (lista vazia) e modelo_preco desconhecido também são erro de carga', async () => {
  const semLoja = bancoSimulado();
  semLoja.loja = [];
  const amb1 = criarAmbiente({ dados: semLoja });
  const db1 = await amb1.ctx.claude.use('db');
  const ev1 = await ouvirTudo(db1);
  assert.equal(ev1.loja.length, 1);
  assert.equal(ev1.loja[0].erro.code, 'not_found');
  assert.equal(ev1.menu.filter((x) => x.ok).length, 1, 'as outras consultas não são afetadas');

  const ruim = bancoSimulado();
  ruim.menu[1].produtos[0].grupos_opcoes[0].modelo_preco = 'mediana';
  const amb2 = criarAmbiente({ dados: ruim });
  const db2 = await amb2.ctx.claude.use('db');
  const ev2 = await ouvirTudo(db2);
  assert.equal(ev2.menu.length, 1);
  assert.equal(ev2.menu[0].ok, undefined);
  assert.match(ev2.menu[0].erro.message, /modelo_preco desconhecido: mediana/);
  assert.equal(ev2.menu[0].erro.code, 'data');
  await assert.rejects(db2.collection('menu').get(), /modelo_preco desconhecido: mediana/);
});

/* ═══ 7. Cenários de ponta a ponta: dados do adaptador → regras do contrato v1 ═══ */
test('cenários: meio a meio com max, cupom percentual, cupom frete fora do delivery e pedido mínimo', async () => {
  const amb = criarAmbiente();
  const ctx = amb.ctx;
  vm.runInContext(`${codigoRegras}\n;globalThis.__regras = { ${NOMES_REGRAS.join(', ')} };`, ctx);
  const R = ctx.__regras;
  const db = await ctx.claude.use('db');
  const ev = await ouvirTudo(db);

  const cats = ev.menu[0].ok.docs.map((d) => ({ id: d.id, ...d.data() }));
  const pizzas = cats.find((c) => c.id === 'c-pizzas');
  const meio = pizzas.products.find((p) => p.id === 'pizza-meio');
  const sabores = meio.groups.find((g) => g.id === 'sabores');
  const extras = meio.groups.find((g) => g.id === 'extras');
  const cfg = ev.loja[0].ok.data();
  const bairros = ev.entrega[0].ok.data().bairros;
  const cupons = ev.cupons[0].ok.data().lista;
  const bairro = bairros.find((b) => b.id === 'b1'); // Bela Aurora, taxa 3.5? usar Alto? aqui é 3.5
  void extras;

  // Meio a meio com max: 2 sabores (Calabresa 39.9 + Bacon 42) -> cobra o maior (42); base 10 -> 52.
  assert.equal(R.linePrice(meio, { sabores: ['calabresa', 'bacon'] }), 52);
  // Com adicionais (sum): Borda 8 + Catupiry 9 -> 52 + 17 = 69.
  const unit = R.linePrice(meio, { sabores: ['calabresa', 'bacon'], extras: ['borda', 'catupiry'] });
  assert.equal(unit, 69);
  assert.equal(R.precoCard(meio).price, 38, 'preco_a_partir é só exibição');
  assert.equal(R.precoCard(meio).aPartirDe, true);
  assert.equal(R.rotuloFracao(sabores, sabores.options.find((o) => o.id === 'calabresa'), 2), '1/2 Calabresa');
  assert.equal(R.rotuloFracao(sabores, sabores.options.find((o) => o.id === 'bacon'), 2), '1/2 Bacon');
  // Camarão está esgotado no banco: não entra nem trocando a seleção.
  assert.deepEqual([...R.alternarSelecao(sabores, ['calabresa'], 'camarao')], ['calabresa']);
  // Esgotado não muda preço mesmo se forçado na seleção.
  assert.equal(R.linePrice(meio, { sabores: ['calabresa', 'camarao'] }), 10 + 39.9);
  // avg também funciona com dados do banco: base 5 + média(10, 20) = 20.
  const media = pizzas.products.find((p) => p.id === 'produto-avg');
  assert.equal(R.linePrice(media, { 'media-g': ['calabresa', 'bacon'] }), 20);

  // Cupom percentual: subtotal 69, 10% = 6.9; frete do bairro 3.5; serviço 1.5; total 69 - 6.9 + 3.5 + 1.5 = 67.1.
  const achado = R.validarCupom(cupons, '  chefeps10  ', 'delivery', new Set());
  assert.equal(achado.erro, '');
  assert.equal(achado.cupom.codigo, 'CHEFEPS10');
  const tPercent = R.calcularTotais({ lines: [{ unitPrice: unit, qty: 1 }], modo: 'delivery', regiao: bairro, cupom: achado.cupom, cfg });
  assert.equal(tPercent.subtotal, 69);
  assert.equal(tPercent.descontoProdutos, 6.9);
  assert.equal(tPercent.freteFinal, 3.5);
  assert.equal(tPercent.servico, 1.5);
  assert.equal(tPercent.total, 69 - 6.9 + 3.5 + 1.5);
  assert.equal(tPercent.falta, 0);
  assert.equal(typeof tPercent.total, 'number');
  // Nada arredondado no meio: o valor guardado é cheio (67.1), exibição fica com brl().
  assert.ok(Math.abs(tPercent.total - 67.1) < 1e-9);

  // Cupom frete fora do delivery (retirada): mensagem específica e cupom não aplicado.
  const frete = cupons.find((c) => c.codigo === 'FRETE');
  const fora = R.validarCupom(cupons, 'frete', 'retirada', new Set());
  assert.equal(fora.cupom, null);
  assert.equal(fora.erro, 'Este cupom só vale para entrega.');
  assert.equal(R.validarCupom(cupons, 'FRETE', 'delivery', new Set()).cupom.codigo, frete.codigo);
  const tRetirada = R.calcularTotais({ lines: [{ unitPrice: unit, qty: 1 }], modo: 'retirada', regiao: bairro, cupom: frete, cfg });
  assert.equal(tRetirada.freteFinal, 0);
  assert.equal(tRetirada.total, 69 + 1.5);
  assert.equal(R.validarCupom(cupons, 'nao-existe', 'delivery', new Set()).erro, 'Cupom não encontrado ou expirado.');
  assert.equal(R.validarCupom(cupons, 'CHEFEPS10', 'delivery', new Set(['CHEFEPS10'])).erro, 'Este cupom já foi usado.');

  // Pedido mínimo: cfg.pedidoMinimo = 20 do banco; compara com o subtotal ANTES do desconto.
  const tMin = R.calcularTotais({ lines: [{ unitPrice: 10, qty: 1 }], modo: 'delivery', regiao: bairro, cupom: { tipo: 'percentual', valor: 10 }, cfg });
  assert.equal(tMin.subtotal, 10);
  assert.equal(tMin.descontoProdutos, 1);
  assert.equal(tMin.falta, 10, '20 - 10 antes do desconto');
  assert.equal(tMin.total, 10 - 1 + 3.5 + 1.5);
  const tSemCupom = R.calcularTotais({ lines: [{ unitPrice: 10, qty: 1 }], modo: 'retirada', regiao: null, cupom: null, cfg });
  assert.equal(tSemCupom.total, 10 + 1.5, 'taxa de serviço com carrinho; retirada sem frete');
  const tVazio = R.calcularTotais({ lines: [], modo: 'delivery', regiao: null, cupom: null, cfg });
  assert.equal(tVazio.servico, 0);
  assert.equal(tVazio.total, 0);
});

/* ═══ 8. Travas estáticas no index.html e no netlify.toml ═══ */
test('index.html não tem seed, nem tabela de fotos do artefato, nem fallback de preço no carregamento', () => {
  assert.ok(!html.includes('window.SEED_LOCAL'));
  assert.ok(!html.includes('FOTOS_DO_ARTEFATO'));
  for (const seed of ['MENU_PADRAO', 'BAIRROS_PADRAO', 'CUPONS_PADRAO', 'LOJA_PADRAO', 'carregarPadrao']) {
    assert.ok(!html.includes(seed), 'seed removido: ' + seed);
  }
  assert.ok(!html.includes('setRefAdmin') && !html.includes('ehRefLocal'), 'admin de referência desligado');
  assert.ok(html.includes('const refAdmin = false;'));
  assert.ok(!html.includes('window.CONFIG'));
  assert.ok(!/sb_publishable_[A-Za-z0-9_-]{20,}/.test(html), 'nenhuma chave publishable escrita no arquivo');
  assert.ok(!/service_role/.test(html));
  assert.ok(!/https?:\/\//.test(codigoAdaptador), 'adaptador não tem URL fixa: só /api/config');

  const i = html.indexOf('useEffect(() => {\n    let vivo = true;\n    const unsubs = [];');
  const f = html.indexOf('useEffect(() => { try { localStorage.setItem(CART_KEY', i);
  assert.ok(i > 0 && f > i, 'efeito de carga do App não encontrado');
  const efeito = html.slice(i, f);
  for (const nome of ['MENU_PADRAO', 'BAIRROS_PADRAO', 'CUPONS_PADRAO', 'LOJA_PADRAO']) {
    assert.ok(!efeito.includes(nome), 'carregamento não pode usar ' + nome);
  }
  assert.ok(efeito.includes('setErroCarga('));
  assert.ok(efeito.includes("'Não consegui ler o cardápio agora.'"));
  assert.ok(!efeito.includes("d.exists ? { ...LOJA_PADRAO"), 'loja não mistura LOJA_PADRAO');
  assert.ok(!efeito.includes(': BAIRROS_PADRAO') && !efeito.includes(': CUPONS_PADRAO'));

  assert.match(html, /role=\{erroCarga \? 'alert' : undefined\}>\{erroCarga \|\| 'Carregando o cardápio…'\}<\/p>/);
  assert.ok(html.includes('Acendendo o forno'), 'título do carregamento continua o mesmo');
  assert.ok(!html.includes('Tentar novamente'), 'botão continua desligado');
  assert.ok(html.includes('__fotoLocal'));
});

test('netlify.toml expõe a função config em /api/config', () => {
  assert.match(toml, /from\s*=\s*"\/api\/config"[\s\S]*?to\s*=\s*"\/\.netlify\/functions\/config"/);
  assert.match(toml, /from\s*=\s*"\/api\/feedback"[\s\S]*?to\s*=\s*"\/\.netlify\/functions\/feedback"/);
});
