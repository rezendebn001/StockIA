/* ============================================================
   StockAI — imagem.js
   Responsabilidade: aba "Imagem" — escolher a foto, prepará-la
   (reduzir e remover metadados) e mostrar a prévia.
   A prévia mostra exatamente a imagem que será enviada à IA.
   ============================================================ */

// Foto pronta para envio: { base64, mimeType, dataURL, largura, altura, nome } ou null.
let imagemSelecionada = null;

const campoArquivoImagem = document.getElementById('imagem-arquivo');
const previaImagem = document.getElementById('imagem-previa');
const statusImagem = document.getElementById('imagem-status');

function mostrarStatusImagem(texto, tipo){
  statusImagem.textContent = texto;  // textContent: nunca interpreta HTML
  statusImagem.className = `audio-status ${tipo || ""}`;
}

function limparImagemSelecionada(){
  imagemSelecionada = null;
  previaImagem.removeAttribute('src');
  previaImagem.hidden = true;
}

campoArquivoImagem.addEventListener('change', async () => {
  const arquivo = campoArquivoImagem.files[0];
  limparImagemSelecionada();
  if (!arquivo){ mostrarStatusImagem("", ""); return; }

  const erro = validarArquivoImagem(arquivo);
  if (erro){
    campoArquivoImagem.value = "";
    mostrarStatusImagem(erro, "erro");
    return;
  }

  mostrarStatusImagem("Preparando a foto…", "");
  try {
    const preparada = await prepararImagem(arquivo);
    imagemSelecionada = { ...preparada, nome: arquivo.name };
    previaImagem.src = preparada.dataURL;
    previaImagem.hidden = false;
    mostrarStatusImagem(`✔ Foto pronta (${preparada.largura}×${preparada.altura} px, sem metadados). Escolha o que fazer e clique em “Processar com IA”.`, "ok");
  } catch (erroPreparo){
    campoArquivoImagem.value = "";
    mostrarStatusImagem("Não foi possível abrir a imagem. O arquivo pode estar corrompido.", "erro");
  }
});
