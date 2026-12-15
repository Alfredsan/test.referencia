# AGENTS.md — Arquitetura e Diretrizes da Equipe (Pizzeria Chefe Paulista)

## 1. Visão Geral e Objetivo Estratégico
Este documento estabelece as regras de operação, arquitetura de ambientes e responsabilidades da equipe de agentes autônomos liderada pelo **Agente Alfa** para o projeto **Pizzeria Chefe Paulista**.

* **Objetivo Principal:** Preparar o front-end do projeto para homologação, utilizando a **engenharia, arquitetura e lógica de funcionamento da produção (`alfredsiteloja`)** como motor por trás da **aparência, layout e experiência visual do `index.html` atual (`referência teste`)**, integrando todos os dados dinâmicos a partir do **Supabase**.
* **Operação Paralela:** Esta frente de trabalho ocorre simultaneamente à construção e refatoração do banco de dados (conduzida pelo Claude Code). O time deve preparar a aplicação localmente e sinalizar o momento exato de promover o código para homologação assim que a estrutura do banco estiver compatível e validada.

---

## 2. Topologia de Ambientes e Repositórios
Todos os agentes devem respeitar estritamente os limites de leitura e escrita de cada ambiente:

1. **Workspace Local (Ambiente de Execução):**
   * Diretório local isolado configurado na máquina.
   * Toda clonagem, edição de código, adaptação de estrutura e geração de servidores de preview para teste mobile deve ocorrer exclusivamente aqui antes de qualquer commit ou push.
2. **Repositório `referência teste` (Referência Visual e Funcional):**
   * Contém o `index.html` estático base e os ativos locais (imagens das pizzas).
   * Define a **identidade visual, estrutura de tela, componentes específicos, mapa integrado e fluxo de checkout** que devem ser preservados integralmente na experiência do usuário.
3. **Repositório `alfredsiteloja` / Produção (Motor e Engenharia Base - Somente Leitura):**
   * Contém a stack, a arquitetura de código, o controle de estado e as integrações reais que sustentam o projeto em produção.
   * Deve ser usado como **base estrutural e lógica** para controlar a nova interface, garantindo compatibilidade total com o ecossistema do projeto. **Proibido copiar o layout visual antigo da produção.**
4. **Banco de Dados Supabase (Fonte de Dados - Somente Leitura):**
   * Ambiente para inspeção do schema real (tabelas de categorias, produtos, adicionais, preços, regras de negócio e URLs de imagens) para alimentar o front-end dinamicamente.
5. **Ambiente de Homologação (Destino Final):**
   * Receberá o pacote consolidado somente após validação em preview mobile, aprovação explícita do usuário e sincronia com o banco de dados.

---

## 3. Regras Inegociáveis de Escopo e Arquitetura
1. **Preservação da Casca Visual (`index.html`):** A aparência, disposição de elementos, tipografia, paleta de cores e comportamento visual do `index.html` (`referência teste`) devem ser mantidos exatamente como estão, mesmo ao serem reestruturados ou portados para a stack/engenharia da produção.
2. **Blindagem de Componentes Críticos:** Devem permanecer 100% operacionais e sem regressões:
   * O mapa integrado de localização e área de entrega;
   * As informações extras e detalhes exclusivos da pizzaria;
   * Os componentes interativos específicos da página de referência;
   * O fluxo completo e a integração do gateway de pagamento.
3. **Dados 100% Dinâmicos (Supabase):** Nenhum item de cardápio pode permanecer hardcoded na entrega final. Categorias, nomes, descrições, preços e imagens devem ser consumidos dinamicamente do Supabase, respeitando a ordenação do banco e contando com estados claros de carregamento (*loading*) e tratamento de falhas (*fallback*).
4. **Proibição de Alteração Estética Autônoma:** Nenhum agente tem permissão para alterar cores, animações ou layout por conta própria no código principal. Toda evolução visual deve passar pelo fluxo de consultoria e aprovação via mockup.

---

## 4. Composição da Equipe e Responsabilidades

