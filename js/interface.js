/* ============================================================
   StockAI — interface.js
   Responsabilidade: desenhar a tela (etiquetas, recibo,
   relatório) e responder aos cliques do usuário.
   Usa funções de dados.js e regras-locais.js, por isso é
   carregado por último no index.html.
   ============================================================ */

/* =======================================================
   INTERFACE
   ======================================================= */
const receipt = document.getElementById('receipt');
const tagGrid = document.getElementById('tag-grid');
const rackCount = document.getElementById('rack-count');
const consultaSelect = document.getElementById('consulta-select');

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

function renderProdutos(){
  tagGrid.innerHTML = "";
  produtos.forEach(p => {
    const st = statusDe(p);
    const el = document.createElement('div');
    el.className = "product-tag";
    el.dataset.id = p.id;
    el.innerHTML = `
      <p class="p-name">${p.nome}</p>
      <p class="p-meta">${p.categoria} · ${p.cor} · ${p.tamanho}</p>
      <div class="p-qty-row">
        <span class="p-qty">${p.quantidade}<span style="font-size:10px;color:var(--ink-soft);font-weight:400"> un</span></span>
        <span class="p-status ${st}">${statusLabel(st)}</span>
      </div>
    `;
    tagGrid.appendChild(el);
  });
  rackCount.textContent = `${produtos.length} produtos · ${produtos.reduce((s,p)=>s+p.quantidade,0)} unidades`;
  consultaSelect.innerHTML = produtos.map(p => `<option value="${p.id}">${p.nome}</option>`).join("");
}

