/* ============================================================
   StockAI — interface.js
   Responsabilidade: desenhar a tela (etiquetas, recibo,
   relatório, cadastro) e responder aos cliques do usuário.
   Usa funções de utils.js, dados.js, regras-locais.js e
   historico.js, por isso é carregado por último no index.html.

   REGRA IMPORTANTE (Sprint 3): nenhuma entrada altera o estoque
   sozinha. A análise gera uma "movimentação proposta" e o estoque
   só muda quando o usuário clica em "Confirmar".
   ============================================================ */

/* =======================================================
   INTERFACE
   ======================================================= */
const receipt = document.getElementById('receipt');
const tagGrid = document.getElementById('tag-grid');
const rackCount = document.getElementById('rack-count');
const consultaSelect = document.getElementById('consulta-select');
const reportPanel = document.getElementById('report-panel');
const cadastroPanel = document.getElementById('cadastro-panel');
const formCadastro = document.getElementById('form-cadastro');
const cadastroMsg = document.getElementById('cadastro-msg');

const LIMITE_TEXTO = 500;  // tamanho máximo da frase digitada

// Movimentação analisada que está esperando o clique em "Confirmar".
// Quando é null, não há nada pendente.
let movimentacaoPendente = null;

// Como cada tipo de movimentação é descrito no recibo.
const DESCRICAO_MOVIMENTACAO = {
  ENTRADA: (qtd) => `Entrada: +${qtd}`,
  SAIDA:   (qtd) => `Saída: -${qtd}`,
  ZERAR:   (qtd) => `Zerar estoque: -${qtd} (marcar como esgotado)`,
};

// Transparência: o título do recibo diz QUEM gerou o resultado.
const MOTORES = {
  ia:       `IA · GROQ`,
  regras:   `REGRAS LOCAIS (SEM IA)`,
  "ia-imagem": `IA · GEMINI`,
};

// Aviso de transparência exibido em todo resultado gerado por IA.
function avisoIA(resultado){
  if (resultado.motor === "ia-imagem"){
    return `🤖 Identificação gerada por IA (${MODELO_IMAGEM}). Pode conter erros — confira o produto e a quantidade antes de confirmar.`;
  }
  if (resultado.transcricao){
    return `🤖 Transcrição (${MODELO_AUDIO}) e interpretação (${MODELO_TEXTO}) geradas por IA. Podem conter erros — confira antes de confirmar.`;
  }
  return `🤖 Interpretação gerada por IA (${MODELO_TEXTO}). Pode conter erros — confira antes de confirmar.`;
}

function badgeClassMov(m){
  if (m === "ENTRADA") return "entrada";
  if (m === "SAIDA") return "saida";
  if (m === "ESTOQUE_CRITICO" || m === "ESTOQUE_ESGOTADO") return "esgotado";
  return "indef";
}
function badgeClassSent(s){
  if (s === "POSITIVO") return "pos";
  if (s === "NEGATIVO") return "neg";
  return "neu";
}
function badgeClassStatus(st){
  if (st === "normal") return "entrada";
  if (st === "baixo") return "baixo";
  return "esgotado";
}
function linhaStatus(produto){
  const st = statusDe(produto);
  return `Status: <span class="badge ${badgeClassStatus(st)}">${statusLabel(st).toUpperCase()}</span>`;
}

function renderProdutos(){
  tagGrid.innerHTML = "";
  produtos.forEach(p => {
    const st = statusDe(p);
    const el = document.createElement('div');
    el.className = "product-tag";
    el.dataset.id = p.id;
    // escaparHTML: nomes cadastrados pelo usuário viram texto, nunca código
    el.innerHTML = `
      <p class="p-name">${escaparHTML(p.nome)}</p>
      <p class="p-meta">${escaparHTML(p.categoria)} · ${escaparHTML(p.cor)} · ${escaparHTML(p.tamanho)}</p>
      <div class="p-qty-row">
        <span class="p-qty">${p.quantidade}<span style="font-size:10px;color:var(--ink-soft);font-weight:400"> un</span></span>
        <span class="p-status ${st}">${statusLabel(st)}</span>
      </div>
    `;
    tagGrid.appendChild(el);
  });
  rackCount.textContent = `${produtos.length} produtos · ${produtos.reduce((s,p)=>s+p.quantidade,0)} unidades`;
  consultaSelect.innerHTML = produtos.map(p => `<option value="${p.id}">${escaparHTML(p.nome)}</option>`).join("");

  // Sugestões de categoria no cadastro (sem repetir)
  const categorias = [...new Set(produtos.map(p => p.categoria))];
  document.getElementById('lista-categorias').innerHTML =
    categorias.map(c => `<option value="${escaparHTML(c)}"></option>`).join("");
}

function flashProduto(id){
  const el = tagGrid.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}

// Redesenha tudo o que depende do estoque depois de uma alteração.
function atualizarTelaEstoque(idDestacado){
  renderProdutos();
  if (idDestacado) flashProduto(idDestacado);
  atualizarRelatorioSeAberto();
  // Se já existe uma análise da IA, ela foi feita com o estoque antigo.
  const avisoDesatualizada = document.getElementById('analise-desatualizada');
  if (avisoDesatualizada) avisoDesatualizada.hidden = false;
}

