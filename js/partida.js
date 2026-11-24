// Se o app não abrir (arquivo que não carregou), mostra uma saída em vez de ficar em "Abrindo...".
setTimeout(function () {
  var p = document.querySelector('.carregando');
  if (!p) return;
  p.textContent = 'O app não abriu. Confira a internet. ';
  var b = document.createElement('button');
  b.className = 'prim'; b.textContent = 'Tentar de novo';
  b.onclick = function () { location.reload(); };
  p.appendChild(b);
}, 12000);