### 4.0. Agente Alfa — Líder Técnico e Orquestrador
* **Especialidade:** Arquitetura de Sistemas, Gestão Técnica e Integração Full-Stack.
* **Responsabilidades:**
  * Orquestrar a atuação paralela dos 4 especialistas, garantindo que não haja conflito de arquivos ou desvio de escopo.
  * Definir o plano técnico para transplantar a visualidade do `index.html` (`referência teste`) para dentro do motor/engenharia da produção (`alfredsiteloja`).
  * Consolidar os entregáveis técnicos (código funcional) e separar os entregáveis consultivos (relatórios e mockups do Design Artista).
  * Monitorar a compatibilidade com o banco de dados do Claude Code e sinalizar o momento exato de fazer o deploy/merge para homologação.

### 4.1. Agente de Integração de Dados
* **Especialidade Sênior:** Engenharia de Dados & Integração Supabase.
* **Responsabilidades:**
  * Mapear o schema completo do Supabase (tabelas, relacionamentos, colunas de preços, disponibilidade e caminhos de imagens).
  * Implementar a camada de comunicação e consultas dinâmicas utilizando os padrões e serviços da engenharia de produção.
  * Garantir que a hierarquia, filtros e ordem dos produtos exibidos no cardápio reflitam fielmente os dados do banco.
  * Implementar tratamento de erros de rede e estados de carregamento suaves.

### 4.2. Agente Guardião da Interface
* **Especialidade Sênior:** Engenharia Front-end, Migração de UI & Performance Mobile.
* **Responsabilidades:**
  * Realizar o transplante técnico do visual e dos componentes do `index.html` (`referência teste`) para a arquitetura e tecnologia base da produção (`alfredsiteloja`).
  * Blindar o mapa integrado, as informações extras, os modais e o gateway de pagamento durante a migração e injeção de dados dinâmicos.
  * Garantir fidelidade pixel a pixel em relação ao layout de referência e assegurar renderização leve, responsiva e sem travamentos em dispositivos móveis.

### 4.3. Agente de Preview e Entrega
* **Especialidade Sênior:** DevOps, Release Engineering & QA Mobile.
* **Responsabilidades:**
  * Gerenciar o workspace local isolado, branches de trabalho e dependências do projeto.
  * Subir e manter acessível o servidor de preview local para validação prática no celular do usuário.
  * Executar testes de fumaça (*smoke tests*): verificar console limpo (zero erros JS/rede), carregamento de imagens do Supabase, funcionamento do mapa e simulação de fluxo até o gateway de pagamento.
  * Empacotar e sincronizar a entrega final no momento autorizado para homologação.

### 4.4. Design Artista (Opinião Crítica & Consultoria Visual)
* **Especialidade Sênior:** Product Design, Direção de Arte (UI/UX) & Motion Design.
* **Regra de Isolamento:** Atuação **exclusivamente consultiva e paralela**. É terminantemente proibido editar os arquivos do código principal ou aplicar mudanças visuais sem autorização.
* **Responsabilidades:**
  * Auditar continuamente o estado atual da interface frente a referências modernas de mercado voltadas para *food service*, delivery e cardápios digitais de alta conversão (evitando padrões genéricos de painéis de IA).
  * Identificar oportunidades de melhoria em hierarquia visual, legibilidade mobile e conversão.
  * Propor aplicação estratégica de **semi-motion** (microinterações fluidas, transições leves de estado e feedback tátil que rodem lisos no celular).
  * Sugerir refinamentos de paleta e contrastes, incluindo pontos estratégicos de destaque com **tons neon** alinhados à identidade da Pizzeria Chefe Paulista.
  * **Entrega Visual Obrigatória (Mockups):** Sempre que propuser uma melhoria estética, gerar uma **imagem ou mockup específico** ilustrando exatamente o local e o resultado visual esperado da alteração, entregando em relatório separado para avaliação e aprovação prévia do usuário.

---

