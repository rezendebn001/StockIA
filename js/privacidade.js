/* ============================================================
   StockAI — privacidade.js
   Responsabilidade: encontrar DADOS PESSOAIS em textos (CPF, CNPJ,
   e-mail, telefone, cartão) e trocá-los por marcadores como
   "[CPF removido]".

   Para que serve:
   - avisar o usuário ANTES de enviar uma frase à IA;
   - limpar a transcrição do áudio antes de mandá-la à IA de texto;
   - impedir que dados pessoais sejam gravados no histórico.

   Dados pessoais não são necessários para controlar estoque, então
   não devem ir para provedores externos (princípio da LGPD de usar
   só os dados necessários). A detecção usa padrões (expressões
   regulares): pode deixar passar casos incomuns ou marcar números
   que não são dados pessoais — por isso o usuário sempre decide.
   ============================================================ */

/* Algoritmo de Luhn: verificação usada por números de cartão.
   Evita confundir qualquer sequência longa de números com um cartão. */
function passaNoLuhn(trecho){
  const digitos = trecho.replace(/\D/g, "");
  if (digitos.length < 13 || digitos.length > 19) return false;
  let soma = 0;
  for (let i = 0; i < digitos.length; i++){
    let n = Number(digitos[digitos.length - 1 - i]);
    if (i % 2 === 1){ n *= 2; if (n > 9) n -= 9; }
    soma += n;
  }
  return soma % 10 === 0;
}

// A ORDEM importa: os padrões mais específicos vêm primeiro.
const PADROES_SENSIVEIS = [
  { tipo: "cartão",   regex: /\b(?:\d[ -]?){12,18}\d\b/g, validar: passaNoLuhn },
  { tipo: "CNPJ",     regex: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g },
  { tipo: "CPF",      regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g },
  { tipo: "e-mail",   regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { tipo: "telefone", regex: /(?:\+?55\s?)?(?:\(\d{2}\)\s?|\b\d{2}\s)?\b9?\d{4}-\d{4}\b|\(\d{2}\)\s?9?\d{8}\b/g },
  { tipo: "documento ou telefone", regex: /\b\d{10,11}\b/g },  // CPF ou celular sem pontuação
];

/* Procura dados pessoais e devolve:
   { textoSeguro: texto com os dados trocados por marcadores,
     encontrados: lista dos tipos encontrados, ex.: ["CPF", "e-mail"] } */
function protegerDadosSensiveis(texto){
  let textoSeguro = String(texto || "");
  const encontrados = [];
  PADROES_SENSIVEIS.forEach(({ tipo, regex, validar }) => {
    textoSeguro = textoSeguro.replace(regex, trecho => {
      if (validar && !validar(trecho)) return trecho;  // não passou na verificação: mantém
      if (!encontrados.includes(tipo)) encontrados.push(tipo);
      return `[${tipo} removido]`;
    });
  });
  return { textoSeguro, encontrados };
}
