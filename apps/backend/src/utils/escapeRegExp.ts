// escapes regex metacharacters in user-supplied search text before it goes
// into a RegExp — without this, a stray metacharacter either throws or
// (worse, with a crafted pattern) opens a ReDoS risk. Originally introduced
// in team.service.ts (Teams search); promoted here once a second consumer
// (eligible-members search) needed the exact same escaping.
export function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