function printReceipt(lines){
  receipt.innerHTML = "";
  lines.forEach((line, i) => {
    const div = document.createElement('div');
    div.className = line.cls ? `r-line ${line.cls}` : 'r-line';
    div.innerHTML = line.html;
    div.style.animationDelay = (i * 0.05) + "s";
    receipt.appendChild(div);
  });
}

function receiptInicial(){
  printReceipt([
    { html: 'Aguardando entrada', cls: 'r-title' },
    { html: 'Escolha um tipo de entrada ao lado e clique em "Processar com IA" para ver aqui o processamento e o resultado, como em um recibo de conferência de estoque.', cls: 'r-empty' },
  ]);
}

/* =======================================================
   ANÁLISE → PROPOSTA (o estoque ainda NÃO muda aqui)
   ======================================================= */
function aplicarResultado(resultado, origemLabel, entradaOriginal){
  // Se outra movimentação estava esperando confirmação, ela é descartada.
  descartarPendente();

  const linhas = [
    { html: `${origemLabel} — ${MOTORES[resultado.motor] || "PROCESSAMENTO"}`, cls: 'r-title' },
  ];
  // Entrada por voz: mostra o que o Whisper entendeu, para o usuário conferir.
  if (resultado.transcricao) linhas.push({ html: `Transcrição (Whisper): “${escaparHTML(resultado.transcricao)}”` });
  if (resultado.avisoPrivacidade) linhas.push({ html: `🔒 ${escaparHTML(resultado.avisoPrivacidade)}`, cls: 'r-aviso' });

  // As IAs já devolvem o id do produto; as regras locais precisam procurar pelo nome.
  const veioDeIA = resultado.motor === "ia" || resultado.motor === "ia-imagem";
  const produto = veioDeIA
    ? produtos.find(p => p.id === resultado.produtoId)
    : buscarProduto(resultado);

  if (resultado.produtoNome) linhas.push({ html: `Produto: ${escaparHTML(resultado.produtoNome)}` });
  else linhas.push({ html: `Produto: (não identificado)` });
  if (resultado.quantidadeEncontrada){
    const origem = resultado.origemQuantidade ? ` (${resultado.origemQuantidade})` : "";
    linhas.push({ html: `Quantidade: ${resultado.quantidade}${origem}` });
  }
  linhas.push({ html: `Movimentação: <span class="badge ${badgeClassMov(resultado.movimentacao)}">${resultado.movimentacao}</span>` });
  if (resultado.categoria) linhas.push({ html: `Categoria: ${escaparHTML(resultado.categoria)}` });
  if (resultado.cor) linhas.push({ html: `Cor: ${escaparHTML(resultado.cor)}` });
  if (resultado.tamanho) linhas.push({ html: `Tamanho: ${escaparHTML(resultado.tamanho)}` });
  // Sentimento e prioridade só existem para frases (texto ou voz), não para fotos.
  if (resultado.sentimento){
    linhas.push({ html: `Sentimento: <span class="badge ${badgeClassSent(resultado.sentimento)}">${resultado.sentimento}</span>` });
    linhas.push({ html: `Prioridade: ${resultado.prioridade}` });
  }
  if (resultado.confiancaDeclarada) linhas.push({ html: `Confiança declarada pela IA: ${resultado.confiancaDeclarada}` });
  // A "confiança" das regras é só uma pontuação de palavras encontradas, não uma probabilidade real.
  if (resultado.motor === "regras") linhas.push({ html: `Pontuação das regras: ${resultado.confianca}%` });
  if (resultado.explicacao) linhas.push({ html: `Explicação da IA: ${escaparHTML(resultado.explicacao)}` });
  if (veioDeIA) linhas.push({ html: avisoIA(resultado), cls: 'r-ia-aviso' });
  linhas.push({ html: '', cls: 'r-divider' });

  // Mostra um erro no recibo e registra no histórico.
  function mostrarErro(mensagem){
    linhas.push({ html: `[ERRO] ${mensagem}` });
    printReceipt(linhas);
    registrarHistorico(origemLabel, entradaOriginal, mensagem, "erro");
  }

  // Mostra uma informação (sem alterar o estoque) e registra no histórico.
  function mostrarInformacao(textoRecibo, textoHistorico){
    linhas.push({ html: textoRecibo });
    printReceipt(linhas);
    flashProduto(produto.id);
    registrarHistorico(origemLabel, entradaOriginal, textoHistorico, "info");
  }

  if (!produto){
    return mostrarErro(veioDeIA
      ? "A IA não identificou com segurança um produto cadastrado. Confira a frase ou cadastre o produto em “+ Novo produto”."
      : "Produto não encontrado no estoque cadastrado.");
  }

  const mov = resultado.movimentacao;

  if (mov === "ENTRADA" || mov === "SAIDA"){
    if (!resultado.quantidadeEncontrada) return mostrarErro("Não foi possível identificar a quantidade.");
    if (resultado.quantidade <= 0) return mostrarErro("A quantidade deve ser maior que zero.");
    if (mov === "SAIDA" && resultado.quantidade > produto.quantidade){
      return mostrarErro("Estoque insuficiente para realizar a saída.");
    }
    const novaQuantidade = mov === "ENTRADA"
      ? produto.quantidade + resultado.quantidade
      : produto.quantidade - resultado.quantidade;
    proporMovimentacao(linhas, produto, mov, resultado.quantidade, novaQuantidade, origemLabel, entradaOriginal);

  } else if (mov === "ESTOQUE_ESGOTADO"){
    linhas.push({ html: `Problema identificado: ESTOQUE ESGOTADO` });
    if (produto.quantidade === 0){
      mostrarInformacao(`Recomendação:${gerarRecomendacao(produto)}`,
        `${produto.nome} já está esgotado. ${gerarRecomendacao(produto)}`);
    } else {
      // Antes, o estoque era zerado automaticamente. Agora vira uma proposta.
      proporMovimentacao(linhas, produto, "ZERAR", produto.quantidade, 0, origemLabel, entradaOriginal);
    }

  } else if (mov === "ESTOQUE_CRITICO" || mov === "REPOSICAO"){
    mostrarInformacao(`Recomendação:${gerarRecomendacao(produto)}`,
      `${produto.nome}: ${gerarRecomendacao(produto)}`);

  } else if (mov === "CONSULTA"){
    const texto = `Estoque atual de ${produto.nome}: ${produto.quantidade} un (${statusLabel(statusDe(produto))})`;
    mostrarInformacao(escaparHTML(texto), texto);

  } else {
    mostrarErro("Não foi possível identificar a movimentação na frase informada.");
  }
}

