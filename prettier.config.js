// Prettier's default style, written out so that it wins over personal editor
// settings (the VS Code extension uses those when a project has no config)
// and over any Prettier config in a parent folder. Without it, format-on-save
// can drift from CI's `npm run format:check`.

/** @type {import("prettier").Config} */
export default {};
