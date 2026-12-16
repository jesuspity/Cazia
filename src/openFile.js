/** Abre um arquivo no visualizador da Cazia (FileViewer) de qualquer lugar da interface.
 *  detail = { chatId, src: 'out' | 'ref' | 'upload', path, name } */
export function openFile(detail) {
  window.dispatchEvent(new CustomEvent('cazia-open-file', { detail }));
}
