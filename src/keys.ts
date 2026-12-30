/** Remappable keys. The game listens for the default codes; a custom key is translated to its default. */
export const KEY_ACTIONS: Array<[code: string, label: string]> = [
  ['KeyW', 'Move forward'], ['KeyS', 'Move back'], ['KeyA', 'Move left'], ['KeyD', 'Move right'],
  ['Space', 'Jump / glide'], ['KeyJ', 'Strike'], ['KeyK', 'Blast (hold for beam)'], ['KeyL', 'Dodge'],
  ['ShiftLeft', 'Cape guard'], ['KeyC', 'Cape lash'], ['KeyE', 'Scan'], ['KeyF', 'Interact'],
  ['KeyT', 'Lan: follow / wait'], ['KeyQ', 'Power wheel'], ['KeyM', 'Map / pause'],
  ['Digit1', 'Power 1'], ['Digit2', 'Power 2'], ['Digit3', 'Power 3'], ['Digit4', 'Power 4'],
];

export function translateKey(code: string, custom: Record<string, string>): string {
  for (const [def] of KEY_ACTIONS) if (custom[def] === code) return def;
  // A default key that has been moved elsewhere no longer does its old job
  return custom[code] && custom[code] !== code ? '' : code;
}

/** Assigns a key. If another action already uses it, the two swap. */
export function assignKey(custom: Record<string, string>, action: string, code: string): Record<string, string> {
  const next = { ...custom };
  const previous = next[action] ?? action;
  const clash = KEY_ACTIONS.find(([def]) => def !== action && (next[def] ?? def) === code);
  if (clash) next[clash[0]] = previous;
  next[action] = code;
  return next;
}

export const keyName = (code: string) => code.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Right Shift').replace('Arrow', 'Arrow ');
