/* ============================================================
   StockAI — dados.js
   Responsabilidade: guardar a lista de produtos e calcular o
   status de cada um (normal / baixo / esgotado).
   ============================================================ */

/* =======================================================
   MODELO DE DADOS (equivalente à struct Produto em C)
   ======================================================= */
let produtos = [
  { id:1, nome:"Camiseta Preta M", categoria:"Camiseta", tamanho:"M", cor:"Preta", quantidade:5, estoque_minimo:10 },
  { id:2, nome:"Camiseta Branca P", categoria:"Camiseta", tamanho:"P", cor:"Branca", quantidade:0, estoque_minimo:8 },
  { id:3, nome:"Camiseta Azul G", categoria:"Camiseta", tamanho:"G", cor:"Azul", quantidade:22, estoque_minimo:10 },
  { id:4, nome:"Calça Jeans 42", categoria:"Calça", tamanho:"42", cor:"Azul", quantidade:12, estoque_minimo:5 },
  { id:5, nome:"Moletom Navy M", categoria:"Moletom", tamanho:"M", cor:"Navy", quantidade:3, estoque_minimo:6 },
  { id:6, nome:"Polo Branca M", categoria:"Polo", tamanho:"M", cor:"Branca", quantidade:18, estoque_minimo:8 },
];

function statusDe(p){
  if (p.quantidade === 0) return "esgotado";
  if (p.quantidade <= p.estoque_minimo) return "baixo";
  return "normal";
}
function statusLabel(s){
  return { normal:"Normal", baixo:"Estoque baixo", esgotado:"Esgotado" }[s];
}
