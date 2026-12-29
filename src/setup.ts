/** One row of the setup sheet: a label and a few choices, of which one is on. */
export interface Row<T extends string> {
  label: string;
  value: T;
  choices: { value: T; label: string; missing?: boolean }[];
  onChange: (value: T) => void;
}

let count = 0;

/** Real radio buttons, so arrow keys and screen readers work without extra code. */
export function addRow<T extends string>(parent: HTMLElement, { label, value, choices, onChange }: Row<T>) {
  const name = `row-${count++}`;
  const row = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = label;
  const group = document.createElement('div');
  row.append(legend, group);
  for (const choice of choices) {
    const wrap = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name, value: choice.value, checked: choice.value === value, disabled: !!choice.missing });
    const text = document.createElement('span');
    text.textContent = choice.label;
    if (choice.missing) wrap.title = 'This part is not built yet';
    input.addEventListener('change', () => onChange(choice.value));
    wrap.append(input, text);
    group.append(wrap);
  }
  parent.append(row);
  return (next: T) => {
    for (const input of group.querySelectorAll('input')) input.checked = input.value === next;
  };
}