function flashProduto(id){
  const el = tagGrid.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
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

function aplicarResultado(resultado, origemLabel){
  const linhas = [
    { html: `${origemLabel} — PROCESSAMENTO IA`, cls: 'r-title' },
  ];

  const produto = buscarProduto(resultado);

  if (resultado.produtoNome) linhas.push({ html: `Produto: ${resultado.produtoNome}` });
  else linhas.push({ html: `Produto: (não identificado)` });
  if (resultado.quantidadeEncontrada) linhas.push({ html: `Quantidade: ${resultado.quantidade}` });
  linhas.push({ html: `Movimentação: <span class="badge ${badgeClassMov(resultado.movimentacao)}">${resultado.movimentacao}</span>` });
  if (resultado.categoria) linhas.push({ html: `Categoria: ${resultado.categoria}` });
  if (resultado.cor) linhas.push({ html: `Cor: ${resultado.cor}` });
  if (resultado.tamanho) linhas.push({ html: `Tamanho: ${resultado.tamanho}` });
  linhas.push({ html: `Sentimento: <span class="badge ${badgeClassSent(resultado.sentimento)}">${resultado.sentimento}</span>` });
  linhas.push({ html: `Prioridade: ${resultado.prioridade}` });
  linhas.push({ html: `Confiança: ${resultado.confianca}%` });
  linhas.push({ html: '', cls: 'r-divider' });

  if (!produto){
    linhas.push({ html: `[ERRO] Produto não encontrado no estoque cadastrado.` });
    printReceipt(linhas);
    return;
  }

  const anterior = produto.quantidade;

  if (resultado.movimentacao === "ENTRADA"){
    if (!resultado.quantidadeEncontrada){
      linhas.push({ html: `[ERRO] Não foi possível identificar a quantidade.` });
    } else {
      produto.quantidade += resultado.quantidade;
      linhas.push({ html: `RESULTADO`, cls: 'r-title' });
      linhas.push({ html: `Estoque anterior: ${anterior}` });
      linhas.push({ html: `Entrada: +${resultado.quantidade}` });
      linhas.push({ html: `Novo estoque: ${produto.quantidade}` });
      linhas.push({ html: `Status: <span class="badge ${badgeClassStatus(statusDe(produto))}">${statusLabel(statusDe(produto)).toUpperCase()}</span>` });
    }
  } else if (resultado.movimentacao === "SAIDA"){
    if (!resultado.quantidadeEncontrada){
      linhas.push({ html: `[ERRO] Não foi possível identificar a quantidade.` });
    } else if (resultado.quantidade > produto.quantidade){
      linhas.push({ html: `[ERRO] Estoque insuficiente para realizar a saída.` });
    } else {
      produto.quantidade -= resultado.quantidade;
      linhas.push({ html: `RESULTADO`, cls: 'r-title' });
      linhas.push({ html: `Estoque anterior: ${anterior}` });
      linhas.push({ html: `Saída: -${resultado.quantidade}` });
      linhas.push({ html: `Novo estoque: ${produto.quantidade}` });
      linhas.push({ html: `Status: <span class="badge ${badgeClassStatus(statusDe(produto))}">${statusLabel(statusDe(produto)).toUpperCase()}</span>` });
    }
  } else if (resultado.movimentacao === "ESTOQUE_ESGOTADO"){
    produto.quantidade = 0;
    linhas.push({ html: `Problema identificado: ESTOQUE ESGOTADO` });
    linhas.push({ html: `Recomendação da IA: ${gerarRecomendacao(produto)}` });
  } else if (resultado.movimentacao === "ESTOQUE_CRITICO" || resultado.movimentacao === "REPOSICAO"){
    linhas.push({ html: `Recomendação da IA: ${gerarRecomendacao(produto)}` });
  } else if (resultado.movimentacao === "CONSULTA"){
    linhas.push({ html: `Estoque atual de ${produto.nome}: ${produto.quantidade} un (${statusLabel(statusDe(produto))})` });
  } else {
    linhas.push({ html: `[ERRO] Não foi possível identificar a movimentação na frase informada.` });
  }

  printReceipt(linhas);
  renderProdutos();
  flashProduto(produto.id);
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
    const resultado = processarTextoIA(texto);
    aplicarResultado(resultado, "TEXTO");
  }

  if (activeTab === 'audio'){
    const caminho = document.getElementById('audio-caminho').value.trim();
    let transcricao = document.getElementById('audio-transcricao').value.trim();
    if (!caminho){ printReceipt([{ html:'Nenhum arquivo informado', cls:'r-title'}, {html:'Informe o caminho do áudio.', cls:'r-empty'}]); return; }
    if (!transcricao) transcricao = "Chegaram 15 camisetas pretas tamanho M.";
    const resultado = processarTextoIA(transcricao);
    resultado.confianca = 91;
    aplicarResultado(resultado, "ÁUDIO");
  }

  if (activeTab === 'imagem'){
    const caminho = document.getElementById('imagem-caminho').value.trim();
    if (!caminho){ printReceipt([{ html:'Nenhum arquivo informado', cls:'r-title'}, {html:'Informe o caminho da imagem.', cls:'r-empty'}]); return; }
    const resultado = analisarImagemIA();
    aplicarResultado(resultado, "IMAGEM");
  }

  if (activeTab === 'consulta'){
    const id = parseInt(consultaSelect.value, 10);
    const produto = produtos.find(p => p.id === id);
    printReceipt([
      { html: 'CONSULTA', cls:'r-title' },
      { html: `Produto: ${produto.nome}` },
      { html: `Quantidade: ${produto.quantidade}` },
      { html: `Status: <span class="badge ${badgeClassStatus(statusDe(produto))}">${statusLabel(statusDe(produto)).toUpperCase()}</span>` },
    ]);
  }
});

/* ---- Relatório inteligente ---- */
document.getElementById('btn-report').addEventListener('click', () => {
  const panel = document.getElementById('report-panel');
  panel.classList.toggle('open');
  if (!panel.classList.contains('open')) return;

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
      <div class="c-name">${critico.nome} — ${critico.quantidade} un</div>
    </div>
    <div class="c-rec">${gerarRecomendacao(critico)}</div>
  `;
});

renderProdutos();
