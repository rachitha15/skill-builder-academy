/** Shows a draft's **bold** labels as bold. Everything else stays plain, escaped text. */
export function DraftText({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}
