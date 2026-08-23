import React, { useEffect, useState } from 'react';
import { formatPlain, sanitiseNumeric } from '../utils.js';

/**
 * A money field that can actually be typed into.
 *
 * The obvious implementation — a controlled input whose value is the formatted number —
 * is unusable. Formatting on every keystroke rewrites what was typed and moves the caret,
 * so "54321" gets stuck on "5.00" and a decimal point can never be entered at all.
 *
 * So the field holds the raw text while it has focus and reports the parsed number
 * outward; formatting happens only once, on blur. The parent stays the source of truth,
 * and an external change (switching account, pressing Reset) still flows in, because the
 * effect below only overwrites the local text when the field is not being edited.
 *
 * Letters are stripped as they are typed rather than rejected afterwards, so there is no
 * moment where the field shows something invalid.
 */
export default function AmountInput({ value, onChange, onCommit, className = 'amt', ...rest }) {
  const [text, setText] = useState(() => formatPlain(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(formatPlain(value));
  }, [value, editing]);

  return (
    <input
      {...rest}
      className={className}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onFocus={(event) => {
        setEditing(true);
        // Show the bare number while editing — commas and trailing zeros get in the way.
        const bare = String(value ?? 0);
        setText(bare);
        requestAnimationFrame(() => event.target.select());
      }}
      onChange={(event) => {
        const cleaned = sanitiseNumeric(event.target.value);
        setText(cleaned);
        onChange(cleaned);
      }}
      onBlur={() => {
        setEditing(false);
        setText(formatPlain(value));
        // Saving belongs on blur, not on keystroke. A field that persists every character
        // fires a request per keypress, and each response rewrites the field underneath the
        // caret — so "40000" lands as 40 and the rest is lost to the race.
        onCommit?.(String(value ?? 0));
      }}
    />
  );
}
