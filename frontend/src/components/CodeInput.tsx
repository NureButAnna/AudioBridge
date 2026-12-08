import { useRef, type ClipboardEvent, type ChangeEvent, type KeyboardEvent } from 'react';

interface CodeInputProps {
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  errorId?: string;
}

/** Six individual visual fields with accessible labels, paste and keyboard support. */
export default function CodeInput({ value, onChange, invalid = false, disabled = false, errorId }: CodeInputProps) {
  const fields = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  const move = (index: number) => fields.current[Math.max(0, Math.min(5, index))]?.focus();
  const replaceAt = (index: number, next: string) => {
    const updated = [...digits];
    updated[index] = next;
    onChange(updated.join('').slice(0, 6));
  };
  const setFrom = (index: number, characters: string) => {
    const numeric = characters.replace(/\D/g, '').slice(0, 6 - index);
    if (!numeric.length) return;
    const updated = [...digits];
    for (let i = 0; i < numeric.length; i++) updated[index + i] = numeric[i];
    onChange(updated.join('').slice(0, 6));
    move(index + numeric.length);
  };
  const handleChange = (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value.replace(/\D/g, '');
    if (!text) { replaceAt(index, ''); return; }
    // A password manager / mobile one-time-code autofill can insert multiple characters.
    setFrom(index, text);
  };
  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (digits[index]) replaceAt(index, '');
      else if (index > 0) { replaceAt(index - 1, ''); move(index - 1); }
    } else if (event.key === 'Delete') {
      event.preventDefault(); replaceAt(index, '');
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault(); move(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault(); move(index + 1);
    } else if (event.key === 'Home') {
      event.preventDefault(); move(0);
    } else if (event.key === 'End') {
      event.preventDefault(); move(5);
    }
  };
  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    // A pasted six-digit code fills all fields even if focus is not in the first one.
    if (pasted.length >= 6) { onChange(pasted.slice(0, 6)); move(5); }
    else setFrom(index, pasted);
  };

  return <div role="group" aria-label="Шестизначний код підтвердження" className="flex w-full justify-between gap-1.5 sm:gap-2">
    {digits.map((digit, index) => <input
      key={index}
      ref={element => { fields.current[index] = element; }}
      aria-label={`Цифра ${index + 1} із 6`}
      aria-invalid={invalid}
      aria-describedby={invalid ? errorId : undefined}
      autoComplete={index === 0 ? 'one-time-code' : 'off'}
      inputMode="numeric"
      pattern="[0-9]*"
      type="text"
      maxLength={6}
      disabled={disabled}
      value={digit}
      onChange={event => handleChange(index, event)}
      onKeyDown={event => handleKeyDown(index, event)}
      onPaste={event => handlePaste(index, event)}
      className={`h-12 w-full min-w-0 rounded-[14px] border bg-white text-center text-[22px] text-ink outline-none transition-all focus:ring-2 disabled:opacity-60 sm:h-[52px] ${invalid ? 'border-[#e66e72] focus:border-[#d85960] focus:ring-[#fae6e7]' : 'border-[#e7e6e3] focus:border-[#bd91ef] focus:ring-[#f0e6fa]'}`}
    />)}
  </div>;
}
