/* ============================================================
   StockAI — regras-locais.js
   Responsabilidade: interpretar frases usando REGRAS FIXAS
   (palavras-chave), herdadas da Sprint 1.
   Atenção: isto NÃO é inteligência artificial de verdade.
   Na Sprint 3 estas regras serão o "modo sem IA" (offline).
   ============================================================ */

/* =======================================================
   MOTOR DE IA SIMULADO (equivalente a ia.c)
   Nenhuma IA generativa real é usada — apenas regras locais
   de palavras-chave, iguais em espírito ao projeto em C.
   ======================================================= */
function paraMinusculas(t){ return t.toLowerCase(); }

function extrairEntidades(texto){
  const lower = paraMinusculas(texto);
  const r = { categoria:"", cor:"", tamanho:"", quantidade:0, quantidadeEncontrada:false, produtoNome:"" };

  if (lower.includes("camiseta")) r.categoria = "Camiseta";
  else if (lower.includes("calça") || lower.includes("calca")) r.categoria = "Calça";
  else if (lower.includes("moletom")) r.categoria = "Moletom";
  else if (lower.includes("polo")) r.categoria = "Polo";

  if (lower.includes("preta") || lower.includes("preto")) r.cor = "Preta";
  else if (lower.includes("branca") || lower.includes("branco")) r.cor = "Branca";
  else if (lower.includes("navy")) r.cor = "Navy";
  else if (lower.includes("azul")) r.cor = "Azul";

  const tokens = texto.split(/[\s.,;!?]+/).filter(Boolean);
  for (const tok of tokens){
    if (tok.length === 1 && /^[PMGpmg]$/.test(tok)) r.tamanho = tok.toUpperCase();
    else if (/^\d{2}$/.test(tok) && r.categoria === "Calça") r.tamanho = tok;
  }

  const numMatch = texto.match(/\d+/);
  if (numMatch){
    const numStr = numMatch[0];
    const ehTamanhoCalca = numStr.length === 2 && r.categoria === "Calça" && r.tamanho === numStr;
    if (!ehTamanhoCalca){
      r.quantidade = parseInt(numStr, 10);
      r.quantidadeEncontrada = true;
    }
  }

  r.produtoNome = [r.categoria, r.cor, r.tamanho].filter(Boolean).join(" ");
  return r;
}

function classificarTexto(lower){
  if (/(acabou|acabaram|sem estoque|esgotou|esgotaram)/.test(lower)) return "ESTOQUE_ESGOTADO";
  if (/(poucas unidades|estoque baixo|quase acabando|últimas unidades|ultimas unidades)/.test(lower)) return "ESTOQUE_CRITICO";
  if (/(repor|reposição|reposicao|repõe|repoe)/.test(lower)) return "REPOSICAO";
  if (/(quanto|quantos|consulta)/.test(lower)) return "CONSULTA";
  if (/(chegaram|chegou|recebemos|entrada|recebido)/.test(lower)) return "ENTRADA";
  if (/(saíram|sairam|saiu|vendemos|vendeu|vendidas|retiramos)/.test(lower)) return "SAIDA";
  return "INDEFINIDO";
}

function analisarSentimento(lower){
  const positivas = ["ótimo","otimo","excelente","vendeu muito","boa notícia","boa noticia","sucesso","ótima","otima"];
  const negativas = ["acabou","acabaram","problema","difícil","dificil","urgente","preocupante","infelizmente","crítico","critico"];
  let pos = 0, neg = 0;
  positivas.forEach(p => { if (lower.includes(p)) pos++; });
  negativas.forEach(n => { if (lower.includes(n)) neg++; });
  if (neg > pos) return { sentimento:"NEGATIVO", prioridade:"ALTA" };
  if (pos > neg) return { sentimento:"POSITIVO", prioridade:"BAIXA" };
  return { sentimento:"NEUTRO", prioridade:"MEDIA" };
}

// Antes chamada "processarTextoIA". Renomeada na Sprint 3 porque NÃO usa IA:
// é a alternativa sem IA, usada quando não há chave ou quando o usuário escolhe.
function interpretarComRegrasLocais(texto){
  const lower = paraMinusculas(texto);
  const entidades = extrairEntidades(texto);
  const movimentacao = classificarTexto(lower);
  const { sentimento, prioridade } = analisarSentimento(lower);

  let confianca = 80;
  if (entidades.categoria) confianca += 6;
  if (entidades.quantidadeEncontrada) confianca += 6;
  if (movimentacao !== "INDEFINIDO") confianca += 4;
  confianca = Math.min(confianca, 99);

  // motor: identifica quem gerou o resultado ("regras" = sem IA)
  return { motor:"regras", ...entidades, movimentacao, sentimento, prioridade, confianca };
}

function analisarImagemIA(){
  // Simulação fixa para fins de demonstração acadêmica.
  // Será substituída pela IA de imagem (Gemini) na Etapa 4.
  return {
    motor:"simulado",
    categoria:"Camiseta", cor:"Preta", tamanho:"M", produtoNome:"Camiseta Preta M",
    quantidade:15, quantidadeEncontrada:true, movimentacao:"ENTRADA",
    sentimento:"NEUTRO", prioridade:"MEDIA", confianca:94
  };
}

function gerarRecomendacao(p){
  if (p.quantidade === 0) return "Realizar reposição imediatamente.";
  if (p.quantidade <= p.estoque_minimo) return "Considerar reposição deste produto.";
  return "Estoque em nível adequado.";
}

function buscarProduto(entidades){
  let p = produtos.find(p => p.nome.toLowerCase() === (entidades.produtoNome||"").toLowerCase());
  if (p) return p;
  return produtos.find(p =>
    (!entidades.categoria || p.categoria === entidades.categoria) &&
    (!entidades.cor || p.cor === entidades.cor) &&
    (!entidades.tamanho || p.tamanho === entidades.tamanho)
  );
}
