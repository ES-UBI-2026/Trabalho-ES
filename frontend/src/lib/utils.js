import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Junta classes do Tailwind sem conflitos (usado pelos componentes do shadcn/ui).
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
