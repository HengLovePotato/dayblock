/** "takes 1.4× your estimate" / "about as long as you think" / "quicker than you think". */
export function describeFactor(factor: number): string {
  if (factor >= 1.15) return `takes ${factor.toFixed(2)}× your estimate`;
  if (factor <= 0.85) return `takes ${factor.toFixed(2)}× your estimate (quicker than you think)`;
  return 'takes about as long as you think';
}
