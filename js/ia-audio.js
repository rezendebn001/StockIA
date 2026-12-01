/* ============================================================
   StockAI — ia-audio.js
   SERVIÇO DE IA 2 de 3: RECONHECIMENTO DE VOZ (áudio → texto)
   Provedor: Groq   ·   Modelo: whisper-large-v3-turbo

   O QUE FAZ: transforma a fala gravada ("chegaram dez camisetas
   pretas M") em texto. Depois, o texto segue para a IA de texto
   (ia-texto.js), que identifica a movimentação.

   DADOS ENVIADOS AO GROQ: o arquivo de áudio e uma dica de
   vocabulário com os nomes dos produtos (melhora o reconhecimento).
   DADOS RECEBIDOS: o texto transcrito.
   O StockAI NÃO guarda o áudio: ele existe só na memória da página.
   ============================================================ */

const GROQ_URL_TRANSCRICAO = "https://api.groq.com/openai/v1/audio/transcriptions";

// Modelo em produção no Groq (dez/2026). Mais rápido que o whisper-large-v3.
const MODELO_AUDIO = "whisper-large-v3-turbo";

// Formatos aceitos pelo Groq e tamanho máximo do plano gratuito.
const EXTENSOES_AUDIO = ["flac", "mp3", "mp4", "mpeg", "mpga", "m4a", "ogg", "wav", "webm"];
const TAMANHO_MAXIMO_AUDIO = 25 * 1024 * 1024;  // 25 MB

/* Confere o arquivo ANTES de enviar (economiza chamadas e dá
   mensagens mais claras). Retorna o texto do erro ou null se ok. */
function validarArquivoAudio(arquivo){
  if (!arquivo) return "Nenhum arquivo selecionado.";
  const extensao = (arquivo.name.split(".").pop() || "").toLowerCase();
  if (!EXTENSOES_AUDIO.includes(extensao)){
    return "Formato de áudio não suportado. Use MP3, WAV, M4A, OGG, WEBM, FLAC ou MP4.";
  }
  if (arquivo.size === 0) return "O arquivo de áudio está vazio.";
  if (arquivo.size > TAMANHO_MAXIMO_AUDIO) return "O arquivo é maior que 25 MB. Envie um áudio mais curto.";
  return null;
}

/* Envia o áudio ao Whisper e devolve o texto transcrito. */
async function transcreverAudio(audio, nomeArquivo){
  if (!temChave("groq")) throw new ErroIA("sem_chave");

  // Dica de vocabulário: ajuda o Whisper a escrever os nomes dos produtos corretamente.
  const vocabulario = ("Movimentação de estoque de loja de roupas. Produtos: " +
    produtos.map(p => p.nome).join(", ")).slice(0, 500);

  // Áudio é enviado como formulário (multipart/form-data), não como JSON.
  const formulario = new FormData();
  formulario.append("file", audio, nomeArquivo);
  formulario.append("model", MODELO_AUDIO);
  formulario.append("language", "pt");          // português: melhora a precisão
  formulario.append("response_format", "json");
  formulario.append("temperature", "0");        // 0 = transcrição mais literal
  formulario.append("prompt", vocabulario);

  const dados = await requisicaoIA(GROQ_URL_TRANSCRICAO, {
    method: "POST",
    // Não definimos "Content-Type": o navegador monta sozinho o cabeçalho do formulário.
    headers: { "Authorization": `Bearer ${obterChave("groq")}` },
    body: formulario,
  });

  const texto = typeof dados?.text === "string" ? dados.text.trim() : "";
  if (!texto) throw new ErroIA("audio_sem_fala");
  return texto;
}
