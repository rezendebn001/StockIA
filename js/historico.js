/* ============================================================
   StockAI — historico.js
   Responsabilidade: registrar e mostrar o histórico das
   interações (entradas processadas, confirmações, cancelamentos,
   erros, consultas, cadastros e relatórios).

   O histórico é salvo no navegador (localStorage), então continua
   lá depois de recarregar a página. Ele NUNCA guarda chaves de API.
   ============================================================ */

const CHAVE_HISTORICO = "stockai_historico";  // nome usado no localStorage
const LIMITE_HISTORICO = 50;                  // guarda só as 50 interações mais recentes

// Como cada situação aparece na tela: texto da etiqueta e cor (classe CSS).
const SITUACOES = {
  confirmado: { texto: "Confirmado", classe: "entrada" },  // verde
  cancelado:  { texto: "Cancelado",  classe: "indef" },    // cinza
  erro:       { texto: "Erro",       classe: "esgotado" }, // vermelho
  recusado:   { texto: "Recusado",   classe: "baixo" },    // dourado: pedido fora do escopo
  info:       { texto: "Info",       classe: "saida" },    // azul
};

let historico = lerDoNavegador(CHAVE_HISTORICO, []);
if (!Array.isArray(historico)) historico = [];  // proteção contra dados corrompidos

/* Registra uma interação.
   origem:    "TEXTO", "ÁUDIO", "IMAGEM", "CONSULTA", "CADASTRO", "RELATÓRIO" ou "SISTEMA"
   entrada:   o que o usuário informou (frase, arquivo, produto...)
   resultado: o que aconteceu, em uma frase curta
   situacao:  "confirmado", "cancelado", "erro", "recusado" ou "info"
   ATENÇÃO: nunca passe chaves de API nestes campos.
   Dados pessoais (CPF, e-mail, telefone...) são mascarados antes de salvar. */
function registrarHistorico(origem, entrada, resultado, situacao){
  historico.unshift({                          // unshift = coloca no INÍCIO da lista
    data: new Date().toISOString(),
    origem: origem,
    entrada: protegerDadosSensiveis(entrada).textoSeguro.slice(0, 300),
    resultado: protegerDadosSensiveis(resultado).textoSeguro.slice(0, 300),
    situacao: SITUACOES[situacao] ? situacao : "info",
  });
  if (historico.length > LIMITE_HISTORICO) historico.length = LIMITE_HISTORICO;
  salvarNoNavegador(CHAVE_HISTORICO, historico);
  renderHistorico();
}

function limparHistorico(){
  historico = [];
  salvarNoNavegador(CHAVE_HISTORICO, historico);
  renderHistorico();
}

function renderHistorico(){
  const lista = document.getElementById('historico-lista');
  if (historico.length === 0){
    lista.innerHTML = `<li class="h-vazio">Nenhuma interação registrada ainda.</li>`;
    return;
  }
  // escaparHTML: entrada e resultado podem conter texto digitado pelo usuário
  lista.innerHTML = historico.map(item => {
    const situacao = SITUACOES[item.situacao] || SITUACOES.info;
    return `
      <li class="h-item">
        <div class="h-top">
          <span class="h-origem">${escaparHTML(item.origem)}</span>
          <span class="badge ${situacao.classe}">${situacao.texto.toUpperCase()}</span>
          <span class="h-data">${formatarDataHora(item.data)}</span>
        </div>
        ${item.entrada ? `<div class="h-entrada">“${escaparHTML(item.entrada)}”</div>` : ""}
        <div class="h-resultado">${escaparHTML(item.resultado)}</div>
      </li>`;
  }).join("");
}

document.getElementById('btn-limpar-historico').addEventListener('click', () => {
  if (historico.length === 0) return;
  if (confirm("Apagar todo o histórico de interações? Esta ação não pode ser desfeita.")) limparHistorico();
});

renderHistorico();
