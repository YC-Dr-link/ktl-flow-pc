import { ProvenanceError } from '../excel/errors.js';
export const saveErrorMessage = error => error instanceof ProvenanceError
  ? error.message
  : 'Excel을 저장하지 못했습니다. 파일과 폴더 권한을 확인해 주세요.';
