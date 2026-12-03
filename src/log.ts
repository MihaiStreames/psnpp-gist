const PREFIX = "[psnpp-gist]";

export function log(...args: unknown[]): void {
  console.log(PREFIX, ...args);
}

export function warn(...args: unknown[]): void {
  console.warn(PREFIX, ...args);
}

export const short = (id: string): string => id.slice(0, 8);
