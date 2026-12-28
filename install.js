// O que o iPhone precisa e o Android não: instalar pelo Safari, ecrã sempre ligado e teclado.
const isInstalled = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function registerOfflineCopy() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

function showInstallSteps() {
  if (isIos && !isInstalled) openDialog('install');
}

async function keepScreenOn() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {
    // Com pouca bateria o iPhone recusa; o jogo continua na mesma.
  }
}

// O Safari empurra a página para cima ao abrir o teclado e nem sempre a repõe.
function restoreScroll() {
  setTimeout(() => {
    if (document.activeElement?.tagName !== 'INPUT') window.scrollTo(0, 0);
  }, 100);
}

registerOfflineCopy();
navigator.storage?.persist?.(); // Pede ao browser para não apagar os perfis.
showInstallSteps();
document.addEventListener('click', keepScreenOn, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepScreenOn(); });
document.addEventListener('focusout', restoreScroll);
