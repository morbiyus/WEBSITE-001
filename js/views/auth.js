import { h, eagle } from '../lib/dom.js';
import { post } from '../lib/api.js';
import { setUser, getSession } from '../lib/session.js';
import { navigate } from '../lib/router.js';
import { toast } from '../ui/toast.js';

const USERNAME = /^[a-zA-Z0-9_]{3,30}$/;

/** Only internal routes are allowed as a return target. */
function returnTo(query, fallback = '/profil') {
  const target = query.get('geri') || '';
  return /^\/[a-z0-9/_-]*(\?[a-z0-9=&_-]*)?$/i.test(target) && !target.startsWith('//') ? target : fallback;
}

function field({ id, label, type = 'text', autocomplete, hint, attrs = {} }) {
  const input = h('input', { id, name: id, type, autocomplete, required: true, 'aria-describedby': `${id}-error${hint ? ` ${id}-hint` : ''}`, ...attrs });
  const error = h('p', { class: 'field-error', id: `${id}-error`, 'aria-live': 'polite' });
  let control = input;
  if (type === 'password') {
    const toggle = h('button', {
      type: 'button', class: 'field-toggle', 'aria-controls': id, 'aria-pressed': 'false',
      onClick: () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Gizlət' : 'Göstər';
        toggle.setAttribute('aria-pressed', String(show));
      },
    }, 'Göstər');
    control = h('div', { class: 'field-with-action' }, input, toggle);
  }
  const wrap = h('div', { class: 'field' },
    h('label', { for: id }, label), control,
    hint ? h('p', { class: 'field-hint', id: `${id}-hint` }, hint) : null,
    error);
  const setError = (msg) => {
    error.textContent = msg || '';
    wrap.classList.toggle('has-error', Boolean(msg));
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  input.addEventListener('input', () => setError(''));
  return { wrap, input, setError };
}

function authShell(title, lead, form, alt) {
  return h('section', { class: 'auth container' },
    h('div', { class: 'auth-panel' },
      eagle({ class: 'auth-mark' }),
      h('h1', null, title),
      h('p', { class: 'lead' }, lead),
      form,
      h('p', { class: 'auth-alt' }, alt)));
}

export async function loginView({ query }) {
  const target = returnTo(query);
  if (getSession().status === 'auth') {
    navigate(target, { replace: true });
    return null;
  }
  const email = field({ id: 'login-email', label: 'E-poçt', type: 'email', autocomplete: 'email', attrs: { inputmode: 'email' } });
  const password = field({ id: 'login-password', label: 'Şifrə', type: 'password', autocomplete: 'current-password' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-large btn-block' }, 'Daxil ol');
  const formError = h('p', { class: 'form-error', role: 'alert' });

  const form = h('form', {
    class: 'auth-form', noValidate: true,
    onSubmit: async (e) => {
      e.preventDefault();
      formError.textContent = '';
      if (!email.input.value.trim()) return email.setError('E-poçtu daxil edin.');
      if (!password.input.value) return password.setError('Şifrəni daxil edin.');
      submit.disabled = true;
      submit.textContent = 'Yoxlanılır...';
      try {
        const data = await post('/api/auth/login', { email: email.input.value.trim(), password: password.input.value });
        setUser(data.user);
        toast('Xoş gəldiniz!', { tone: 'success' });
        navigate(target);
      } catch (err) {
        formError.textContent = err.message;
        submit.disabled = false;
        submit.textContent = 'Daxil ol';
      }
    },
  }, email.wrap, password.wrap, formError, submit);
  form.setAttribute('novalidate', '');

  return {
    title: 'Daxil ol',
    node: authShell('Daxil ol', 'Sifarişlərinizi izləmək və yeni sifariş vermək üçün hesabınıza daxil olun.', form,
      ['Hesabınız yoxdur? ', h('a', { href: `#/qeydiyyat${query.get('geri') ? `?geri=${encodeURIComponent(target)}` : ''}` }, 'Qeydiyyatdan keçin')]),
  };
}

export async function registerView({ query }) {
  const target = returnTo(query);
  if (getSession().status === 'auth') {
    navigate(target, { replace: true });
    return null;
  }
  const username = field({ id: 'reg-username', label: 'İstifadəçi adı', autocomplete: 'username', hint: '3-30 simvol: hərf, rəqəm və alt xətt (_).', attrs: { maxlength: '30', spellcheck: 'false' } });
  const email = field({ id: 'reg-email', label: 'E-poçt', type: 'email', autocomplete: 'email', hint: 'Sifariş məlumatları bu ünvana göndərilir.', attrs: { inputmode: 'email' } });
  const password = field({ id: 'reg-password', label: 'Şifrə', type: 'password', autocomplete: 'new-password', hint: 'Ən azı 6 simvol.' });
  const confirm = field({ id: 'reg-confirm', label: 'Şifrəni təkrarlayın', type: 'password', autocomplete: 'new-password' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-large btn-block' }, 'Hesab yarat');
  const formError = h('p', { class: 'form-error', role: 'alert' });

  const form = h('form', {
    class: 'auth-form',
    onSubmit: async (e) => {
      e.preventDefault();
      formError.textContent = '';
      const values = {
        username: username.input.value.trim(),
        email: email.input.value.trim(),
        password: password.input.value,
      };
      let ok = true;
      if (!USERNAME.test(values.username)) { username.setError('İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.'); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) { email.setError('Düzgün e-poçt ünvanı daxil edin.'); ok = false; }
      if (values.password.length < 6) { password.setError('Şifrə ən azı 6 simvol olmalıdır.'); ok = false; }
      if (values.password !== confirm.input.value) { confirm.setError('Şifrələr eyni deyil.'); ok = false; }
      if (!ok) return;

      submit.disabled = true;
      submit.textContent = 'Hesab yaradılır...';
      try {
        const data = await post('/api/auth/register', values);
        if (data.authenticated && data.user) {
          setUser(data.user);
          toast('Hesab yaradıldı. Xoş gəldiniz!', { tone: 'success' });
          navigate(target);
        } else {
          toast(data.message || 'Hesab yaradıldı. Daxil olmaq üçün e-poçtunuzu təsdiqləyin.');
          navigate('/giris');
        }
      } catch (err) {
        if (err.code === 'USERNAME_TAKEN' || err.code === 'INVALID_USERNAME') username.setError(err.message);
        else if (err.code === 'EMAIL_UNAVAILABLE' || err.code === 'INVALID_EMAIL') email.setError(err.message);
        else if (err.code === 'WEAK_PASSWORD' || err.code === 'PASSWORD_TOO_LONG') password.setError(err.message);
        else formError.textContent = err.message;
        submit.disabled = false;
        submit.textContent = 'Hesab yarat';
      }
    },
  }, username.wrap, email.wrap, password.wrap, confirm.wrap, formError, submit);
  form.setAttribute('novalidate', '');

  return {
    title: 'Qeydiyyat',
    node: authShell('Hesab yarat', 'Sifariş vermək və sifarişlərinizi izləmək üçün pulsuz hesab.', form,
      ['Artıq hesabınız var? ', h('a', { href: `#/giris${query.get('geri') ? `?geri=${encodeURIComponent(target)}` : ''}` }, 'Daxil olun')]),
  };
}
