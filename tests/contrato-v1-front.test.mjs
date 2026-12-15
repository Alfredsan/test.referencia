/* Testes das regras de negócio do contrato de dados v1 usadas pelo index.html.
   O bloco puro de regras (de brlFmt até statusLoja) é extraído do próprio
   index.html e executado em um contexto Node — sem copiar a lógica para o teste. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inicio = html.indexOf('/* Arredonda só aqui');
const fim = html.indexOf('/* ═══ ILUSTRAÇÕES');
assert.ok(inicio > 0 && fim > inicio, 'bloco de regras não encontrado no index.html');

const NOMES = [
  'brlFmt', 'brl', 'precoCard', 'groupPrice', 'linePrice', 'groupError', 'isValid',
  'alternarSelecao', 'selecaoInicial', 'rotuloFracao', 'chaveOpcao', 'calcularTotais',
  'validarCupom', 'estaAtivo', 'ordenarPorPosicao', 'ordenarCategorias', 'normalizarMenu',
  'horaLoja', 'statusLoja', 'CUPOM_NAO_ENCONTRADO', 'CUPOM_SO_ENTREGA', 'CUPOM_JA_USADO',
];

const trecho = html.slice(inicio, fim);
const contexto = vm.createContext({});
vm.runInContext(`${trecho}\n;globalThis.__regras = { ${NOMES.join(', ')} };`, contexto);
const R = contexto.__regras;

const plain = (x) => JSON.parse(JSON.stringify(x));
const line = (unitPrice, qty = 1) => ({ unitPrice, qty });
const CFG_LOJA = { pedidoMinimo: 15, taxaServico: 0.99 };
const BAIRRO = { id: 'r2', nome: 'Alto Boa Vista', taxa: 8 };

test('modelo_preco: sum, max, avg; desconhecido é erro de dados', () => {
  assert.equal(R.groupPrice([], 'sum'), 0);
  assert.equal(R.groupPrice([], 'max'), 0);
  assert.equal(R.groupPrice([], 'avg'), 0);
  assert.equal(R.groupPrice([28, 39.9], 'sum'), 67.9);
  assert.equal(R.groupPrice([28, 39.9], 'max'), 39.9);
  assert.equal(R.groupPrice([28, 39.9], 'avg'), (28 + 39.9) / 2);
  for (const ruim of ['soma', 'median', '', null, undefined, 'SUM']) {
    assert.throws(() => R.groupPrice([10], ruim), /modelo_preco desconhecido/);
  }
  assert.throws(() => R.groupPrice([], 'soma'), /modelo_preco desconhecido/);
});

test('preço unitário: preco_base sempre entra + grupos; preco_a_partir nunca entra', () => {
  const produto = {
    id: 'pizza',
    basePrice: 10,
    fromPrice: 38,
    groups: [
      {
        id: 'sabores', min: 1, max: 2, fractional: true, priceModel: 'max',
        options: [
          { id: 'calabresa', title: 'Calabresa', price: 39.9 },
          { id: 'bacon', title: 'Bacon', price: 42 },
          { id: 'esgotado', title: 'Camarão', price: 999, soldOut: true },
        ],
      },
      {
        id: 'extras', min: 0, max: 2, priceModel: 'sum',
        options: [
          { id: 'borda', title: 'Borda', price: 8 },
          { id: 'catupiry', title: 'Catupiry', price: 9 },
        ],
      },
    ],
  };
  assert.equal(
    R.linePrice(produto, { sabores: ['calabresa', 'bacon', 'esgotado'], extras: ['borda', 'catupiry'] }),
    10 + 42 + 8 + 9,
  );
  assert.equal(R.linePrice(produto, { sabores: ['calabresa'], extras: [] }), 10 + 39.9);
  assert.equal(R.linePrice(produto, { sabores: ['esgotado'] }), 10);

  const media = {
    basePrice: 5,
    fromPrice: 0,
    groups: [{ id: 'g', min: 0, max: 2, priceModel: 'avg', options: [
      { id: 'a', title: 'A', price: 10 }, { id: 'b', title: 'B', price: 20 },
    ] }],
  };
  assert.equal(R.linePrice(media, { g: ['a', 'b'] }), 5 + 15);
  assert.equal(media.fromPrice, 0);

  const desconhecido = {
    basePrice: 0,
    groups: [{ id: 'g', min: 0, max: 1, priceModel: 'mediana', options: [{ id: 'a', title: 'A', price: 10 }] }],
  };
  assert.throws(() => R.linePrice(desconhecido, { g: ['a'] }), /modelo_preco desconhecido/);
});

test('preço do card: preco_a_partir > 0 mostra a partir de; senão preco_base', () => {
  assert.deepEqual(plain(R.precoCard({ basePrice: 0, fromPrice: 38 })), { price: 38, aPartirDe: true });
  assert.deepEqual(plain(R.precoCard({ basePrice: 12.5, fromPrice: 0 })), { price: 12.5, aPartirDe: false });
  assert.deepEqual(plain(R.precoCard({ basePrice: 9, fromPrice: -1 })), { price: 9, aPartirDe: false });
  assert.deepEqual(plain(R.precoCard({ basePrice: 9 })), { price: 9, aPartirDe: false });
  assert.deepEqual(plain(R.precoCard({})), { price: 0, aPartirDe: false });
});

test('seleção: mínimo ≤ escolhidas ≤ máximo, troca com max=1, esgotado bloqueado', () => {
  const g1 = {
    id: 'tamanho', min: 1, max: 1,
    options: [
      { id: 'broto', title: 'Broto', price: 20 },
      { id: 'grande', title: 'Grande', price: 40 },
      { id: 'sem', title: 'Esgotado', price: 0, soldOut: true },
    ],
  };
  assert.deepEqual([...R.alternarSelecao(g1, [], 'broto')], ['broto']);
  assert.deepEqual([...R.alternarSelecao(g1, ['broto'], 'grande')], ['grande']);
  assert.deepEqual([...R.alternarSelecao(g1, ['grande'], 'sem')], ['grande']);
  assert.deepEqual([...R.alternarSelecao(g1, ['broto'], 'broto')], []);

  const g2 = {
    id: 'sabores', min: 1, max: 2,
    options: [
      { id: 'a', title: 'A', price: 10 },
      { id: 'b', title: 'B', price: 20 },
      { id: 'c', title: 'C', price: 30 },
      { id: 'd', title: 'D', price: 40, soldOut: true },
    ],
  };
  let cur = [];
  cur = R.alternarSelecao(g2, cur, 'a');
  cur = R.alternarSelecao(g2, cur, 'd');
  assert.deepEqual([...cur], ['a']);
  cur = R.alternarSelecao(g2, cur, 'b');
  cur = R.alternarSelecao(g2, cur, 'c');
  assert.deepEqual([...cur], ['a', 'b']);
  cur = R.alternarSelecao(g2, cur, 'a');
  assert.deepEqual([...cur], ['b']);
  cur = R.alternarSelecao(g2, cur, 'c');
  assert.deepEqual([...cur], ['b', 'c']);

  assert.equal(R.groupError({ min: 2, max: 2 }, ['a']), 'Escolha 2');
  assert.equal(R.groupError({ min: 1, max: 2 }, []), 'Escolha ao menos 1');
  assert.equal(R.groupError({ min: 1, max: 2 }, ['a', 'b', 'c']), 'No máximo 2');
  assert.equal(R.groupError({ min: 1, max: 2 }, ['a', 'b']), null);
  assert.equal(R.groupError({ min: 0, max: 1 }, []), null);
  assert.equal(R.isValid({ groups: [g1, g2] }, { tamanho: ['grande'], sabores: ['a', 'b'] }), true);
  assert.equal(R.isValid({ groups: [g1, g2] }, { tamanho: ['grande'], sabores: [] }), false);
});

test('seleção inicial sanitiza esgotados, excedentes e troca em max=1', () => {
  const produto = {
    groups: [
      { id: 'tam', min: 1, max: 1, options: [{ id: 'p', title: 'P' }, { id: 'g', title: 'G' }] },
      { id: 'sab', min: 1, max: 2, options: [
        { id: 'a', title: 'A' }, { id: 'b', title: 'B', soldOut: true },
        { id: 'c', title: 'C' }, { id: 'd', title: 'D' },
      ] },
    ],
  };
  assert.deepEqual(
    plain(R.selecaoInicial(produto, { tam: ['p', 'g'], sab: ['a', 'b', 'c', 'd', 'x'] })),
    { tam: ['g'], sab: ['a', 'c'] },
  );
  assert.deepEqual(plain(R.selecaoInicial(produto, null)), {});
  assert.deepEqual(plain(R.selecaoInicial(produto, { sab: ['b'] })), {});
});

test('fracionado: 2+ sabores saem como 1/n Título; chave composta (grupo, opção)', () => {
  const frac = { fractional: true };
  assert.equal(R.rotuloFracao(frac, { title: 'Calabresa' }, 2), '1/2 Calabresa');
  assert.equal(R.rotuloFracao(frac, { title: 'Calabresa' }, 3), '1/3 Calabresa');
  assert.equal(R.rotuloFracao(frac, { title: 'Calabresa' }, 1), null);
  assert.equal(R.rotuloFracao({ fractional: false }, { title: 'Borda' }, 2), null);
  assert.equal(R.rotuloFracao(null, { title: 'Borda' }, 2), null);

  assert.equal(R.chaveOpcao('g1', 'a'), 'g1:a');
  assert.equal(R.chaveOpcao('g2', 'a'), 'g2:a');
  assert.notEqual(R.chaveOpcao('g1', 'a'), R.chaveOpcao('g2', 'a'));
});

test('totais: meio a meio com max, frete por bairro, taxa de serviço e pedido mínimo', () => {
  const pizza = {
    basePrice: 0, fromPrice: 38,
    groups: [{
      id: 'sabores', min: 1, max: 2, fractional: true, priceModel: 'max',
      options: [
        { id: 'calabresa', title: 'Calabresa', price: 39.9 },
        { id: 'bacon', title: 'Bacon', price: 42 },
      ],
    }],
  };
  const unit = R.linePrice(pizza, { sabores: ['calabresa', 'bacon'] });
  assert.equal(unit, 42);
  // fromPrice 38 existe só no card; não entra no cálculo.

  const lines = [line(unit, 1), line(9, 2)];
  const delivery = R.calcularTotais({ lines, modo: 'delivery', regiao: BAIRRO, cfg: CFG_LOJA });
  assert.equal(delivery.subtotal, 60);
  assert.equal(delivery.descontoProdutos, 0);
  assert.equal(delivery.freteFinal, 8);
  assert.equal(delivery.servico, 0.99);
  assert.equal(delivery.total, 60 + 8 + 0.99);
  assert.equal(delivery.falta, 0);

  const retirada = R.calcularTotais({ lines, modo: 'retirada', regiao: BAIRRO, cfg: CFG_LOJA });
  assert.equal(retirada.subtotal, 60);
  assert.equal(retirada.freteFinal, 0);
  assert.equal(retirada.servico, 0.99);
  assert.equal(retirada.total, 60 + 0.99);

  const semRegiao = R.calcularTotais({ lines, modo: 'delivery', regiao: null, cfg: CFG_LOJA });
  assert.equal(semRegiao.freteFinal, 0);
  assert.equal(semRegiao.total, 60 + 0.99);

  const vazio = R.calcularTotais({ lines: [], modo: 'retirada', cfg: CFG_LOJA });
  assert.deepEqual({ ...vazio }, {
    subtotal: 0, descontoProdutos: 0, freteFinal: 0, servico: 0, total: 0, falta: 15,
  });
  const vazioComBairro = R.calcularTotais({ lines: [], modo: 'delivery', regiao: BAIRRO, cfg: CFG_LOJA });
  assert.equal(vazioComBairro.servico, 0);
  assert.equal(vazioComBairro.freteFinal, 8);
  assert.equal(vazioComBairro.total, 8);
});

test('totais: cupom percentual, valor e frete; frete e serviço não são descontáveis', () => {
  const lines = [line(50, 1), line(10, 1)]; // subtotal 60
  const cfg = { pedidoMinimo: 65, taxaServico: 0.99 };
  const percentual = { codigo: 'PIZZA20', tipo: 'percentual', valor: 20, ativo: true };
  const r20 = R.calcularTotais({ lines, modo: 'delivery', regiao: BAIRRO, cupom: percentual, cfg });
  assert.equal(r20.subtotal, 60);
  assert.equal(r20.descontoProdutos, 12);
  assert.equal(r20.freteFinal, 8);
  assert.equal(r20.servico, 0.99);
  assert.equal(r20.total, Math.max(0, 60 - 12) + 8 + 0.99);
  // pedido mínimo compara o subtotal ANTES do desconto: 65 - 60 = 5 (não 65 - 48 = 17)
  assert.equal(r20.falta, 5);

  const valor = { codigo: 'WELCOME5', tipo: 'valor', valor: 5, ativo: true };
  const r5 = R.calcularTotais({ lines, modo: 'retirada', cupom: valor, cfg });
  assert.equal(r5.descontoProdutos, 5);
  assert.equal(r5.total, 55 + 0.99);

  const valorMaior = { codigo: 'MAIOR', tipo: 'valor', valor: 100, ativo: true };
  const rCap = R.calcularTotais({ lines, modo: 'delivery', regiao: BAIRRO, cupom: valorMaior, cfg });
  assert.equal(rCap.descontoProdutos, 60); // min(100, 60)
  assert.equal(rCap.total, 0 + 8 + 0.99);

  const frete = { codigo: 'FRETEGRATIS', tipo: 'frete', valor: 0, ativo: true };
  const rFrete = R.calcularTotais({ lines, modo: 'delivery', regiao: BAIRRO, cupom: frete, cfg });
  assert.equal(rFrete.descontoProdutos, 0);
  assert.equal(rFrete.freteFinal, 0);
  assert.equal(rFrete.total, 60 + 0.99);

  const rFreteRetirada = R.calcularTotais({ lines, modo: 'retirada', regiao: BAIRRO, cupom: frete, cfg });
  assert.equal(rFreteRetirada.freteFinal, 0);
  assert.equal(rFreteRetirada.descontoProdutos, 0);
  assert.equal(rFreteRetirada.total, 60 + 0.99);

  const exagerado = { codigo: 'P150', tipo: 'percentual', valor: 150, ativo: true };
  const rPiso = R.calcularTotais({ lines, modo: 'delivery', regiao: BAIRRO, cupom: exagerado, cfg });
  assert.equal(rPiso.descontoProdutos, 90);
  assert.equal(rPiso.total, 0 + 8 + 0.99); // max(0, subtotal - desconto) + frete + serviço
});

test('arredondamento só na exibição: cálculo guarda o valor cheio', () => {
  const lines = [line(10.005, 1)];
  const cupom = { codigo: 'DEZ', tipo: 'percentual', valor: 10, ativo: true };
  const r = R.calcularTotais({ lines, modo: 'retirada', cupom, cfg: { pedidoMinimo: 0, taxaServico: 0 } });
  assert.ok(Math.abs(r.descontoProdutos - 1.0005) < 1e-9);
  assert.ok(Math.abs(r.total - 9.0045) < 1e-9);
  assert.notEqual(r.total, 9); // não foi arredondado para 2 casas no meio do cálculo
  assert.notEqual(r.total, 9.01);

  assert.equal(R.brl(0), new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(0));
  assert.equal(R.brl(r.total), R.brlFmt.format(r.total));
  assert.match(R.brl(r.total), /9,00/);

  const media = { basePrice: 0, groups: [{ id: 'g', min: 0, max: 2, priceModel: 'avg', options: [
    { id: 'a', title: 'A', price: 10.01 }, { id: 'b', title: 'B', price: 10 },
  ] }] };
  const unit = R.linePrice(media, { g: ['a', 'b'] });
  assert.ok(Math.abs(unit - 10.005) < 1e-9);
  assert.notEqual(unit, 10.01);
  assert.notEqual(unit, 10);
});

test('cupom: trim + maiúsculas, só ativo, uso único e frete só no delivery', () => {
  const cupons = [
    { codigo: 'PIZZA20', tipo: 'percentual', valor: 20, ativo: true },
    { codigo: 'WELCOME5', tipo: 'valor', valor: 5, ativo: true, usoUnico: false },
    { codigo: 'FRETEGRATIS', tipo: 'frete', valor: 0, ativo: true },
    { codigo: 'INATIVO', tipo: 'percentual', valor: 10, ativo: false },
    { codigo: 'SEM_ATIVO', tipo: 'valor', valor: 5 },
  ];
  assert.equal(R.CUPOM_NAO_ENCONTRADO, 'Cupom não encontrado ou expirado.');
  assert.equal(R.CUPOM_SO_ENTREGA, 'Este cupom só vale para entrega.');
  assert.equal(R.CUPOM_JA_USADO, 'Este cupom já foi usado.');

  const ok = R.validarCupom(cupons, '  pizza20  ', 'delivery', new Set());
  assert.equal(ok.cupom.codigo, 'PIZZA20');
  assert.equal(ok.erro, '');
  assert.equal(Boolean(ok.vazio), false);

  for (const entrada of ['INATIVO', 'SEM_ATIVO', 'NAOEXISTE']) {
    const r = R.validarCupom(cupons, entrada, 'delivery', new Set());
    assert.equal(r.cupom, null);
    assert.equal(r.erro, 'Cupom não encontrado ou expirado.');
  }

  const usado = R.validarCupom(cupons, 'PIZZA20', 'delivery', new Set(['PIZZA20']));
  assert.equal(usado.cupom, null);
  assert.equal(usado.erro, 'Este cupom já foi usado.');

  const reutilizavel = R.validarCupom(cupons, 'welcome5', 'delivery', new Set(['WELCOME5']));
  assert.equal(reutilizavel.cupom.codigo, 'WELCOME5');
  assert.equal(reutilizavel.erro, '');

  const freteFora = R.validarCupom(cupons, 'FRETEGRATIS', 'retirada', new Set());
  assert.equal(freteFora.cupom, null);
  assert.equal(freteFora.erro, 'Este cupom só vale para entrega.');
  assert.equal(freteFora.manterCupom, true);

  const freteDentro = R.validarCupom(cupons, 'fretegratis', 'delivery', new Set());
  assert.equal(freteDentro.cupom.codigo, 'FRETEGRATIS');
  assert.equal(freteDentro.erro, '');

  const vazio = R.validarCupom(cupons, '   ', 'delivery', new Set());
  assert.equal(vazio.vazio, true);
  assert.equal(vazio.cupom, null);
  assert.equal(vazio.erro, '');

  assert.equal(R.estaAtivo({ ativo: true }), true);
  assert.equal(R.estaAtivo({ ativo: false }), false);
  assert.equal(R.estaAtivo({}), false);
  assert.equal(R.estaAtivo(null), false);

  const bairros = [{ id: 'a', ativo: true }, { id: 'b', ativo: false }, { id: 'c' }];
  assert.deepEqual(bairros.filter(R.estaAtivo).map((b) => b.id), ['a']);
  const listaCupons = [{ codigo: 'A', ativo: true }, { codigo: 'B', ativo: false }, { codigo: 'C' }];
  assert.deepEqual(listaCupons.filter(R.estaAtivo).map((c) => c.codigo), ['A']);
});

test('ordenação por posicao em todos os níveis, estável e sem mutar a origem', () => {
  const opts = [
    { id: 'o3', posicao: 30 }, { id: 'o1', posicao: 10 }, { id: 'o2', posicao: 20 },
  ];
  const originais = opts.map((o) => ({ ...o }));
  assert.deepEqual(plain(R.ordenarPorPosicao(opts).map((o) => o.id)), ['o1', 'o2', 'o3']);
  assert.deepEqual(opts, originais);

  const iguais = [{ id: 'b', posicao: 5 }, { id: 'a', posicao: 5 }, { id: 'z' }];
  assert.deepEqual(plain(R.ordenarPorPosicao(iguais).map((o) => o.id)), ['b', 'a', 'z']);

  const menu = [
    { id: 'cat-b', order: 2, products: [
      { id: 'p2', posicao: 2, groups: [
        { id: 'g2', posicao: 20, options: [{ id: 'o2', posicao: 2 }, { id: 'o1', posicao: 1 }] },
        { id: 'g1', posicao: 10, options: [{ id: 'x1', posicao: 1 }] },
      ] },
      { id: 'p1', posicao: 1, groups: [] },
    ] },
    { id: 'cat-a', posicao: 1, order: 9, products: [] },
    { id: 'cat-c', posicao: 2, order: 0, products: [] },
  ];
  const norm = R.normalizarMenu(menu);
  assert.deepEqual(plain(norm.map((c) => c.id)), ['cat-a', 'cat-b', 'cat-c']);
  assert.deepEqual(plain(norm[1].products.map((p) => p.id)), ['p1', 'p2']);
  assert.deepEqual(plain(norm[1].products[1].groups.map((g) => g.id)), ['g1', 'g2']);
  assert.deepEqual(plain(norm[1].products[1].groups[1].options.map((o) => o.id)), ['o1', 'o2']);
  // a origem continua na ordem em que chegou
  assert.deepEqual(menu.map((c) => c.id), ['cat-b', 'cat-a', 'cat-c']);

  const soOrdem = [{ id: 'b', order: 2 }, { id: 'a', order: 1 }];
  assert.deepEqual(plain(R.ordenarCategorias(soOrdem).map((c) => c.id)), ['a', 'b']);
});

test('horário: calcula no fuso da loja (nunca no do aparelho) e usa hora 0-23', () => {
  const instante = new Date('2026-12-15T01:30:00Z'); // terça 01:30 UTC
  const sp = R.horaLoja('America/Sao_Paulo', instante);
  assert.deepEqual({ ...sp }, { dia: 1, min: 22 * 60 + 30 }); // segunda 22:30 em SP
  const tokyo = R.horaLoja('Asia/Tokyo', instante);
  assert.deepEqual({ ...tokyo }, { dia: 2, min: 10 * 60 + 30 }); // terça 10:30 em Tóquio

  const meiaNoiteSp = R.horaLoja('America/Sao_Paulo', new Date('2026-12-15T03:00:00Z'));
  assert.deepEqual({ ...meiaNoiteSp }, { dia: 2, min: 0 });

  assert.throws(() => R.horaLoja('Fuso/Inexistente', instante));
});

test('status da loja: faixa que passa da meia-noite, fuso e ordem dos horários', () => {
  const cfgMeiaNoite = { fuso: 'America/Sao_Paulo', semana: { 1: [['18:00', '01:00']] } };
  // segunda 23:30 em SP (terça 02:30 UTC)
  assert.deepEqual({ ...R.statusLoja(cfgMeiaNoite, new Date('2026-12-15T02:30:00Z')) },
    { aberta: true, texto: 'Aberta até 01h' });
  // terça 00:30 em SP: faixa de ontem (segunda) que passa da meia-noite
  assert.deepEqual({ ...R.statusLoja(cfgMeiaNoite, new Date('2026-12-15T03:30:00Z')) },
    { aberta: true, texto: 'Aberta até 01h' });
  // terça 01:01 em SP: já fechou; próxima abertura é segunda
  const fechada = R.statusLoja(cfgMeiaNoite, new Date('2026-12-15T04:01:00Z'));
  assert.equal(fechada.aberta, false);
  assert.equal(fechada.texto, 'Abre segunda às 18h');
  // segunda 10:00 em SP: abre hoje às 18h
  assert.deepEqual({ ...R.statusLoja(cfgMeiaNoite, new Date('2026-12-14T13:00:00Z')) },
    { aberta: false, texto: 'Abre hoje às 18h' });
  // segunda 18:00 em SP: abre exatamente no início
  assert.deepEqual({ ...R.statusLoja(cfgMeiaNoite, new Date('2026-12-14T21:00:00Z')) },
    { aberta: true, texto: 'Aberta até 01h' });

  const cfgMulti = {
    fuso: 'America/Sao_Paulo',
    semana: {
      1: [['18:00', '23:00'], ['11:00', '14:00']],
      2: [['14:00', '16:00'], ['08:00', '10:00']],
    },
  };
  // segunda 09:00 em SP: escolhe a abertura mais cedo (11h), não a primeira da lista
  assert.equal(R.statusLoja(cfgMulti, new Date('2026-12-14T12:00:00Z')).texto, 'Abre hoje às 11h');
  // segunda 12:00 em SP: aberta na faixa 11-14
  assert.equal(R.statusLoja(cfgMulti, new Date('2026-12-14T15:00:00Z')).texto, 'Aberta até 14h');
  // segunda 15:00 em SP: próxima abertura hoje é 18h
  assert.equal(R.statusLoja(cfgMulti, new Date('2026-12-14T18:00:00Z')).texto, 'Abre hoje às 18h');
  // segunda 23:30 em SP: amanhã (terça) tem duas faixas; escolhe 08h
  assert.equal(R.statusLoja(cfgMulti, new Date('2026-12-15T02:30:00Z')).texto, 'Abre amanhã às 08h');

  // mesmo instante (segunda 22:30 em SP / terça 10:30 em Tóquio): o fuso da loja decide
  const instante = new Date('2026-12-15T01:30:00Z');
  const cfgSp = { fuso: 'America/Sao_Paulo', semana: { 1: [['18:00', '23:30']] } };
  assert.equal(R.statusLoja(cfgSp, instante).aberta, true);
  assert.equal(R.statusLoja({ ...cfgSp, fuso: 'Asia/Tokyo' }, instante).aberta, false);
});

test('index.html liga os helpers às telas (sem duplicar a regra)', () => {
  for (const trechoEsperado of [
    'calcularTotais({ lines, modo, regiao, cupom, cfg })',
    'validarCupom(cupons, cupomInput, modo, cuponsUsados)',
    'normalizarMenu(snap.docs.map',
    'normalizarMenu(MENU_PADRAO)',
    'bairros.filter(estaAtivo)',
    'cupons.filter(estaAtivo)',
    'cupons.find(estaAtivo)',
    'alternarSelecao(g, prev[g.id] || [], id)',
    'selecaoInicial(product, inicial)',
    'rotuloFracao(g, o, n)',
    'chaveOpcao(g.id, o.id)',
    'chaveOpcao(group.id, o.id)',
    'precoCard(p)',
    'if (product.soldOut) return;',
  ]) {
    assert.ok(html.includes(trechoEsperado), `ligação ausente no index.html: ${trechoEsperado}`);
  }
});