/* Mostra a movimentação proposta com os botões Confirmar e Cancelar. */
function proporMovimentacao(linhas, produto, tipo, quantidade, novaQuantidade, origemLabel, entradaOriginal){
  // Guarda as linhas da análise para reaproveitar no recibo final.
  const linhasAnalise = linhas.slice();

  linhas.push({ html: `MOVIMENTAÇÃO PROPOSTA`, cls: 'r-title' });
  linhas.push({ html: `Produto: ${escaparHTML(produto.nome)}` });
  linhas.push({ html: DESCRICAO_MOVIMENTACAO[tipo](quantidade) });
  linhas.push({ html: `Estoque: ${produto.quantidade} → ${novaQuantidade} (previsto)` });
  linhas.push({ html: `⚠ Confira os dados. O estoque só será alterado depois que você confirmar.`, cls: 'r-aviso' });
  printReceipt(linhas);

  movimentacaoPendente = {
    produtoId: produto.id,
    produtoNome: produto.nome,
    tipo, quantidade, origemLabel, entradaOriginal, linhasAnalise,
  };

  const acoes = document.createElement('div');
  acoes.className = 'r-actions';
  acoes.innerHTML = `
    <button type="button" class="r-btn confirmar" id="btn-confirmar">Confirmar</button>
    <button type="button" class="r-btn cancelar" id="btn-cancelar">Cancelar</button>
  `;
  receipt.appendChild(acoes);
  document.getElementById('btn-confirmar').addEventListener('click', confirmarMovimentacao);
  document.getElementById('btn-cancelar').addEventListener('click', cancelarMovimentacao);

  flashProduto(produto.id);
}

/* O usuário clicou em "Confirmar": agora sim o estoque muda. */
function confirmarMovimentacao(){
  const pendente = movimentacaoPendente;
  if (!pendente) return;
  movimentacaoPendente = null;

  const linhas = pendente.linhasAnalise.slice();
  const resposta = aplicarMovimentacao(pendente.produtoId, pendente.tipo, pendente.quantidade);

  if (!resposta.ok){
    linhas.push({ html: `[ERRO] ${escaparHTML(resposta.erro)}` });
    printReceipt(linhas);
    registrarHistorico(pendente.origemLabel, pendente.entradaOriginal, resposta.erro, "erro");
    return;
  }

  const produto = resposta.produto;
  linhas.push({ html: `RESULTADO`, cls: 'r-title' });
  linhas.push({ html: `Estoque anterior: ${resposta.anterior}` });
  linhas.push({ html: DESCRICAO_MOVIMENTACAO[pendente.tipo](pendente.quantidade) });
  linhas.push({ html: `Novo estoque: ${produto.quantidade}` });
  linhas.push({ html: linhaStatus(produto) });
  if (pendente.tipo === "ZERAR") linhas.push({ html: `Recomendação:${gerarRecomendacao(produto)}` });
  linhas.push({ html: `✔ Movimentação confirmada pelo usuário.`, cls: 'r-ok' });
  printReceipt(linhas);

  atualizarTelaEstoque(produto.id);
  registrarHistorico(pendente.origemLabel, pendente.entradaOriginal,
    `${produto.nome}: ${resposta.anterior} → ${produto.quantidade} un`, "confirmado");
}

/* O usuário clicou em "Cancelar": nada muda no estoque. */
function cancelarMovimentacao(){
  const pendente = movimentacaoPendente;
  if (!pendente) return;
  movimentacaoPendente = null;

  const linhas = pendente.linhasAnalise.slice();
  linhas.push({ html: `MOVIMENTAÇÃO CANCELADA`, cls: 'r-title' });
  linhas.push({ html: `Nenhuma alteração foi feita no estoque.`, cls: 'r-empty' });
  printReceipt(linhas);
  registrarHistorico(pendente.origemLabel, pendente.entradaOriginal,
    `Cancelada pelo usuário (${pendente.produtoNome})`, "cancelado");
}

/* Uma nova entrada foi processada antes de confirmar a anterior. */
function descartarPendente(){
  if (!movimentacaoPendente) return;
  registrarHistorico(movimentacaoPendente.origemLabel, movimentacaoPendente.entradaOriginal,
    `Descartada sem confirmação (${movimentacaoPendente.produtoNome})`, "cancelado");
  movimentacaoPendente = null;
}

