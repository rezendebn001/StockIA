/* ============================================================
   StockAI — gravador.js
   Responsabilidade: aba "Áudio" — gravar pelo microfone OU
   escolher um arquivo, e mostrar a prévia para o usuário ouvir.

   Usa duas APIs do próprio navegador (não são IA):
   - getUserMedia: pede permissão e acessa o microfone;
   - MediaRecorder: grava o som em um arquivo (Blob).
   O áudio escolhido fica em "audioSelecionado", só na memória.
   ============================================================ */

const LIMITE_GRAVACAO_SEGUNDOS = 30;

// Áudio pronto para ser processado: { blob, nome, origem } ou null.
let audioSelecionado = null;

let gravador = null;          // o MediaRecorder em uso
let fluxoMicrofone = null;    // a conexão com o microfone
let partesGravadas = [];      // pedaços do áudio entregues pelo MediaRecorder
let inicioGravacao = 0;
let temporizadorGravacao = null;
let urlPrevia = null;

const botaoGravar = document.getElementById('btn-gravar');
const botaoParar = document.getElementById('btn-parar');
const tempoGravacao = document.getElementById('audio-tempo');
const campoArquivoAudio = document.getElementById('audio-arquivo');
const previaAudio = document.getElementById('audio-previa');
const statusAudio = document.getElementById('audio-status');

function mostrarStatusAudio(texto, tipo){
  statusAudio.textContent = texto;  // textContent: nunca interpreta HTML
  statusAudio.className = `audio-status ${tipo || ""}`;
}

function formatarTempo(segundos){
  const s = Math.floor(segundos);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function limparAudioSelecionado(){
  audioSelecionado = null;
  if (urlPrevia) URL.revokeObjectURL(urlPrevia);  // libera a memória da prévia anterior
  urlPrevia = null;
  previaAudio.removeAttribute('src');
  previaAudio.hidden = true;
}

function definirAudioSelecionado(blob, nome, origem){
  limparAudioSelecionado();
  audioSelecionado = { blob, nome, origem };
  urlPrevia = URL.createObjectURL(blob);
  previaAudio.src = urlPrevia;
  previaAudio.hidden = false;
  const tamanhoKB = Math.max(1, Math.round(blob.size / 1024));
  mostrarStatusAudio(`✔ Áudio pronto (${origem}, ${tamanhoKB} KB). Ouça a prévia e clique em “Processar com IA”.`, "ok");
}

// Extensão do arquivo de acordo com o formato que o navegador gravou.
function extensaoDoFormato(tipo){
  if (tipo.includes("webm")) return "webm";
  if (tipo.includes("ogg")) return "ogg";
  if (tipo.includes("mp4") || tipo.includes("aac")) return "mp4";  // Safari/iPhone
  if (tipo.includes("mpeg")) return "mp3";
  if (tipo.includes("wav")) return "wav";
  return "webm";
}

/* ---- Gravação pelo microfone ---- */
async function iniciarGravacao(){
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined"){
    mostrarStatusAudio("Este navegador não permite gravar áudio. Envie um arquivo de áudio.", "erro");
    return;
  }

  try {
    fluxoMicrofone = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (erro){
    const mensagens = {
      NotAllowedError: "Permissão do microfone negada. Libere o microfone nas configurações do navegador ou envie um arquivo.",
      SecurityError: "Permissão do microfone negada. Libere o microfone nas configurações do navegador ou envie um arquivo.",
      NotFoundError: "Nenhum microfone foi encontrado neste computador. Envie um arquivo de áudio.",
      NotReadableError: "O microfone está sendo usado por outro programa. Feche-o e tente de novo.",
    };
    mostrarStatusAudio(mensagens[erro.name] || "Não foi possível acessar o microfone. Envie um arquivo de áudio.", "erro");
    return;
  }

  limparAudioSelecionado();
  campoArquivoAudio.value = "";
  partesGravadas = [];
  gravador = new MediaRecorder(fluxoMicrofone);
  gravador.addEventListener('dataavailable', evento => {
    if (evento.data.size > 0) partesGravadas.push(evento.data);
  });
  gravador.addEventListener('stop', finalizarGravacao);
  gravador.start();

  inicioGravacao = Date.now();
  botaoGravar.disabled = true;
  botaoParar.disabled = false;
  botaoGravar.classList.add('gravando');
  mostrarStatusAudio("● Gravando… fale a movimentação e clique em “Parar”.", "gravando");

  temporizadorGravacao = setInterval(() => {
    const segundos = (Date.now() - inicioGravacao) / 1000;
    tempoGravacao.textContent = `${formatarTempo(segundos)} / ${formatarTempo(LIMITE_GRAVACAO_SEGUNDOS)}`;
    if (segundos >= LIMITE_GRAVACAO_SEGUNDOS) pararGravacao();  // para sozinho no limite
  }, 250);
}

function pararGravacao(){
  if (gravador && gravador.state === "recording") gravador.stop();
}

function finalizarGravacao(){
  clearInterval(temporizadorGravacao);
  fluxoMicrofone.getTracks().forEach(trilha => trilha.stop());  // desliga o microfone
  botaoGravar.disabled = false;
  botaoParar.disabled = true;
  botaoGravar.classList.remove('gravando');

  const duracao = (Date.now() - inicioGravacao) / 1000;
  const tipo = gravador.mimeType || "audio/webm";
  const blob = new Blob(partesGravadas, { type: tipo });

  if (duracao < 1 || blob.size === 0){
    mostrarStatusAudio("A gravação ficou curta demais. Grave novamente.", "erro");
    return;
  }
  definirAudioSelecionado(blob, `gravacao.${extensaoDoFormato(tipo)}`, "gravação");
}

/* ---- Envio de arquivo ---- */
campoArquivoAudio.addEventListener('change', () => {
  const arquivo = campoArquivoAudio.files[0];
  if (!arquivo){ limparAudioSelecionado(); mostrarStatusAudio("", ""); return; }
  const erro = validarArquivoAudio(arquivo);
  if (erro){
    limparAudioSelecionado();
    campoArquivoAudio.value = "";
    mostrarStatusAudio(erro, "erro");
    return;
  }
  definirAudioSelecionado(arquivo, arquivo.name, "arquivo");
});

// Alguns navegadores embutidos (ex.: o navegador interno do VS Code) gravam, mas não
// conseguem tocar a prévia. O áudio continua válido; só avisamos o usuário.
previaAudio.addEventListener('error', () => {
  if (!audioSelecionado) return;
  mostrarStatusAudio("✔ Áudio pronto. A prévia não pode ser tocada neste navegador, mas o áudio será enviado normalmente. Para ouvir, use o Edge ou o Chrome.", "ok");
});

botaoGravar.addEventListener('click', iniciarGravacao);
botaoParar.addEventListener('click', pararGravacao);
