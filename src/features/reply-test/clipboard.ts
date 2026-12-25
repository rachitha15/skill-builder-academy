/** Copies text, or selects it on the page so the person can copy it themselves. */
export async function copyText(text: string, selectable: HTMLElement | null): Promise<'copied' | 'selected'> {
  try {
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // Permission denied or blocked: fall through to manual selection.
  }
  if (selectable) {
    const range = document.createRange();
    range.selectNodeContents(selectable);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  return 'selected';
}

export function downloadText(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari can cancel the download if the URL is revoked in the same tick.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