/* ---- Tabs ---- */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach(p => p.style.display = 'none');
    document.getElementById('panel-' + btn.dataset.tab).style.display = 'block';
  });
});

/* ---- Chips de exemplo ---- */
document.querySelectorAll('.example-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.getElementById('texto-input').value = chip.dataset.fill;
  });
});

/* =======================================================
   IA DE TEXTO (Groq) — fluxo na tela
   ======================================================= */
const botaoProcessar = document.getElementById('btn-processar');

// Desativa o botão enquanto a IA responde (evita cliques repetidos).
function definirBotaoOcupado(ocupado){
  botaoProcessar.disabled = ocupado;
  botaoProcessar.classList.toggle('ocupado', ocupado);
  botaoProcessar.querySelector('.rotulo').textContent = ocupado ? "Consultando IA…" : "Processar com IA";
}

function mostrarCarregando(origemLabel, mensagem){
  printReceipt([
    { html: `${origemLabel} — PROCESSANDO`, cls: 'r-title' },
    { html: mensagem, cls: 'r-carregando' },
  ]);
}

// Falha na IA: explica o problema em linguagem simples. Nada é inventado.
// "servico" indica qual etapa falhou (ex.: "TRANSCRIÇÃO" no fluxo de áudio).
function mostrarErroIA(origemLabel, entrada, erro, servico = "IA"){
  const mensagem = mensagemErroIA(erro);
  printReceipt([
    { html: `${origemLabel} — FALHA NA ${servico}`, cls: 'r-title' },
    { html: `[ERRO] ${mensagem}` },
    { html: `Nenhuma alteração foi feita no estoque.`, cls: 'r-empty' },
  ]);
  registrarHistorico(origemLabel, entrada, `Falha na IA: ${mensagem}`, "erro");
}

// A IA identificou que o pedido não tem relação com o estoque.
function mostrarRecusa(origemLabel, entrada, motivo){
  printReceipt([
    { html: `${origemLabel} — FORA DO ESCOPO`, cls: 'r-title' },
    { html: `Entrada analisada: “${escaparHTML(entrada)}”` },
    { html: `A IA recusou o pedido: ${escaparHTML(motivo)}` },
    { html: `O StockAI só interpreta movimentações e consultas de estoque dos produtos cadastrados.`, cls: 'r-empty' },
  ]);
  registrarHistorico(origemLabel, entrada, `Recusado: ${motivo}`, "recusado");
}

// Alternativa SEM IA, sempre por escolha explícita do usuário e com rótulo claro.
function oferecerRegrasLocais(texto){
  const acoes = document.createElement('div');
  acoes.className = 'r-actions';
  acoes.innerHTML = `<button type="button" class="r-btn cancelar" id="btn-regras">Usar regras locais (sem IA)</button>`;
  receipt.appendChild(acoes);
  document.getElementById('btn-regras').addEventListener('click', () => {
    aplicarResultado(interpretarComRegrasLocais(texto), "TEXTO", texto);
  });
}

async function processarEntradaDeTexto(texto){
  if (!temChave("groq")){
    printReceipt([
      { html: 'TEXTO — IA NÃO CONFIGURADA', cls: 'r-title' },
      { html: 'A interpretação por IA precisa da chave do Groq (painel “00 Chaves de API”).' },
      { html: 'Sem a chave, você pode usar as regras locais da Sprint 1, que só entendem frases simples sobre camisetas, calças, moletons e polos.', cls: 'r-empty' },
    ]);
    oferecerRegrasLocais(texto);
    return;
  }

  descartarPendente();
  mostrarCarregando("TEXTO", "Enviando a frase ao Groq para interpretação…");
  definirBotaoOcupado(true);
  try {
    const resultado = await interpretarFraseComIA(texto);
    registrarValidacaoChave("groq", true);
    if (resultado.foraDoEscopo){
      mostrarRecusa("TEXTO", texto, resultado.motivoRecusa);
    } else {
      aplicarResultado(resultado, "TEXTO", texto);
    }
  } catch (erro){
    // Detalhe técnico só no console (F12), nunca com a chave
    console.warn("StockAI · IA de texto:", erro.codigo || erro.name, erro.detalheTecnico || erro.message);
    if (erro.codigo === "chave_invalida") registrarValidacaoChave("groq", false);
    mostrarErroIA("TEXTO", texto, erro);
    oferecerRegrasLocais(texto);
  } finally {
    definirBotaoOcupado(false);
  }
}

/* =======================================================
   IA DE ÁUDIO (Whisper) + IA DE TEXTO — duas IAs em sequência
   ======================================================= */
