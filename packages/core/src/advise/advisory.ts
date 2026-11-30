/** The advisory record (spec §14 tier 2), shared by every family of checks. */
import type { Id, Override } from '../model/doc.ts';
import { attributeOf, findValue, termLabel } from '../registry/index.ts';

export interface Advisory {
  /** Stable rule ID, used by overrides: `<term>#<check>[:<detail>]`. */
  rule: string;
  severity: 'info' | 'warn';
  target: { node: Id } | { edge: Id };
  message: string;
  overridden?: Override;
}

/** The advisory, marked overridden when its target carries an override for its rule. */
export const withOverride = (a: Advisory, overrides: Override[] | undefined): Advisory => {
  const o = overrides?.find((x) => x.rule === a.rule);
  return o ? { ...a, overridden: o } : a;
};

/** A recorded value as the registry names it (a value of the attribute, or a registry id). */
export function valueLabel(attr: string, value: string): string {
  const v = findValue(attributeOf(attr)?.values, value);
  return v ? v.ar : termLabel(value);
}
