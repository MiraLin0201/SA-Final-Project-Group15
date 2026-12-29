(() => {
  const root = document.body;
  const splash = document.querySelector('.a-splash');
  const skip = document.getElementById('a-intro-skip');
  if (!splash || !skip) return;

  let fallback;
  function finish() {
    clearTimeout(fallback);
    root.classList.remove('a-intro-running');
    skip.hidden = true;
  }
  function start() {
    clearTimeout(fallback);
    root.classList.remove('a-intro-running');
    skip.hidden = false;
    void root.offsetWidth;
    root.classList.add('a-intro-running');
    fallback = setTimeout(finish, 5700);
  }
  splash.addEventListener('animationend', e => {
    if (e.target === splash && e.animationName === 'a-splashOut') finish();
  });
  skip.addEventListener('click', finish);
  if (document.hidden) {
    document.addEventListener('visibilitychange', function visible() {
      if (!document.hidden) {
        document.removeEventListener('visibilitychange', visible);
        start();
      }
    });
  } else {
    fallback = setTimeout(finish, 5700);
  }
})();
