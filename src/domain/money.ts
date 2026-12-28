export const REGULAR_LIMIT_CENTS = 5000;

export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new TypeError('Use centavos inteiros.');
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100).toLocaleString('pt-BR');
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${cents < 0 ? '−' : ''}R$ ${whole},${fraction}`;
}

/** UI-only ratio; actual credits must be validated by the future server. */
export function progressPercent(cents: number, goal: number): number {
  if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(goal) || goal <= 0) {
    throw new TypeError('Valor e meta precisam ser centavos inteiros; meta positiva.');
  }
  return Math.round(Math.max(0, Math.min(100, (cents / goal) * 100)));
}
