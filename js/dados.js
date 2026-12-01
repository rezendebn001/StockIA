/* ============================================================
   StockAI — dados.js
   Responsabilidade: guardar a lista de produtos, calcular o
   status de cada um, cadastrar produtos e aplicar movimentações
   JÁ CONFIRMADAS pelo usuário. O estoque é salvo no navegador
   (localStorage) para não se perder ao recarregar a página.
   ============================================================ */

/* =======================================================
   MODELO DE DADOS (equivalente à struct Produto em C)
   ======================================================= */
// Produtos de exemplo: usados na primeira vez que o sistema é aberto
// e quando o usuário clica em "Restaurar exemplo".
const PRODUTOS_EXEMPLO = [
  { id:1, nome:"Camiseta Preta M", categoria:"Camiseta", tamanho:"M", cor:"Preta", quantidade:5, estoque_minimo:10 },
  { id:2, nome:"Camiseta Branca P", categoria:"Camiseta", tamanho:"P", cor:"Branca", quantidade:0, estoque_minimo:8 },
  { id:3, nome:"Camiseta Azul G", categoria:"Camiseta", tamanho:"G", cor:"Azul", quantidade:22, estoque_minimo:10 },
  { id:4, nome:"Calça Jeans 42", categoria:"Calça", tamanho:"42", cor:"Azul", quantidade:12, estoque_minimo:5 },
  { id:5, nome:"Moletom Navy M", categoria:"Moletom", tamanho:"M", cor:"Navy", quantidade:3, estoque_minimo:6 },
  { id:6, nome:"Polo Branca M", categoria:"Polo", tamanho:"M", cor:"Branca", quantidade:18, estoque_minimo:8 },
];

const CHAVE_ESTOQUE = "stockai_produtos";  // nome usado no localStorage
const LIMITE_QUANTIDADE = 100000;          // limite de segurança para quantidades

// Lista de produtos em uso: carrega do navegador ou, se não houver nada salvo, usa o exemplo.
let produtos = carregarProdutos();

function statusDe(p){
  if (p.quantidade === 0) return "esgotado";
  if (p.quantidade <= p.estoque_minimo) return "baixo";
  return "normal";
}
function statusLabel(s){
  return { normal:"Normal", baixo:"Estoque baixo", esgotado:"Esgotado" }[s];
}

/* =======================================================
   SALVAR E CARREGAR (localStorage)
   ======================================================= */
function copiarExemplo(){
  // { ...p } cria uma CÓPIA de cada produto, para não alterar a lista de exemplo original
  return PRODUTOS_EXEMPLO.map(p => ({ ...p }));
}

// Confere se um produto lido do navegador tem o formato esperado.
function produtoValido(p){
  return p !== null && typeof p === "object"
    && typeof p.id === "number" && typeof p.nome === "string"
    && Number.isInteger(p.quantidade) && p.quantidade >= 0
    && Number.isInteger(p.estoque_minimo) && p.estoque_minimo >= 0;
}

function carregarProdutos(){
  const salvos = lerDoNavegador(CHAVE_ESTOQUE, null);
  if (Array.isArray(salvos) && salvos.length > 0 && salvos.every(produtoValido)) return salvos;
  return copiarExemplo();  // nada salvo ou dados corrompidos
}

function salvarProdutos(){
  salvarNoNavegador(CHAVE_ESTOQUE, produtos);
}

function restaurarExemplo(){
  produtos = copiarExemplo();
  salvarProdutos();
}

/* =======================================================
   CADASTRO DE PRODUTO
   Retorna { ok:true, produto } ou { ok:false, erro:"mensagem" }.
   ======================================================= */
// Letras (com acento), números, espaço e hífen; de 1 a 30 caracteres.
const PADRAO_TEXTO_PRODUTO = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 \-]{1,30}$/;

function capitalizar(texto){
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function limparEspacos(texto){
  return String(texto || "").trim().replace(/\s+/g, " ");  // tira espaços repetidos
}

function quantidadeValida(valorDigitado){
  const numero = Number(valorDigitado);
  return String(valorDigitado).trim() !== "" && Number.isInteger(numero)
    && numero >= 0 && numero <= LIMITE_QUANTIDADE;
}

function cadastrarProduto(dados){
  const categoria = capitalizar(limparEspacos(dados.categoria));
  const cor = capitalizar(limparEspacos(dados.cor));
  const tamanho = limparEspacos(dados.tamanho).toUpperCase();

  if (!categoria || !cor || !tamanho){
    return { ok:false, erro:"Preencha categoria, cor e tamanho." };
  }
  const campos = [["Categoria", categoria], ["Cor", cor], ["Tamanho", tamanho]];
  for (const [rotulo, valor] of campos){
    if (!PADRAO_TEXTO_PRODUTO.test(valor)){
      return { ok:false, erro:`${rotulo}: use apenas letras, números, espaços e hífen (até 30 caracteres).` };
    }
  }
  if (!quantidadeValida(dados.quantidade)){
    return { ok:false, erro:`Quantidade inicial deve ser um número inteiro entre 0 e ${LIMITE_QUANTIDADE}.` };
  }
  if (!quantidadeValida(dados.estoque_minimo)){
    return { ok:false, erro:`Estoque mínimo deve ser um número inteiro entre 0 e ${LIMITE_QUANTIDADE}.` };
  }

  const nome = `${categoria} ${cor} ${tamanho}`;
  const jaExiste = produtos.some(p => p.nome.toLowerCase() === nome.toLowerCase());
  if (jaExiste) return { ok:false, erro:`Já existe um produto chamado "${nome}".` };

  // Novo id = maior id atual + 1
  const novoId = produtos.reduce((maior, p) => Math.max(maior, p.id), 0) + 1;
  const produto = {
    id: novoId, nome, categoria, tamanho, cor,
    quantidade: Number(dados.quantidade),
    estoque_minimo: Number(dados.estoque_minimo),
  };
  produtos.push(produto);
  salvarProdutos();
  return { ok:true, produto };
}

/* =======================================================
   MOVIMENTAÇÕES
   Só deve ser chamada DEPOIS que o usuário clicar em "Confirmar".
   tipo: "ENTRADA", "SAIDA" ou "ZERAR"
   Retorna { ok:true, produto, anterior } ou { ok:false, erro }.
   ======================================================= */
function aplicarMovimentacao(produtoId, tipo, quantidade){
  const produto = produtos.find(p => p.id === produtoId);
  if (!produto) return { ok:false, erro:"Produto não encontrado no estoque." };

  const anterior = produto.quantidade;

  if (tipo === "ENTRADA"){
    if (produto.quantidade + quantidade > LIMITE_QUANTIDADE){
      return { ok:false, erro:`A quantidade final passaria do limite de ${LIMITE_QUANTIDADE} unidades.` };
    }
    produto.quantidade += quantidade;
  } else if (tipo === "SAIDA"){
    // Confere de novo: o estoque pode ter mudado entre a análise e a confirmação
    if (quantidade > produto.quantidade) return { ok:false, erro:"Estoque insuficiente para realizar a saída." };
    produto.quantidade -= quantidade;
  } else if (tipo === "ZERAR"){
    produto.quantidade = 0;
  } else {
    return { ok:false, erro:"Tipo de movimentação desconhecido." };
  }

  salvarProdutos();
  return { ok:true, produto, anterior };
}
