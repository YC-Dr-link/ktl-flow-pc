export const CONFIRMER_MAX_LENGTH = 80;
export const confirmerValue = value => typeof value === 'string' ? value.normalize('NFC').trim() : '';
export function confirmerError(value) {
  if (typeof value !== 'string' || !confirmerValue(value)) return '결과를 확인한 사람의 이름 또는 식별값을 입력하세요.';
  if (/[\p{Cc}\p{Cf}\p{Cs}\uFFFE\uFFFF]/u.test(value)) return '확인자에는 제어 문자나 보이지 않는 문자를 사용할 수 없습니다.';
  if ([...confirmerValue(value)].length > CONFIRMER_MAX_LENGTH) return '확인자는 80자 이내로 입력하세요.';
  return '';
}
