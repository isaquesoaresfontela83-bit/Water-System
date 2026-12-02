import { runPasskeyCeremony, canUsePasskeys } from '../../apps/system/lib/passkeys-client.js';

export function bootPasskeys() {
  const screen = document.querySelector('#water-passkeys-screen');
  if (screen) return bootScreen(screen);

  function installLoginLink() {
    const card = document.querySelector('.auth-card');
    const form = card?.querySelector('form');
    if (!form) return;
    if (!form.querySelector('#auth-password') || form.querySelector('#auth-name')) {
      card.querySelector('#water-passkey-entry')?.remove();
    } else if (!card.querySelector('#water-passkey-entry')) {
      const link = document.createElement('a');
      link.id = 'water-passkey-entry';
      link.className = 'public-manual-link';
      link.href = '/entrar/chave-de-acesso';
      link.textContent = 'Entrar com chave de acesso';
      link.addEventListener('click', () => {
        const value = form.querySelector('#auth-company')?.value?.trim();
        if (value && value.length <= 254) try { sessionStorage.setItem('water-passkey-company', value); } catch {}
      });
      link.style.cssText = 'display:inline-flex; margin:12px 0; min-height:40px; align-items:center';
      form.insertAdjacentElement('afterend', link);
    }
  }
  function installRegistrationLink() {
    const actions = document.querySelector('.privacy-security-card .privacy-actions');
    if (!actions || actions.querySelector('#water-passkey-registration')) return false;
    const article = document.createElement('article');
    article.id = 'water-passkey-registration';
    const description = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = 'Chave de acesso';
    const copy = document.createElement('p');
    copy.textContent = 'Entre usando a biometria ou o PIN do seu aparelho.';
    const link = document.createElement('a');
    link.href = '/conta/chave-de-acesso';
    link.textContent = 'Cadastrar chave de acesso';
    description.append(title, copy);
    article.append(description, link);
    actions.append(article);
    return true;
  }
  function start() {
    if (location.pathname === '/entrar') {
      installLoginLink();
      let queued = false;
      const observer = new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; installLoginLink(); });
      });
      observer.observe(document.body, { childList: true, subtree: true });
      window.addEventListener('pageshow', installLoginLink);
      return;
    }
    if (location.pathname !== '/') return;
    let timer;
    function findPrivacyPanel() {
      clearInterval(timer);
      if (installRegistrationLink()) return;
      let remaining = 16;
      timer = setInterval(() => {
        if (installRegistrationLink() || !--remaining) clearInterval(timer);
      }, 250);
    }
    findPrivacyPanel();
    document.addEventListener('click', event => {
      const target = event.target instanceof Element && event.target.closest('a,button,[role="button"]');
      if (!target) return;
      const label = [target.textContent, target.getAttribute('aria-label'), target.getAttribute('title')].join(' ');
      if (/privacidade|confidencialidade|segurança/i.test(label)) findPrivacyPanel();
    }, { passive: true });
    window.addEventListener('popstate', findPrivacyPanel, { passive: true });
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once:true });
}

async function bootScreen(screen) {
  const enrollment = screen.dataset.mode === 'register';
  const button = screen.querySelector('#water-passkey-action');
  const feedback = screen.querySelector('#water-passkey-feedback');
  const companyField = screen.querySelector('#water-passkey-company');
  const form = screen.querySelector('#water-passkey-totp');
  const codeField = form.querySelector('input');
  let factorId, challengeId;
  function report(message, error = false) {
    feedback.textContent = message;
    feedback.dataset.error = error ? 'true' : 'false';
  }
  async function verifyMfa(payload) {
    const r = await fetch('/api/auth/mfa-login', {
      method:'POST', headers:{'Content-Type':'application/json'},
      credentials:'same-origin', body:JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(data.error ?? 'Não foi possível confirmar seu código.');
    return data;
  }
  if (!canUsePasskeys(enrollment)) {
    report('Este navegador não oferece suporte a chaves de acesso. Você ainda pode entrar com a senha.', true);
    button.disabled = true;
    return;
  }
  if (!enrollment && companyField) {
    try {
      const saved = sessionStorage.getItem('water-passkey-company');
      if (saved) companyField.value = saved;
      sessionStorage.removeItem('water-passkey-company');
    } catch {}
  }
  button.addEventListener('click', async () => {
    button.disabled = true;
    report('Aguardando a confirmação no seu aparelho…');
    try {
      const result = await runPasskeyCeremony(enrollment, companyField?.value?.trim() ?? '');
      if (enrollment && result.registered === true) {
        report('Chave de acesso cadastrada.');
        return;
      }
      if (result.requiresMfa === true && result.factorId) {
        factorId = result.factorId;
        ({ challengeId } = await verifyMfa({ action:'challenge', factorId }));
        if (!challengeId) throw Error('Não foi possível iniciar a verificação em duas etapas.');
        form.hidden = false;
        button.hidden = true;
        report('Digite o código do seu aplicativo autenticador.');
        codeField.focus();
        return;
      }
      if (result.authenticated === true) location.assign('/');
      else throw Error('A entrada com a chave de acesso não foi confirmada.');
    } catch (error) {
      report(error?.message ?? 'Não foi possível usar a chave de acesso.', true);
      button.disabled = false;
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const result = await verifyMfa({ action:'verify', factorId, challengeId, code:codeField.value });
      if (result.authenticated !== true) throw Error('A verificação não foi confirmada.');
      location.assign('/');
    } catch (error) {
      report(error?.message ?? 'Código inválido.', true);
      submit.disabled = false;
    }
  });
}
bootPasskeys();
