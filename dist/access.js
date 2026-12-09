(() => {
  const pinDigest = 'b18555543ab677865fba14d157c6fb33de99bf13d743110efd08189a3936bd2e';
  const screen = document.getElementById('study-access');
  const form = document.getElementById('access-form');
  const input = document.getElementById('access-pin');
  const status = document.getElementById('access-status');
  const slots = form.querySelectorAll('.access-slots span');
  let pending;

  function showEnteredDigits() {
    slots.forEach((slot, index) => slot.classList.toggle('is-filled', index < input.value.length));
  }

  function resetInput() {
    input.value = '';
    showEnteredDigits();
  }

  async function checkPin() {
    const pin = input.value;
    if (!/^[0-9]{6}$/.test(pin) || pending?.pin === pin) return;
    const attempt = { pin };
    pending = attempt;
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin));
      if (pending !== attempt) return;
      const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      resetInput();
      if (hex !== pinDigest) {
        input.setAttribute('aria-invalid', 'true');
        status.textContent = '접속 번호가 맞지 않아요. 다시 입력해 주세요.';
        input.focus();
        return;
      }

      screen.hidden = true;
      document.body.removeAttribute('data-study-locked');
      document.getElementById('main').focus({ preventScroll: true });
    } catch {
      if (pending !== attempt) return;
      resetInput();
      status.textContent = '접속 번호를 확인할 수 없어요. HTTPS 주소로 다시 열어 주세요.';
    } finally {
      if (pending === attempt) pending = undefined;
    }
  }

  input.addEventListener('input', () => {
    input.value = input.value.replace(/[^0-9]/g, '');
    if (pending && pending.pin !== input.value) pending = undefined;
    input.removeAttribute('aria-invalid');
    status.textContent = '';
    showEnteredDigits();
    checkPin();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    checkPin();
  });

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    pending = undefined;
    document.body.setAttribute('data-study-locked', '');
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    resetInput();
    input.removeAttribute('aria-invalid');
    status.textContent = '';
    screen.hidden = false;
  });

  form.hidden = false;
})();
