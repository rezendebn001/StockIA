/* ============================================================
   StockAI — ia-relatorio.js
   ANÁLISE DE ESTOQUE COM IA (usa o mesmo serviço de texto: Groq)

   O QUE FAZ: lê a situação atual do estoque e sugere prioridades
   de reposição, com quantidade sugerida e justificativa.
   Por usar o mesmo modelo de texto, NÃO conta como uma quarta
   modalidade de IA — é mais um uso da IA de texto.

   DADOS ENVIADOS AO GROQ: nome, quantidade, estoque mínimo e
   status de cada produto. Aqui as quantidades SÃO necessárias
   (sem elas não há análise), por isso a análise só roda quando o
   usuário clica no botão, com aviso na tela.
   DADOS RECEBIDOS: um resumo e uma lista de recomendações.
   As recomendações NUNCA alteram o estoque: são só sugestões.
   ============================================================ */

const ACOES_RECOMENDADAS = ["REPOR_URGENTE", "REPOR", "MONITORAR"];
const LIMITE_RECOMENDACOES = 6;

const PROMPT_RELATORIO = `Você é o analista de estoque do StockAI, um sistema de controle de estoque de uma pequena loja de roupas.

TAREFA: analisar a situação ATUAL do estoque (lista fornecida) e indicar prioridades de reposição.

REGRAS:
- Use somente os produtos da lista. Nunca invente produtos nem ids.
- Os campos "status" (ESGOTADO, BAIXO ou NORMAL) e "falta_para_sair_do_minimo" já foram calculados pelo sistema: confie neles.
- "resumo": 2 ou 3 frases, em português, sobre a saúde geral do estoque.
- "recomendacoes": no máximo ${LIMITE_RECOMENDACOES} itens, do mais urgente para o menos urgente, somente para produtos que exigem atenção. Cada item tem:
  "produto_id"; "acao" (REPOR_URGENTE, REPOR ou MONITORAR); "quantidade_sugerida" (inteiro a comprar, ou null para MONITORAR); "justificativa" (uma frase curta).
- Quantidades realistas: no mínimo o suficiente para sair do estoque mínimo, com folga moderada.
- Fale apenas de estoque. Não dê conselhos financeiros, jurídicos ou sobre pessoas.

Responda SOMENTE com um objeto JSON, exatamente neste formato:
{"resumo": "...", "recomendacoes": [{"produto_id": 2, "acao": "REPOR_URGENTE", "quantidade_sugerida": 12, "justificativa": "..."}]}`;

/* Monta os dados do estoque, chama a IA e valida a resposta. */
async function analisarEstoqueComIA(){
  if (produtos.length === 0) throw new ErroIA("requisicao_invalida", "estoque vazio");

  const estoque = produtos.map(p => ({
    id: p.id,
    nome: p.nome,
    quantidade: p.quantidade,
    estoque_minimo: p.estoque_minimo,
    status: statusDe(p).toUpperCase(),
    // Quanto falta para o produto deixar de estar "baixo" (calculado aqui, não pela IA)
    falta_para_sair_do_minimo: statusDe(p) === "normal" ? 0 : p.estoque_minimo - p.quantidade + 1,
  }));

  const respostaJSON = await chamarGroqJSON(PROMPT_RELATORIO, { estoque }, 3000);
  return validarAnaliseEstoque(respostaJSON);
}

/* Confere a resposta: produtos precisam existir, ações e quantidades
   precisam ser válidas. Itens inválidos são descartados (e contados). */
function validarAnaliseEstoque(json){
  if (json === null || typeof json !== "object" || typeof json.resumo !== "string" || !Array.isArray(json.recomendacoes)){
    throw new ErroIA("resposta_invalida", "campos resumo/recomendacoes ausentes");
  }
  const resumo = json.resumo.trim().slice(0, 600);
  if (!resumo) throw new ErroIA("resposta_vazia");

  const recomendacoes = [];
  const produtosJaCitados = new Set();
  let descartadas = 0;

  json.recomendacoes.slice(0, LIMITE_RECOMENDACOES).forEach(item => {
    const produto = produtos.find(p => p.id === Number(item?.produto_id));
    if (!produto || produtosJaCitados.has(produto.id) || !ACOES_RECOMENDADAS.includes(item.acao)){
      descartadas++;
      return;
    }
    produtosJaCitados.add(produto.id);
    const quantidade = Number(item.quantidade_sugerida);
    recomendacoes.push({
      produto,
      acao: item.acao,
      quantidadeSugerida: Number.isInteger(quantidade) && quantidade >= 1 && quantidade <= LIMITE_QUANTIDADE ? quantidade : null,
      justificativa: typeof item.justificativa === "string" ? item.justificativa.trim().slice(0, 300) : "",
    });
  });

  descartadas += Math.max(0, json.recomendacoes.length - LIMITE_RECOMENDACOES);
  return { resumo, recomendacoes, descartadas, geradaEm: new Date() };
}