async function processarEntradaDeAudio(){
  if (!audioSelecionado){
    printReceipt([
      { html: 'Nenhum áudio informado', cls: 'r-title' },
      { html: 'Grave pelo microfone ou escolha um arquivo de áudio.', cls: 'r-empty' },
    ]);
    return;
  }
  if (!temChave("groq")){
    printReceipt([
      { html: 'ÁUDIO — IA NÃO CONFIGURADA', cls: 'r-title' },
      { html: 'A transcrição de voz precisa da chave do Groq (painel “00 Chaves de API”).' },
      { html: 'Não há alternativa sem IA para áudio: o StockAI não transcreve fala sozinho.', cls: 'r-empty' },
    ]);
    return;
  }

  descartarPendente();
  definirBotaoOcupado(true);
  let transcricao = "";
  try {
    // 1ª IA: voz → texto
    mostrarCarregando("ÁUDIO", "Enviando o áudio ao Groq (Whisper) para transcrição…");
    transcricao = await transcreverAudio(audioSelecionado.blob, audioSelecionado.nome);
    registrarValidacaoChave("groq", true);
    if (transcricao.length > LIMITE_TEXTO) throw new ErroIA("audio_longo");

    // Privacidade: se a pessoa falou um CPF, telefone etc., removemos ANTES da 2ª IA.
    const protecao = protegerDadosSensiveis(transcricao);
    transcricao = protecao.textoSeguro;
    const avisoPrivacidade = protecao.encontrados.length
      ? `Dados pessoais removidos da transcrição antes de enviar à IA de texto: ${protecao.encontrados.join(", ")}.`
      : "";

    // 2ª IA: texto → movimentação
    mostrarCarregando("ÁUDIO", `Transcrição: “${escaparHTML(transcricao)}”<br>Interpretando com a IA de texto…`);
    const resultado = await interpretarFraseComIA(transcricao);
    resultado.transcricao = transcricao;
    resultado.avisoPrivacidade = avisoPrivacidade;
    if (resultado.foraDoEscopo){
      mostrarRecusa("ÁUDIO", transcricao, resultado.motivoRecusa);
    } else {
      aplicarResultado(resultado, "ÁUDIO", transcricao);
    }
  } catch (erro){
    console.warn("StockAI · IA de áudio:", erro.codigo || erro.name, erro.detalheTecnico || erro.message);
    if (erro.codigo === "chave_invalida") registrarValidacaoChave("groq", false);
    // Diz em qual das duas IAs o problema aconteceu
    const etapa = transcricao ? "IA DE TEXTO" : "TRANSCRIÇÃO";
    const entrada = transcricao || `[áudio: ${audioSelecionado.nome}]`;
    mostrarErroIA("ÁUDIO", entrada, erro, etapa);
  } finally {
    definirBotaoOcupado(false);
  }
}

/* =======================================================
   IA DE IMAGEM (Gemini) — fluxo na tela
   ======================================================= */
const ACOES_IMAGEM = {
  IDENTIFICAR: "só identificar",
  ENTRADA: "registrar entrada",
  SAIDA: "registrar saída",
};

async function processarEntradaDeImagem(){
  if (!imagemSelecionada){
    printReceipt([
      { html: 'Nenhuma foto informada', cls: 'r-title' },
      { html: 'Escolha uma foto do produto.', cls: 'r-empty' },
    ]);
    return;
  }

  const acao = document.getElementById('imagem-acao').value;
  const quantidadeDigitada = document.getElementById('imagem-quantidade').value.trim();
  if (quantidadeDigitada && (!quantidadeValida(quantidadeDigitada) || Number(quantidadeDigitada) < 1)){
    printReceipt([
      { html: 'Quantidade inválida', cls: 'r-title' },
      { html: `Informe um número inteiro entre 1 e ${LIMITE_QUANTIDADE}, ou deixe em branco para a IA contar.`, cls: 'r-empty' },
    ]);
    return;
  }

  if (!temChave("gemini")){
    printReceipt([
      { html: 'IMAGEM — IA NÃO CONFIGURADA', cls: 'r-title' },
      { html: 'A análise de fotos precisa da chave do Google Gemini (painel “00 Chaves de API”).' },
      { html: 'Não há alternativa sem IA para imagens: o StockAI não reconhece fotos sozinho.', cls: 'r-empty' },
    ]);
    return;
  }

  const entrada = `[foto: ${imagemSelecionada.nome}] ${ACOES_IMAGEM[acao]}`;
  descartarPendente();
  definirBotaoOcupado(true);
  try {
    mostrarCarregando("IMAGEM", "Enviando a foto ao Google Gemini para análise…");
    const analise = await analisarImagemComIA(imagemSelecionada);
    registrarValidacaoChave("gemini", true);

    if (analise.foraDoEscopo){
      mostrarRecusa("IMAGEM", entrada, analise.motivoRecusa);
    } else if (acao === "IDENTIFICAR" || !analise.produto){
      mostrarIdentificacao(analise, acao, entrada);
    } else {
      // Entrada ou saída de um produto reconhecido: vira proposta (com confirmação)
      const quantidade = quantidadeDigitada ? Number(quantidadeDigitada) : analise.quantidadeVisivel;
      aplicarResultado({
        motor: "ia-imagem",
        produtoId: analise.produto.id,
        produtoNome: analise.produto.nome,
        categoria: analise.produto.categoria,
        cor: analise.produto.cor,
        tamanho: analise.produto.tamanho,
        quantidade: quantidade || 0,
        quantidadeEncontrada: Boolean(quantidade),
        origemQuantidade: quantidadeDigitada ? "informada por você" : "contada na foto pela IA",
        movimentacao: acao,
        explicacao: analise.descricao,
        confiancaDeclarada: analise.confianca,
      }, "IMAGEM", entrada);
    }
  } catch (erro){
    console.warn("StockAI · IA de imagem:", erro.codigo || erro.name, erro.detalheTecnico || erro.message);
    if (erro.codigo === "chave_invalida") registrarValidacaoChave("gemini", false);
    mostrarErroIA("IMAGEM", entrada, erro, "IA DE IMAGEM");
  } finally {
    definirBotaoOcupado(false);
  }
}

