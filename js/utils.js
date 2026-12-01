/* ============================================================
   StockAI — utils.js
   Responsabilidade: pequenas funções auxiliares usadas por
   vários arquivos (segurança do HTML, datas e armazenamento).
   É carregado PRIMEIRO no index.html.
   ============================================================ */

/* ---- Segurança: escapar HTML ----
   Converte < > & " ' em códigos seguros. Assim, se alguém cadastrar
   um produto chamado "<script>...", ele aparece como TEXTO na tela,
   em vez de ser executado como código (ataque conhecido como XSS).
   Use sempre que um texto vindo do usuário ou de uma IA for colocado
   dentro de innerHTML. */
function escaparHTML(texto){
  return String(texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---- Datas ----
   Converte uma data salva (formato ISO, ex: "2026-11-30T22:15:00Z")
   para o padrão brasileiro: "30/11/2026, 22:15". */
function formatarDataHora(dataISO){
  return new Date(dataISO).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/* ---- Armazenamento no navegador (localStorage) ----
   O localStorage guarda textos que continuam lá mesmo depois de
   recarregar a página. Ele pode falhar (modo anônimo, espaço cheio,
   bloqueio do navegador), por isso usamos try/catch: se der erro,
   o sistema continua funcionando, apenas sem salvar. */
function lerDoNavegador(chave, valorPadrao){
  try {
    const textoSalvo = localStorage.getItem(chave);
    return textoSalvo ? JSON.parse(textoSalvo) : valorPadrao;
  } catch (erro){
    console.warn(`StockAI: não foi possível ler "${chave}" do navegador.`);
    return valorPadrao;
  }
}

function salvarNoNavegador(chave, valor){
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch (erro){
    console.warn(`StockAI: não foi possível salvar "${chave}" no navegador.`);
    return false;
  }
}
