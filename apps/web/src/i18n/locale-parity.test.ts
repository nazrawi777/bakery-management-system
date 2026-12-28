import { describe, expect, it } from 'vitest';

type LocaleTree = Record<string, unknown>;
type LocaleCode = 'en' | 'am';
type LocaleNamespace = {
  name: string;
  en?: LocaleTree;
  am?: LocaleTree;
};

const localeFiles = import.meta.glob('./locales/{en,am}/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, LocaleTree>;

const legacyEsFiles = import.meta.glob('./locales/es/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, LocaleTree>;

function buildNamespaces(files: Record<string, LocaleTree>): LocaleNamespace[] {
  const namespaces = new Map<string, LocaleNamespace>();

  for (const [path, tree] of Object.entries(files)) {
    const match = path.match(/\.\/locales\/(en|am)\/([^/]+)\.json$/);
    if (!match) {
      continue;
    }

    const [, locale, name] = match as [string, LocaleCode, string];
    const namespace = namespaces.get(name) ?? { name };
    if (locale === 'en') {
      namespace.en = tree;
    } else {
      namespace.am = tree;
    }
    namespaces.set(name, namespace);
  }

  return Array.from(namespaces.values()).sort((left, right) => left.name.localeCompare(right.name));
}

const namespaces = buildNamespaces(localeFiles);

/**
 * Recursively collect every leaf path (dotted) in a locale tree along with
 * its string value. Non-string leaves are skipped.
 */
function collectLeaves(tree: unknown, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();

  if (tree === null || typeof tree !== 'object') {
    return leaves;
  }

  for (const [key, value] of Object.entries(tree as LocaleTree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      leaves.set(path, value);
    } else if (value !== null && typeof value === 'object') {
      for (const [nestedPath, nestedValue] of collectLeaves(value, path)) {
        leaves.set(nestedPath, nestedValue);
      }
    }
  }

  return leaves;
}

/**
 * Extract the set of interpolation variable names from a translation template.
 */
function extractInterpolationVars(template: string): string[] {
  const matches = template.matchAll(/\{\{\s*([\w-]+)(?:\s*,[^}]*)?\s*\}\}/g);
  const vars = new Set<string>();
  for (const match of matches) {
    if (match[1]) {
      vars.add(match[1]);
    }
  }
  return Array.from(vars).sort();
}

describe('i18n locale parity (en vs am)', () => {
  it('ships no Spanish locale files', () => {
    expect(Object.keys(legacyEsFiles)).toEqual([]);
  });

  it('discovers English and Amharic namespaces', () => {
    expect(namespaces.map(namespace => namespace.name)).toContain('common');
    expect(namespaces.map(namespace => namespace.name)).toContain('auth');
    expect(namespaces.map(namespace => namespace.name)).toContain('nav');
  });

  it('collectLeaves walks nested string leaves and ignores non-strings', () => {
    const leaves = collectLeaves({
      a: 'one',
      b: { c: 'two', d: { e: 'three' } },
      ignored: 42,
      alsoIgnored: null,
    });
    expect(Array.from(leaves.entries())).toEqual([
      ['a', 'one'],
      ['b.c', 'two'],
      ['b.d.e', 'three'],
    ]);
  });

  it('extractInterpolationVars returns a sorted, deduped variable list', () => {
    expect(extractInterpolationVars('Hello {{name}}, you owe {{amount}}.')).toEqual([
      'amount',
      'name',
    ]);
    expect(extractInterpolationVars('{{count}} item · {{count}} total')).toEqual(['count']);
    expect(extractInterpolationVars('{{count, number}} items')).toEqual(['count']);
    expect(extractInterpolationVars('No interpolation here')).toEqual([]);
  });

  for (const namespace of namespaces) {
    describe(`namespace: ${namespace.name}`, () => {
      const enLeaves = collectLeaves(namespace.en ?? {});
      const amLeaves = collectLeaves(namespace.am ?? {});

      it('exists in English', () => {
        expect(namespace.en).toBeDefined();
      });

      it('has no empty string values in English or Amharic', () => {
        const emptyEn = Array.from(enLeaves.entries())
          .filter(([, value]) => value.trim() === '')
          .map(([key]) => key);
        const emptyAm = Array.from(amLeaves.entries())
          .filter(([, value]) => value.trim() === '')
          .map(([key]) => key);
        expect({ en: emptyEn, am: emptyAm }).toEqual({ en: [], am: [] });
      });

      if (namespace.am !== undefined) {
        it('has no keys present in AM but missing in EN', () => {
          const missingInEn = Array.from(amLeaves.keys()).filter(key => !enLeaves.has(key));
          expect(missingInEn).toEqual([]);
        });

        it('has matching interpolation variables on every shared EN/AM key', () => {
          const mismatches: Array<{ key: string; en: string[]; am: string[] }> = [];
          for (const [key, amValue] of amLeaves) {
            const enValue = enLeaves.get(key);
            if (enValue === undefined) continue;
            const enVars = extractInterpolationVars(enValue);
            const amVars = extractInterpolationVars(amValue);
            if (JSON.stringify(enVars) !== JSON.stringify(amVars)) {
              mismatches.push({ key, en: enVars, am: amVars });
            }
          }
          expect(mismatches).toEqual([]);
        });
      }
    });
  }
});