/* Mostra o que a IA viu na foto. Se o produto não estiver cadastrado,
   oferece preencher o cadastro com os dados sugeridos (o usuário revisa). */
function mostrarIdentificacao(analise, acao, entrada){
  const linhas = [
    { html: `IMAGEM — ${MOTORES["ia-imagem"]}`, cls: 'r-title' },
    { html: `Descrição da IA: ${escaparHTML(analise.descricao || "(sem descrição)")}` },
  ];
  if (analise.categoria) linhas.push({ html: `Categoria: ${escaparHTML(analise.categoria)}` });
  if (analise.cor) linhas.push({ html: `Cor: ${escaparHTML(analise.cor)}` });
  linhas.push({ html: `Tamanho: ${analise.tamanho ? escaparHTML(analise.tamanho) : "(não visível na foto)"}` });
  linhas.push({ html: `Unidades visíveis: ${analise.quantidadeVisivel ?? "(não foi possível contar)"}` });
  linhas.push({ html: `Confiança declarada pela IA: ${analise.confianca}` });
  linhas.push({ html: avisoIA({ motor: "ia-imagem" }), cls: 'r-ia-aviso' });
  linhas.push({ html: '', cls: 'r-divider' });

  const produto = analise.produto;
  if (produto){
    linhas.push({ html: `PRODUTO CORRESPONDENTE`, cls: 'r-title' });
    linhas.push({ html: `${escaparHTML(produto.nome)}: ${produto.quantidade} un` });
    linhas.push({ html: linhaStatus(produto) });
    printReceipt(linhas);
    flashProduto(produto.id);
    registrarHistorico("IMAGEM", entrada, `Identificado: ${produto.nome} (confiança ${analise.confianca})`, "info");
    return;
  }

  const sugestao = [analise.categoria, analise.cor, analise.tamanho].filter(Boolean).join(" ") || "produto desconhecido";
  linhas.push({ html: `PRODUTO NÃO CADASTRADO`, cls: 'r-title' });
  linhas.push({ html: `Nenhum produto do estoque corresponde à foto com segurança.` });
  if (acao !== "IDENTIFICAR"){
    linhas.push({ html: `[ERRO] Não é possível ${ACOES_IMAGEM[acao]} de um produto que não está cadastrado.` });
  }
  printReceipt(linhas);

  const acoes = document.createElement('div');
  acoes.className = 'r-actions';
  acoes.innerHTML = `<button type="button" class="r-btn cancelar" id="btn-cadastrar-sugestao">Cadastrar com estes dados</button>`;
  receipt.appendChild(acoes);
  document.getElementById('btn-cadastrar-sugestao').addEventListener('click', () => preencherCadastroComSugestao(analise));

  registrarHistorico("IMAGEM", entrada, `Não cadastrado. Sugestão da IA: ${sugestao}`, acao === "IDENTIFICAR" ? "info" : "erro");
}

/* Abre o cadastro já preenchido com a sugestão da IA. Nada é salvo
   até o usuário revisar e clicar em "Cadastrar produto". */
function preencherCadastroComSugestao(analise){
  cadastroPanel.classList.add('open');
  document.getElementById('cad-categoria').value = analise.categoria || "";
  document.getElementById('cad-cor').value = analise.cor || "";
  document.getElementById('cad-tamanho').value = analise.tamanho || "";
  document.getElementById('cad-quantidade').value = analise.quantidadeVisivel ?? "";
  mostrarMensagemCadastro("Dados sugeridos pela IA a partir da foto. Confira (principalmente o tamanho) antes de cadastrar.", "ok");
  cadastroPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById(analise.tamanho ? 'cad-minimo' : 'cad-tamanho').focus();
}

/* =======================================================
   CONTROLE ÉTICO: ALERTA DE DADOS PESSOAIS
   Nada é enviado à IA até o usuário escolher uma opção.
   ======================================================= */
function mostrarAlertaDadosPessoais(texto, protecao){
  descartarPendente();
  printReceipt([
    { html: 'ATENÇÃO — POSSÍVEIS DADOS PESSOAIS', cls: 'r-title' },
    { html: `Encontrado na frase: ${escaparHTML(protecao.encontrados.join(", "))}.` },
    { html: 'Dados pessoais não são necessários para controlar o estoque e não devem ser enviados a serviços de IA externos. Nada foi enviado ainda.', cls: 'r-aviso' },
    { html: `Versão sem os dados: “${escaparHTML(protecao.textoSeguro)}”` },
  ]);

  const acoes = document.createElement('div');
  acoes.className = 'r-actions';
  acoes.innerHTML = `
    <button type="button" class="r-btn confirmar" id="btn-remover-dados">Remover os dados e continuar</button>
    <button type="button" class="r-btn cancelar" id="btn-cancelar-envio">Cancelar</button>
  `;
  receipt.appendChild(acoes);

  document.getElementById('btn-remover-dados').addEventListener('click', () => {
    document.getElementById('texto-input').value = protecao.textoSeguro;
    processarEntradaDeTexto(protecao.textoSeguro);
  });
  document.getElementById('btn-cancelar-envio').addEventListener('click', () => {
    printReceipt([
      { html: 'ENVIO CANCELADO', cls: 'r-title' },
      { html: 'Nada foi enviado à IA. Reescreva a frase sem dados pessoais.', cls: 'r-empty' },
    ]);
    registrarHistorico("TEXTO", texto, `Envio cancelado: possíveis dados pessoais (${protecao.encontrados.join(", ")})`, "cancelado");
  });
}

