// slowmorn — home: 5분만 더.
// The clock starts at 7:00 on today's date. Each press of "5분만 더"
// moves it five minutes on and steps <html data-stage> so the sky
// lightens (home.css). After the last step the button offers to start
// the morning over.

(() => {
  const root = document.documentElement;
  const time = document.querySelector('[data-time]');
  const date = document.querySelector('[data-date]');
  const button = document.querySelector('[data-snooze]');
  const hush = document.querySelector('[data-hush]');
  if (!time || !button) return;

  const START = 7 * 60;
  const LAST = 5;
  const lines = [
    '처음 겪는 일은 화면에서 먼저 해 봐요.',
    '괜찮아요, 아직 시간 있어요.',
    '결혼도 이사도, 미리 해 보면 덜 바빠요.',
    '해가 조금 들어왔어요.',
    '이제 하나만 골라 볼까요?',
    '좋은 아침이에요.',
  ];

  let stage = 0;

  if (date) {
    date.textContent = new Intl.DateTimeFormat('ko-KR', {
      month: 'long', day: 'numeric', weekday: 'long',
    }).format(new Date());
  }

  function render(animate) {
    const m = START + stage * 5;
    time.textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
    root.dataset.stage = String(stage);
    if (hush) hush.textContent = lines[stage];
    button.textContent = stage >= LAST ? '처음부터 다시' : '5분만 더';
    if (animate) {
      time.classList.remove('is-ticking');
      void time.offsetWidth; // restart the animation
      time.classList.add('is-ticking');
    }
  }

  button.addEventListener('click', () => {
    stage = stage >= LAST ? 0 : stage + 1;
    render(true);
  });

  render(false);
})();
