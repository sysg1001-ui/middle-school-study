(() => {
  const pinDigest = 'b18555543ab677865fba14d157c6fb33de99bf13d743110efd08189a3936bd2e';
  const screen = document.getElementById('study-access');
  const form = document.getElementById('access-form');
  const input = document.getElementById('access-pin');
  const status = document.getElementById('access-status');
  const submit = form.querySelector('button');
  let pageGeneration = 0;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled || !/^[0-9]{6}$/.test(input.value)) return;

    const generation = pageGeneration;
    const encoded = new TextEncoder().encode(input.value);
    submit.disabled = true;
    status.textContent = '';
    try {
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      if (generation !== pageGeneration) return;
      const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      input.value = '';
      if (hex !== pinDigest) {
        status.textContent = '접속 번호가 맞지 않아요. 다시 입력해 주세요.';
        input.focus();
        return;
      }

      screen.hidden = true;
      document.body.removeAttribute('data-study-locked');
      document.getElementById('main').focus({ preventScroll: true });
    } catch {
      if (generation !== pageGeneration) return;
      input.value = '';
      status.textContent = '접속 번호를 확인할 수 없어요. HTTPS 주소로 다시 열어 주세요.';
    } finally {
      if (generation === pageGeneration) submit.disabled = false;
    }
  });

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    pageGeneration += 1;
    document.body.setAttribute('data-study-locked', '');
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    input.value = '';
    status.textContent = '';
    submit.disabled = false;
    screen.hidden = false;
  });

  form.hidden = false;
})();
