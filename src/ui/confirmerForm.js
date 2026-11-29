import { h } from './dom.js';
import { confirmerValue, confirmerError } from '../core/confirmer.js';

export function createConfirmerForm(box, onChange) {
  const input = h('input', { id: 'confirmedBy', type: 'text', autocomplete: 'off', spellcheck: 'false', required: true, 'aria-required': 'true', 'aria-describedby': 'confirmedBy-help confirmedBy-error' });
  const error = h('p', { id: 'confirmedBy-error', class: 'err-text', 'aria-live': 'polite' });
  const sync = () => {
    const message = confirmerError(input.value);
    error.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  };
  box.append(h('label', { for: input.id }, '확인자 (필수)'), input,
    h('p', { id: 'confirmedBy-help', class: 'hint' }, '결과를 확인한 사람의 이름 또는 식별값을 직접 입력하세요. 자동으로 기억하지 않으며, 본인 인증이나 전자서명을 뜻하지 않습니다.'), error);
  input.addEventListener('input', () => { sync(); onChange(); });
  return {
    value: () => confirmerValue(input.value),
    valid: () => !confirmerError(input.value),
    firstInvalid: () => confirmerError(input.value) ? input : null,
    reset() { input.value = ''; sync(); },
  };
}
