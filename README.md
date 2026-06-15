# Quick Naming Plugin

A fast, selection-aware Figma plugin for reviewing and renaming Pages, Sections, layers, components, instances, component properties, and variant values.

The plugin adapts its controls to the current selection, previews every proposed change, and lets you edit the result before applying it. When nothing is selected, it can optimize the current Page or the full file in one pass.

## Features

- Context-aware controls for Sections, components, instances, and ordinary layers.
- Page, current-Page, and full-file batch naming when no object is selected.
- Editable rename preview before applying changes.
- One-step undo for the latest plugin operation.
- Internal descendant layers are opt-in, so the default action only changes directly selected objects.
- Duplicate sibling names receive stable numeric suffixes.
- No network access and no document data leaves Figma.

## Naming Rules

### Pages

```text
{emoji} {sequence} · {range} · {topic}
```

Example: `📦 01 · Product · Checkout`

The Cover Page is normalized to `📑 00 · Cover · Index`. During full-file optimization, Pages that cannot be inferred reliably are skipped and reported as warnings.

### Sections

```text
{feature or scene} · {YYYY.MM} · {summary}
```

Example: `Checkout · 2026.06 · Payment states`

### Layers and Components

- Components and Component Sets use `PascalCase`.
- Ordinary layers use semantic `camelCase`.
- Common abbreviations such as `btn`, `img`, and `bg` are expanded.
- Repeated sibling names become `icon`, `icon2`, `icon3`, and so on.

### Component Properties and Values

- Property names use `camelCase`.
- Boolean properties preserve readable prefixes such as `hasStartIcon` and `showPrice`.
- Variant values use `camelCase`; `Yes` and `No` become `true` and `false`.
- Colliding normalized values are reported instead of applied.
- Variant combination names are protected from ordinary layer renaming.

### Instances

An instance name can use its visible label as a semantic prefix followed by its Component Set name.

```text
Confirm publish + Button -> confirmPublishButton
确认发布 + Button -> 确认发布Button
```

Variant property combinations such as `State=Default, Size=Large` are never appended to instance names.

## Local Development

```bash
npm install
npm run check
```

In Figma Desktop, choose `Plugins > Development > Import plugin from manifest...` and select `manifest.json`.

After source changes, run `npm run build`, then close and reopen the development plugin in Figma. Re-importing is only necessary if the project or manifest path changes.

## Project Structure

- `src/code.js`: Figma runtime and selection-aware workflow.
- `src/naming-core.mjs`: naming rules and pure transformations.
- `src/figma-adapter.js`: Figma node reads, writes, and undo snapshots.
- `src/ui.html`: plugin interface.
- `test/`: behavior and manifest tests.

## Privacy

The manifest blocks all network access with `allowedDomains: ["none"]`. The plugin only reads and updates the currently open Figma document.

## License

MIT
