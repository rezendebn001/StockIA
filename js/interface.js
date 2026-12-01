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
    { html: `${origemLabel} — PROCESSAMENTO IA`, cls: 'r-title' },
  ];

  const produto = buscarProduto(resultado);

  if (resultado.produtoNome) linhas.push({ html: `Produto: ${escaparHTML(resultado.produtoNome)}` });
  else linhas.push({ html: `Produto: (não identificado)` });
  if (resultado.quantidadeEncontrada) linhas.push({ html: `Quantidade: ${resultado.quantidade}` });
  linhas.push({ html: `Movimentação: <span class="badge ${badgeClassMov(resultado.movimentacao)}">${resultado.movimentacao}</span>` });
  if (resultado.categoria) linhas.push({ html: `Categoria: ${escaparHTML(resultado.categoria)}` });
  if (resultado.cor) linhas.push({ html: `Cor: ${escaparHTML(resultado.cor)}` });
  if (resultado.tamanho) linhas.push({ html: `Tamanho: ${escaparHTML(resultado.tamanho)}` });
  linhas.push({ html: `Sentimento: <span class="badge ${badgeClassSent(resultado.sentimento)}">${resultado.sentimento}</span>` });
  linhas.push({ html: `Prioridade: ${resultado.prioridade}` });
  linhas.push({ html: `Confiança: ${resultado.confianca}%` });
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

  if (!produto) return mostrarErro("Produto não encontrado no estoque cadastrado.");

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
      mostrarInformacao(`Recomendação da IA: ${gerarRecomendacao(produto)}`,
        `${produto.nome} já está esgotado. ${gerarRecomendacao(produto)}`);
    } else {
      // Antes, o estoque era zerado automaticamente. Agora vira uma proposta.
      proporMovimentacao(linhas, produto, "ZERAR", produto.quantidade, 0, origemLabel, entradaOriginal);
    }

  } else if (mov === "ESTOQUE_CRITICO" || mov === "REPOSICAO"){
    mostrarInformacao(`Recomendação da IA: ${gerarRecomendacao(produto)}`,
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
  if (pendente.tipo === "ZERAR") linhas.push({ html: `Recomendação da IA: ${gerarRecomendacao(produto)}` });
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

/* ---- Botão processar ---- */
document.getElementById('btn-processar').addEventListener('click', () => {
  const activeTab = document.querySelector('.tab-btn.active').dataset.tab;

  if (activeTab === 'texto'){
    const texto = document.getElementById('texto-input').value.trim();
    if (!texto){ printReceipt([{ html:'Nenhum texto informado', cls:'r-title'}, {html:'Digite uma frase sobre o estoque para processar.', cls:'r-empty'}]); return; }
    if (texto.length > LIMITE_TEXTO){ printReceipt([{ html:'Texto muito longo', cls:'r-title'}, {html:`Use no máximo ${LIMITE_TEXTO} caracteres (atual: ${texto.length}).`, cls:'r-empty'}]); return; }
    const resultado = processarTextoIA(texto);
    aplicarResultado(resultado, "TEXTO", texto);
  }

  if (activeTab === 'audio'){
    const caminho = document.getElementById('audio-caminho').value.trim();
    let transcricao = document.getElementById('audio-transcricao').value.trim();
    if (!caminho){ printReceipt([{ html:'Nenhum arquivo informado', cls:'r-title'}, {html:'Informe o caminho do áudio.', cls:'r-empty'}]); return; }
    if (!transcricao) transcricao = "Chegaram 15 camisetas pretas tamanho M.";
    const resultado = processarTextoIA(transcricao);
    resultado.confianca = 91;
    aplicarResultado(resultado, "ÁUDIO", transcricao);
  }

  if (activeTab === 'imagem'){
    const caminho = document.getElementById('imagem-caminho').value.trim();
    if (!caminho){ printReceipt([{ html:'Nenhum arquivo informado', cls:'r-title'}, {html:'Informe o caminho da imagem.', cls:'r-empty'}]); return; }
    const resultado = analisarImagemIA();
    aplicarResultado(resultado, "IMAGEM", caminho);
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
