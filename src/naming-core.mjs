export const PAGE_RANGES = Object.freeze({
  Product: '📦',
  Feature: '🌟',
  Flow: '🔀',
  Brewing: '✨',
  Exploration: '🧪',
  Brain: '🧠',
  Spec: '📐',
  Archive: '🗄️',
});

const ABBREVIATIONS = Object.freeze({
  bg: 'background',
  btn: 'button',
  img: 'image',
  msg: 'message',
  nav: 'navigation',
  desc: 'description',
  txt: 'text',
  rmb: 'RMB',
});

const ROLE_FIRST = new Set([
  'icon',
  'label',
  'button',
  'container',
  'header',
  'footer',
  'body',
  'title',
  'description',
]);

const MODIFIERS = new Set([
  'left',
  'right',
  'start',
  'end',
  'leading',
  'trailing',
  'text',
]);

function tokenize(value) {
  return String(value ?? '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
    .map((word) => ABBREVIATIONS[word] ?? word);
}

function semanticOrder(words) {
  if (
    words.length === 2 &&
    MODIFIERS.has(words[0]) &&
    ROLE_FIRST.has(words[1])
  ) {
    return [words[1], words[0]];
  }
  return words;
}

function capitalize(word) {
  if (/^[A-Z0-9]{2,}$/.test(word)) return word;
  return word ? `${word[0].toUpperCase()}${word.slice(1)}` : '';
}

function toCamelCase(words) {
  if (!words.length) return 'layer';
  const first = /^[A-Z0-9]{2,}$/.test(words[0])
    ? words[0].toLowerCase()
    : words[0];
  return `${first}${words.slice(1).map(capitalize).join('')}`;
}

function toPascalCase(words) {
  if (!words.length) return 'Component';
  return words.map(capitalize).join('');
}

function visiblePropertyName(name) {
  return String(name ?? '').split('#')[0].trim();
}

function cleanLabel(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\p{P}\p{S}]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripPageFormula(name) {
  const match = String(name).trim().match(
    /^(?:[^\p{L}\p{N}]*)?\d{2}(?:-\d{2})?\s*·\s*(?:Product|Feature|Flow|Brewing|Exploration|Brain|Spec|Archive)\s*·\s*(.+)$/u,
  );
  return (match?.[1] ?? String(name)).trim();
}

export function inferPageOptions(name) {
  const ranges = Object.keys(PAGE_RANGES).join('|');
  const match = String(name).trim().match(
    new RegExp(`^[^\\p{L}\\p{N}]*?(\\d{2}(?:-\\d{2})?)\\s*·\\s*(${ranges})\\s*·\\s*(.+)$`, 'iu'),
  );
  if (!match) return null;
  const range = Object.keys(PAGE_RANGES).find(
    (candidate) => candidate.toLowerCase() === match[2].toLowerCase(),
  );
  return {
    range,
    sequence: match[1],
    topic: match[3].trim(),
  };
}

export function normalizePageName(name, options = {}) {
  if (options.range === 'Cover') return '📑 00 · Cover · Index';

  const range = PAGE_RANGES[options.range] ? options.range : 'Product';
  const sequence = String(options.sequence ?? '01').padStart(2, '0');
  const topic = String(options.topic ?? stripPageFormula(name))
    .replace(/^[↳↪\s]+/u, '')
    .trim() || 'Untitled';

  return `${PAGE_RANGES[range]} ${sequence} · ${range} · ${topic}`;
}

export function normalizeSectionName(name, options = {}) {
  const parts = String(name)
    .split(/\s*·\s*/u)
    .map((part) => part.trim())
    .filter(Boolean);
  const month = /^\d{4}\.\d{2}$/.test(options.month ?? '')
    ? options.month
    : /^\d{4}\.\d{1,2}$/.test(parts[1] ?? '')
      ? parts[1].replace(/\.(\d)$/u, '.0$1')
      : '2026.01';
  const feature = String(options.feature ?? parts[0] ?? 'Untitled').trim();
  const summary = String(options.summary ?? parts.slice(2).join(' & ') ?? 'Update')
    .replace(/\s*·\s*/gu, ' & ')
    .trim() || 'Update';

  return `${feature} · ${month} · ${summary}`;
}

export function normalizeLayerName(name, nodeType) {
  const raw = String(name ?? '').trim();
  if (nodeType === 'INSTANCE' && /^[A-Z][A-Za-z0-9]*$/.test(raw)) {
    return raw;
  }

  const words = semanticOrder(tokenize(raw));
  if (nodeType === 'COMPONENT' || nodeType === 'COMPONENT_SET') {
    return toPascalCase(words);
  }

  return toCamelCase(words);
}

export function normalizePropertyName(name, propertyType) {
  const raw = visiblePropertyName(name);
  if (propertyType === 'BOOLEAN') {
    const prefixMatch = raw.match(/^(has|show)[\s_-]*(.*)$/i);
    if (prefixMatch) {
      const suffix = toPascalCase(tokenize(prefixMatch[2]));
      return `${prefixMatch[1].toLowerCase()}${suffix}`;
    }
  }
  return toCamelCase(tokenize(raw));
}

export function normalizeVariantValue(value) {
  const raw = String(value ?? '').trim();
  if (/^yes$/i.test(raw)) return 'true';
  if (/^no$/i.test(raw)) return 'false';
  return toCamelCase(tokenize(raw));
}

export function normalizeInstanceName(label, mainComponentName) {
  const clean = cleanLabel(label);
  const componentWords = tokenize(String(mainComponentName ?? '').split('/').pop());
  const componentName = toPascalCase(componentWords);
  if (!clean || !/[\p{L}\p{N}]/u.test(clean) || clean.length > 40) {
    return componentName;
  }

  const hasNonLatin = /[^\u0000-\u024f\p{N}\s]/u.test(clean);
  if (hasNonLatin) {
    return clean.endsWith(componentName) ? clean : `${clean}${componentName}`;
  }

  const labelWords = tokenize(clean);
  const componentLower = componentName.toLowerCase();
  const lastWord = labelWords.at(-1) ?? '';
  const baseWords = lastWord === componentLower
    ? labelWords.slice(0, -1)
    : labelWords;
  return `${toCamelCase(baseWords)}${componentName}`;
}

export function uniquifySiblingNames(names) {
  const counts = new Map();
  return names.map((name) => {
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    return count === 1 ? name : `${name}${count}`;
  });
}

function reasonFor(nodeType) {
  if (nodeType === 'SECTION') return 'Section format';
  if (nodeType === 'COMPONENT' || nodeType === 'COMPONENT_SET') {
    return 'PascalCase component';
  }
  if (nodeType === 'INSTANCE') return 'Semantic instance';
  return 'camelCase layer';
}

function proposedName(node, options) {
  if (node.type === 'SECTION') {
    return normalizeSectionName(node.name, { month: options.month });
  }
  return normalizeLayerName(node.name, node.type);
}

export function planNodeRenames(nodes, options = {}) {
  const proposals = [];

  function visitSiblings(siblings) {
    const baseNames = siblings.map((node) => proposedName(node, options));
    const uniqueNames = uniquifySiblingNames(baseNames);

    siblings.forEach((node, index) => {
      const after = uniqueNames[index];
      if (after !== node.name) {
        const uniqueSuffix = after !== baseNames[index]
          ? '; unique among siblings'
          : '';
        proposals.push({
          id: node.id,
          type: node.type,
          before: node.name,
          after,
          reason: `${reasonFor(node.type)}${uniqueSuffix}`,
        });
      }
      if (Array.isArray(node.children) && node.children.length) {
        visitSiblings(node.children);
      }
    });
  }

  visitSiblings(nodes);
  return proposals;
}