/* ---- Link "Saiba mais sobre a IA": abre o painel antes de rolar até ele ---- */
document.querySelectorAll('a[href="#sobre-ia"]').forEach(link => {
  link.addEventListener('click', () => { document.getElementById('sobre-ia').open = true; });
});

/* ---- Botão processar ---- */
botaoProcessar.addEventListener('click', async () => {
  const activeTab = document.querySelector('.tab-btn.active').dataset.tab;

  if (activeTab === 'texto'){
    const texto = document.getElementById('texto-input').value.trim();
    if (!texto){ printReceipt([{ html:'Nenhum texto informado', cls:'r-title'}, {html:'Digite uma frase sobre o estoque para processar.', cls:'r-empty'}]); return; }
    if (texto.length > LIMITE_TEXTO){ printReceipt([{ html:'Texto muito longo', cls:'r-title'}, {html:`Use no máximo ${LIMITE_TEXTO} caracteres (atual: ${texto.length}).`, cls:'r-empty'}]); return; }
    // Controle ético: procura dados pessoais ANTES de enviar qualquer coisa à IA.
    const protecao = protegerDadosSensiveis(texto);
    if (protecao.encontrados.length){
      mostrarAlertaDadosPessoais(texto, protecao);
      return;
    }
    await processarEntradaDeTexto(texto);
  }

  if (activeTab === 'audio'){
    await processarEntradaDeAudio();
  }

  if (activeTab === 'imagem'){
    await processarEntradaDeImagem();
  }

  if (activeTab === 'consulta'){
    const id = parseInt(consultaSelect.value, 10);
    const produto = produtos.find(p => p.id === id);
    if (!produto){ printReceipt([{ html:'Nenhum produto selecionado', cls:'r-title'}, {html:'Cadastre ou selecione um produto.', cls:'r-empty'}]); return; }
    printReceipt([
      { html: 'CONSULTA', cls:'r-title' },
      { html: `Produto: ${escaparHTML(produto.nome)}` },
      { html: `Quantidade: ${produto.quantidade}` },
      { html: linhaStatus(produto) },
    ]);
    flashProduto(produto.id);
    registrarHistorico("CONSULTA", produto.nome,
      `${produto.quantidade} un (${statusLabel(statusDe(produto))})`, "info");
  }
});

/* ---- Relatório inteligente ---- */
// Calcula e desenha o relatório. Retorna um resumo curto para o histórico.
function atualizarRelatorio(){
  if (produtos.length === 0){
    document.getElementById('report-grid').innerHTML = "";
    document.getElementById('critical-box').innerHTML = `<div class="c-rec">Nenhum produto cadastrado.</div>`;
    return "Nenhum produto cadastrado.";
  }

  let normal=0, baixo=0, esgotado=0;
  let critico = produtos[0];
  produtos.forEach(p => {
    const st = statusDe(p);
    if (st === 'normal') normal++;
    else if (st === 'baixo') baixo++;
    else esgotado++;
    const folgaAtual = p.quantidade - p.estoque_minimo;
    const folgaCritico = critico.quantidade - critico.estoque_minimo;
    if (folgaAtual < folgaCritico) critico = p;
  });

  document.getElementById('report-grid').innerHTML = `
    <div class="stat"><div class="n">${produtos.length}</div><div class="l">Produtos</div></div>
    <div class="stat"><div class="n">${produtos.reduce((s,p)=>s+p.quantidade,0)}</div><div class="l">Unidades</div></div>
    <div class="stat green"><div class="n">${normal}</div><div class="l">Normal</div></div>
    <div class="stat gold"><div class="n">${baixo}</div><div class="l">Estoque baixo</div></div>
    <div class="stat rust"><div class="n">${esgotado}</div><div class="l">Esgotado</div></div>
    <div class="stat"><div class="n">${Math.round((normal/produtos.length)*100)}%</div><div class="l">Saudável</div></div>
  `;

  document.getElementById('critical-box').innerHTML = `
    <div>
      <div class="c-label">Produto mais crítico</div>
      <div class="c-name">${escaparHTML(critico.nome)} — ${critico.quantidade} un</div>
    </div>
    <div class="c-rec">${gerarRecomendacao(critico)}</div>
  `;

  return `${produtos.length} produtos: ${normal} normal, ${baixo} baixo, ${esgotado} esgotado. Mais crítico: ${critico.nome}.`;
}

function atualizarRelatorioSeAberto(){
  if (reportPanel.classList.contains('open')) atualizarRelatorio();
}

document.getElementById('btn-report').addEventListener('click', () => {
  reportPanel.classList.toggle('open');
  if (!reportPanel.classList.contains('open')) return;
  const resumo = atualizarRelatorio();
  registrarHistorico("RELATÓRIO", "", resumo, "info");
});

/* ---- Análise de estoque com IA (Groq) ---- */
const ROTULOS_ACAO = {
  REPOR_URGENTE: { texto: "Repor urgente", classe: "esgotado" },  // vermelho
  REPOR:         { texto: "Repor",         classe: "baixo" },     // dourado
  MONITORAR:     { texto: "Monitorar",     classe: "saida" },     // azul
};
const areaAnalise = document.getElementById('analise-ia-resultado');
const botaoAnalise = document.getElementById('btn-analise-ia');