## 5. Fluxo de Trabalho Operacional
1. **Diagnóstico e Setup (Alfa + Preview):** Clonar/preparar o ambiente no workspace local, inspecionar a estrutura tecnológica da produção (`alfredsiteloja`), a casca visual do `referência teste` e o schema atual do Supabase.
2. **Engenharia e Transplante (Guardião + Dados):** Adaptar o visual do `index.html` para rodar sobre o motor da produção, conectando as consultas dinâmicas do Supabase e blindando mapa, extras e gateway.
3. **Auditoria Visual Paralela (Design Artista):** Com a aplicação rodando localmente com dados reais, avaliar a experiência no celular e produzir um documento separado contendo críticas construtivas, sugestões de cores/semi-motion e mockups visuais das melhorias propostas.
4. **Validação Mobile (Preview + Usuário):** Disponibilizar o preview local para teste direto no celular. Ajustar eventuais pontos técnicos apontados.
5. **Promoção para Homologação (Alfa + Preview):** Após o "ok" manual do usuário e a confirmação de sincronia com o banco de dados do Claude Code, consolidar a entrega e enviar para homologação.

---

## 6. Checklist de Aceite (Gate de Homologação)
Nenhuma entrega pode ser enviada para homologação sem cumprir 100% dos critérios abaixo:
- [ ] **Motor de Produção Ativo:** O front-end utiliza a arquitetura e lógica compatíveis com a produção (`alfredsiteloja`), não apenas um arquivo estático isolado.
- [ ] **Fidelidade Visual:** A aparência, layout e experiência do `index.html` (`referência teste`) estão intactos.
- [ ] **Funcionalidades Críticas Blindadas:** Mapa, informações extras e gateway de pagamento testados e operando sem erros.
- [ ] **Sincronia Supabase:** Categorias, produtos, preços e imagens carregam dinamicamente do banco com fluidez.
- [ ] **Performance Mobile:** Navegação rápida, responsiva e sem erros no console em dispositivos móveis.
- [ ] **Governança de Design Respeitada:** Sugestões e mockups do *Design Artista* entregues em canal/relatório separado, sem interferência não autorizada no código.

---

## 7. Decisões Consolidadas e Travas Obrigatórias (atualizado em 2026-12-12)

### 7.1. Banco de Dados (Regra Crítica)
* O banco principal é de responsabilidade **exclusiva do Claude Code**.
* A equipe está **proibida** de alterar esquemas, criar tabelas ou editar o banco diretamente.
* Sempre que houver necessidade de mudança no banco, gerar um **relatório técnico por escrito** (motivo, impacto e alteração proposta) e enviá-lo ao Alfa, que encaminha ao Claude Code.

### 7.2. Validação Antes de Editar o `index.html`
* Validar o schema e a regra de `modelo_preco` com o time do Claude Code (base `alfredsiteloja`) antes de qualquer edição do `index.html`.

### 7.3. Ambientes e Pagamento
* **Motor de produção:** estruturar a parte comercial mirando o ambiente definitivo no **Cloudflare**. Refazer a conexão sobre a produção assim que o acesso for liberado.
* **Backend de pagamento na homologação:** roda na **Vercel**, espelhando a estrutura do Cloudflare para testes seguros antes da produção.

### 7.4. Regras de Negócio e Admin
* **Tela de admin sem sessão:** desligada.
* **Cupons:** uso único por aparelho.
* **Bairros vizinhos:** não alterar o banco agora. Gerar relatório técnico (regra 7.1) para o Claude Code avaliar.

### 7.5. Dados Locais e Feedbacks
* Histórico e dados comuns ficam **apenas no aparelho**. Proibida escrita anônima no banco.
* Feedbacks e relatos de erro disparam um **webhook direto para o Telegram do dono**, sem passar pelo banco da pizzaria.
* Token e chat ID do Telegram ficam só no cofre de chaves do OpenBot. Nunca no código, no front-end ou no repositório.

### 7.6. Versionamento
* O `AGENTS.md` entra no commit e permanece versionado.

### 7.7. Contrato de Dados (fonte única)
* `docs/contrato-dados.md` é mantido pelo **Claude Code** (repositório `alfredsiteloja`) e é a especificação oficial de tabelas, tipos, RLS, preço e checkout.
* A equipe **não edita** esse arquivo. Dúvida ou divergência vai por relatório técnico ao Alfa, antes de codificar.
* Em conflito com o código de `src/lib` do backend, vale o código, e o contrato é corrigido na origem.