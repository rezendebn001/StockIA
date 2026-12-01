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
// Desde 28/05/2026 o Google AI Studio gera chaves no formato novo "AQ."
// (as antigas "AIza" deixaram de ser aceitas pela API em set/2026).
const FORMATO_CHAVES = {
  groq:   { prefixos: ["gsk_"], tamanhoMinimo: 30 },
  gemini: { prefixos: ["AQ.", "AIza"], tamanhoMinimo: 30 },
};

// Resultado do último uso real de cada chave:
// null = ainda não testada · true = aceita pelo provedor · false = recusada
const validacaoChaves = { groq: null, gemini: null };

// Chaves de API só usam letras sem acento, números, "_", "-" e ".".
const CARACTERES_VALIDOS_CHAVE = /^[A-Za-z0-9_.\-]+$/;

function definirChave(provedor, valor){
  // Remove espaços, quebras de linha e caracteres invisíveis que costumam vir junto ao copiar e colar.
  chavesAPI[provedor] = String(valor).replace(/[\s​-‍﻿]/g, "");
  validacaoChaves[provedor] = null;  // chave nova: ainda não foi testada
}

// Chamada pelas integrações depois de falar com o provedor.
function registrarValidacaoChave(provedor, foiAceita){
  if (!temChave(provedor)) return;
  validacaoChaves[provedor] = foiAceita;
  atualizarStatusChaves();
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
  validacaoChaves.groq = null;
  validacaoChaves.gemini = null;
}

// Diz como a chave está, sem nunca mostrar a chave em si.
function situacaoDaChave(provedor){
  const chave = chavesAPI[provedor];
  const formato = FORMATO_CHAVES[provedor];
  if (!chave) return { classe: "vazia", texto: "Não configurada" };
  if (!CARACTERES_VALIDOS_CHAVE.test(chave)){
    return { classe: "erro", texto: "Contém caracteres inválidos (ex.: “…” ou acentos) — copie a chave novamente" };
  }
  if (validacaoChaves[provedor] === false) return { classe: "erro", texto: "Recusada pelo provedor" };
  if (validacaoChaves[provedor] === true) return { classe: "ok", texto: "Funcionando" };
  const prefixoConhecido = formato.prefixos.some(prefixo => chave.startsWith(prefixo));
  if (!prefixoConhecido || chave.length < formato.tamanhoMinimo){
    // É só um alerta: provedores mudam o formato das chaves. A chave será testada mesmo assim.
    return { classe: "alerta", texto: "Formato diferente do comum — será testada no primeiro uso" };
  }
  return { classe: "ok", texto: "Informada (será testada no primeiro uso)" };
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