function renderAnaliseIA(analise){
  const hora = analise.geradaEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const itens = analise.recomendacoes.map(r => {
    const rotulo = ROTULOS_ACAO[r.acao];
    return `
      <li>
        <div class="analise-item-topo">
          <strong>${escaparHTML(r.produto.nome)}</strong>
          <span class="badge ${rotulo.classe}">${rotulo.texto.toUpperCase()}</span>
          ${r.quantidadeSugerida ? `<span class="analise-qtd">sugestão: comprar ${r.quantidadeSugerida} un</span>` : ""}
        </div>
        <div class="analise-justificativa">${escaparHTML(r.justificativa)}
          <span class="analise-atual">(atual: ${r.produto.quantidade} un · mínimo: ${r.produto.estoque_minimo})</span>
        </div>
      </li>`;
  }).join("");

  areaAnalise.innerHTML = `
    <p class="analise-resumo">${escaparHTML(analise.resumo)}</p>
    ${itens ? `<ol class="analise-lista">${itens}</ol>` : `<p class="hint">A IA não indicou nenhum produto que precise de ação.</p>`}
    ${analise.descartadas ? `<p class="hint">${analise.descartadas} sugestão(ões) da IA descartada(s) por citar produtos inexistentes ou dados inválidos.</p>` : ""}
    <p class="analise-aviso">🤖 Análise gerada por IA (${MODELO_TEXTO}) às ${hora}. São sugestões: confira antes de fazer pedidos aos fornecedores. Nenhuma alteração é feita no estoque.</p>
    <p class="analise-desatualizada" id="analise-desatualizada" hidden>⚠ O estoque mudou depois desta análise. Gere novamente para atualizar.</p>
  `;
}

function mostrarErroAnalise(mensagem){
  const p = document.createElement('p');
  p.className = "form-msg erro";
  p.textContent = `[ERRO] ${mensagem}`;
  areaAnalise.replaceChildren(p);
}

botaoAnalise.addEventListener('click', async () => {
  if (!temChave("groq")){
    mostrarErroAnalise("A análise com IA precisa da chave do Groq (painel “00 Chaves de API”).");
    return;
  }
  botaoAnalise.disabled = true;
  botaoAnalise.textContent = "Analisando…";
  areaAnalise.innerHTML = `<p class="hint">Enviando a situação do estoque ao Groq para análise…</p>`;
  try {
    const analise = await analisarEstoqueComIA();
    registrarValidacaoChave("groq", true);
    renderAnaliseIA(analise);
    registrarHistorico("RELATÓRIO", "Análise com IA",
      `${analise.recomendacoes.length} recomendação(ões). ${analise.resumo}`, "info");
  } catch (erro){
    console.warn("StockAI · análise com IA:", erro.codigo || erro.name, erro.detalheTecnico || erro.message);
    if (erro.codigo === "chave_invalida") registrarValidacaoChave("groq", false);
    const mensagem = mensagemErroIA(erro);
    mostrarErroAnalise(mensagem);
    registrarHistorico("RELATÓRIO", "Análise com IA", `Falha na IA: ${mensagem}`, "erro");
  } finally {
    botaoAnalise.disabled = false;
    botaoAnalise.textContent = "Gerar análise com IA";
  }
});

/* ---- Cadastro de produto ---- */
function mostrarMensagemCadastro(texto, tipo){
  cadastroMsg.textContent = texto;          // textContent: nunca interpreta HTML
  cadastroMsg.className = `form-msg ${tipo}`;
}

document.getElementById('btn-novo-produto').addEventListener('click', () => {
  cadastroPanel.classList.toggle('open');
  if (cadastroPanel.classList.contains('open')) document.getElementById('cad-categoria').focus();
});

formCadastro.addEventListener('submit', (evento) => {
  evento.preventDefault();  // impede o formulário de recarregar a página

  const resposta = cadastrarProduto({
    categoria: document.getElementById('cad-categoria').value,
    cor: document.getElementById('cad-cor').value,
    tamanho: document.getElementById('cad-tamanho').value,
    quantidade: document.getElementById('cad-quantidade').value,
    estoque_minimo: document.getElementById('cad-minimo').value,
  });

  if (!resposta.ok){
    mostrarMensagemCadastro(resposta.erro, "erro");
    return;
  }

  const p = resposta.produto;
  mostrarMensagemCadastro(`✔ "${p.nome}" cadastrado com ${p.quantidade} unidade(s).`, "ok");
  formCadastro.reset();
  atualizarTelaEstoque(p.id);
  registrarHistorico("CADASTRO", p.nome, `Cadastrado com ${p.quantidade} un (mínimo ${p.estoque_minimo})`, "confirmado");
});

/* ---- Restaurar produtos de exemplo ---- */
document.getElementById('btn-restaurar').addEventListener('click', () => {
  if (!confirm("Restaurar os 6 produtos de exemplo? O estoque atual e os produtos cadastrados serão substituídos.")) return;
  descartarPendente();
  restaurarExemplo();
  atualizarTelaEstoque();
  receiptInicial();
  registrarHistorico("SISTEMA", "Restaurar exemplo", "Estoque substituído pelos 6 produtos de exemplo.", "info");
});

renderProdutos();
