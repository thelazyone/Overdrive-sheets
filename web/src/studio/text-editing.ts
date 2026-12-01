export function boldSelection(value: string, start: number, end: number) {
  const selected = value.slice(start, end);
  if (selected.length >= 4 && selected.startsWith('**') && selected.endsWith('**')) {
    return { value: value.slice(0, start) + selected.slice(2, -2) + value.slice(end), start, end: end - 4 };
  }
  if (start >= 2 && value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**') {
    return { value: value.slice(0, start - 2) + selected + value.slice(end + 2), start: start - 2, end: end - 2 };
  }
  return { value: value.slice(0, start) + '**' + selected + '**' + value.slice(end), start: start + 2, end: end + 2 };
}
export function boldShortcut(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }, update: (value: string) => void) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'b') return;
  event.preventDefault();
  const input = event.currentTarget;
  const next = boldSelection(input.value, input.selectionStart, input.selectionEnd);
  update(next.value);
  queueMicrotask(() => { input.focus(); input.setSelectionRange(next.start, next.end); });
}
