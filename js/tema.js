// Se ejecuta antes de pintar para que no haya un destello con otro color.
// localStorage solo guarda este espejo; los datos viven en IndexedDB.
(function () {
  var raiz = document.documentElement;
  window.aplicarTema = function (apariencia, letra) {
    var claro = apariencia === 'claro'
      || (apariencia === 'sistema' && matchMedia('(prefers-color-scheme: light)').matches);
    raiz.dataset.apariencia = claro ? 'claro' : 'oscuro';
    raiz.dataset.letra = letra;
    document.querySelector('meta[name=theme-color]').content = claro ? '#e9ebec' : '#1f2123';
    try { localStorage.setItem('tema', JSON.stringify([apariencia, letra])); } catch (e) { /* sin espejo */ }
  };
  var guardado = null;
  try { guardado = JSON.parse(localStorage.getItem('tema')); } catch (e) { /* sin espejo */ }
  window.aplicarTema((guardado && guardado[0]) || 'oscuro', (guardado && guardado[1]) || 'normal');
})();
