declare module 'culori' {
  export interface ColorObject {
    mode: string;
    [channel: string]: number | string | undefined;
  }
  export function parse(color: string): ColorObject | undefined;
  export function formatHex(color: string | ColorObject): string | undefined;
  export function converter(mode: 'lab' | 'rgb' | 'oklch'): (color: string | ColorObject) => ColorObject;
  export function differenceCiede2000(): (a: string | ColorObject, b: string | ColorObject) => number;
  export function wcagContrast(a: string | ColorObject, b: string | ColorObject): number;
}
