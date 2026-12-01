/* ============================================================
   StockAI — config.js
   Responsabilidade: guardar as chaves de API digitadas pelo
   usuário e controlar o painel "00 Chaves de API".

   REGRAS DE SEGURANÇA
   - As chaves ficam SOMENTE na variável "chavesAPI", na memória
     da página. Ao recarregar ou fechar a aba, elas somem.
   - NÃO são salvas no localStorage, NÃO vão para o histórico e
     NÃO devem aparecer em mensagens de erro nem no console.
   - Limitação de um site que roda só no navegador: a chave viaja
     do computador do usuário direto para o provedor de IA. Quem
     usa a página consegue vê-la nas ferramentas do desenvolvedor
     (F12). Por isso só devem ser usadas chaves de TESTE, com limite.
   ============================================================ */

// Única variável que guarda as chaves. Nenhum outro lugar deve copiá-las.
const chavesAPI = {
  groq: "",    // usada para texto (Llama) e áudio (Whisper)
  gemini: "",  // usada para imagem (Gemini)
};

// Formato esperado de cada chave. Serve apenas para avisar sobre
// erros de digitação; a validação real acontece quando o provedor
// responde (a partir da Etapa 2).
const FORMATO_CHAVES = {
  groq:   { prefixo: "gsk_", tamanhoMinimo: 30 },
  gemini: { prefixo: "AIza", tamanhoMinimo: 30 },
};

function definirChave(provedor, valor){
  chavesAPI[provedor] = String(valor).trim();
}

function temChave(provedor){
  return chavesAPI[provedor].length > 0;
}

function obterChave(provedor){
  return chavesAPI[provedor];
}

function apagarChaves(){
  chavesAPI.groq = "";
  chavesAPI.gemini = "";
}

// Diz como a chave está, sem nunca mostrar a chave em si.
function situacaoDaChave(provedor){
  const chave = chavesAPI[provedor];
  const formato = FORMATO_CHAVES[provedor];
  if (!chave) return { classe: "vazia", texto: "Não configurada" };
  if (!chave.startsWith(formato.prefixo) || chave.length < formato.tamanhoMinimo){
    return { classe: "alerta", texto: "Formato incomum — confira a chave" };
  }
  return { classe: "ok", texto: "Informada" };
}

/* =======================================================
   PAINEL NA TELA
   ======================================================= */
const PROVEDORES = ["groq", "gemini"];

function atualizarStatusChaves(){
  PROVEDORES.forEach(provedor => {
    const situacao = situacaoDaChave(provedor);
    const etiqueta = document.getElementById(`status-${provedor}`);
    etiqueta.className = `key-status ${situacao.classe}`;
    etiqueta.textContent = situacao.texto;
  });
  const configuradas = PROVEDORES.filter(temChave).length;
  document.getElementById('config-resumo').textContent = `${configuradas} de ${PROVEDORES.length} configuradas`;
}

// Sempre que o usuário digita, a chave é atualizada na memória.
PROVEDORES.forEach(provedor => {
  document.getElementById(`chave-${provedor}`).addEventListener('input', (evento) => {
    definirChave(provedor, evento.target.value);
    atualizarStatusChaves();
  });
});

// Botões "Mostrar/Ocultar": trocam o tipo do campo entre password e text.
document.querySelectorAll('.key-toggle').forEach(botao => {
  botao.addEventListener('click', () => {
    const campo = document.getElementById(botao.dataset.alvo);
    const estaOculto = campo.type === "password";
    campo.type = estaOculto ? "text" : "password";
    botao.textContent = estaOculto ? "Ocultar" : "Mostrar";
  });
});

document.getElementById('btn-apagar-chaves').addEventListener('click', () => {
  apagarChaves();
  PROVEDORES.forEach(provedor => { document.getElementById(`chave-${provedor}`).value = ""; });
  atualizarStatusChaves();
});

atualizarStatusChaves();
