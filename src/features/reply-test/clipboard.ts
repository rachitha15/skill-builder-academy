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
  if (selectable instanceof HTMLTextAreaElement) {
    selectable.focus();
    selectable.select();
  } else if (selectable) {
    const range = document.createRange();
    range.selectNodeContents(selectable);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  // Browsers inside other apps (Instagram, LinkedIn) often block the newer clipboard API but allow this.
  try {
    if (document.execCommand?.('copy')) {
      if (selectable instanceof HTMLTextAreaElement) selectable.blur();
      else window.getSelection()?.removeAllRanges();
      return 'copied';
    }
  } catch {
    // The text is still selected, so the person can copy it.
  }
  return 'selected';
}
