/* ============================================================
   StockAI — ia-comum.js
   Responsabilidade: código compartilhado pelas três integrações
   de IA (texto, áudio e imagem):
   - fazer a chamada HTTP ao provedor com limite de tempo;
   - transformar erros técnicos (HTTP 401, 429, 500...) em
     mensagens simples para o usuário.

   Nenhuma mensagem de erro ou log contém a chave de API.
   ============================================================ */

const TEMPO_LIMITE_MS = 30000;  // 30 segundos: depois disso, desistimos da chamada

/* Erro próprio do StockAI. O "codigo" diz QUAL problema aconteceu;
   o "detalheTecnico" vai só para o console (F12), para quem desenvolve. */
class ErroIA extends Error {
  constructor(codigo, detalheTecnico){
    super(codigo);
    this.codigo = codigo;
    this.detalheTecnico = detalheTecnico || "";
  }
}

// Mensagens mostradas ao usuário — linguagem simples, sem termos técnicos.
const MENSAGENS_ERRO_IA = {
  sem_chave:            "Esta função usa IA e precisa de uma chave de API. Informe a chave no painel “00 Chaves de API”.",
  chave_invalida:       "O provedor recusou a chave de API. Confira se ela foi copiada corretamente ou crie uma nova.",
  chave_malformada:     "A chave de API contém caracteres inválidos (como “…” ou acentos). Copie a chave novamente usando o botão de copiar do site do provedor.",
  limite:               "O limite de uso do plano gratuito foi atingido. Aguarde um minuto e tente novamente.",
  sem_conexao:          "Não foi possível conectar ao serviço de IA. Verifique sua internet e tente novamente.",
  tempo_esgotado:       "O serviço de IA demorou demais para responder. Tente novamente.",
  servico_indisponivel: "O serviço de IA está temporariamente fora do ar. Tente novamente em alguns minutos.",
  modelo_indisponivel:  "O modelo de IA configurado não está disponível no provedor. É preciso atualizar o sistema.",
  requisicao_invalida:  "O provedor não aceitou o pedido. Tente novamente com outra entrada.",
  resposta_vazia:       "A IA não retornou nenhuma resposta. Tente novamente.",
  resposta_invalida:    "A IA respondeu em um formato inesperado. Tente reformular a entrada.",
  audio_sem_fala:       "Não foi possível reconhecer fala no áudio. Grave novamente, falando perto do microfone.",
  audio_longo:          "A transcrição ficou longa demais. Envie um áudio curto, com uma movimentação por vez.",
  imagem_invalida:      "Não foi possível abrir a imagem. O arquivo pode estar corrompido.",
  conteudo_bloqueado:   "O provedor bloqueou a análise desta imagem por política de segurança. Use uma foto apenas do produto.",
  desconhecido:         "Ocorreu um erro inesperado ao usar a IA. Tente novamente.",
};

function mensagemErroIA(erro){
  return MENSAGENS_ERRO_IA[erro && erro.codigo] || MENSAGENS_ERRO_IA.desconhecido;
}

/* Faz a chamada ao provedor e devolve o JSON da resposta.
   Se algo der errado, lança um ErroIA com o código adequado. */
async function requisicaoIA(url, opcoes){
  // AbortController permite cancelar o fetch se passar do tempo limite
  const controle = new AbortController();
  const temporizador = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);

  let resposta;
  try {
    resposta = await fetch(url, { ...opcoes, signal: controle.signal });
  } catch (erro){
    // O fetch só "falha" assim quando nem chegou resposta: sem internet, bloqueio ou tempo esgotado
    if (erro.name === "AbortError") throw new ErroIA("tempo_esgotado");
    // O navegador se recusa a MONTAR o pedido quando a chave tem caracteres proibidos
    // em cabeçalhos HTTP (ex.: "…" ou quebra de linha). Não é falta de internet.
    if (/ISO-8859-1|Invalid value|headers/i.test(erro.message)) throw new ErroIA("chave_malformada", erro.message);
    throw new ErroIA("sem_conexao", erro.message);
  } finally {
    clearTimeout(temporizador);
  }

  if (resposta.ok){
    try {
      return await resposta.json();
    } catch (erro){
      throw new ErroIA("resposta_invalida", "o corpo da resposta não é JSON");
    }
  }

  // Resposta de erro: tenta ler o motivo informado pelo provedor
  let motivo = "";
  try {
    const corpo = await resposta.json();
    const erroDoCorpo = Array.isArray(corpo) ? corpo[0]?.error : corpo.error;
    // Cada provedor usa campos diferentes (Groq: code/message; Gemini: status/message), então juntamos todos
    motivo = [erroDoCorpo?.code, erroDoCorpo?.status, erroDoCorpo?.message].filter(Boolean).join(" ");
  } catch (erro){ /* corpo vazio ou não-JSON: seguimos só com o status */ }

  const status = resposta.status;
  const detalhe = `HTTP ${status} ${motivo}`.trim();

  if (status === 401 || status === 403 || /api.?key/i.test(motivo)) throw new ErroIA("chave_invalida", detalhe);
  if (status === 429) throw new ErroIA("limite", detalhe);
  if (status === 404 || /model_(decommissioned|not_found)/i.test(motivo)) throw new ErroIA("modelo_indisponivel", detalhe);
  if (status === 400 || status === 413 || status === 422) throw new ErroIA("requisicao_invalida", detalhe);
  if (status >= 500) throw new ErroIA("servico_indisponivel", detalhe);
  throw new ErroIA("desconhecido", detalhe);
}
