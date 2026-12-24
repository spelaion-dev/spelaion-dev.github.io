// The colors the apps give to code (the editor's, in both themes), for the docs' code blocks.
const theme = (name, type, bg, fg, c) => ({
  name, type,
  colors: { 'editor.background': bg, 'editor.foreground': fg },
  tokenColors: [
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: c.comment, fontStyle: 'italic' } },
    { scope: ['keyword', 'storage', 'support.type', 'keyword.other'], settings: { foreground: c.keyword } },
    { scope: ['string', 'punctuation.definition.string'], settings: { foreground: c.string } },
    { scope: ['constant.numeric', 'support.function', 'entity.name.function', 'entity.name.command'], settings: { foreground: c.literal } },
    { scope: ['constant.language', 'constant.other'], settings: { foreground: c.bool } },
    { scope: ['support.type.property-name', 'entity.name.tag', 'variable.other.key', 'entity.other.attribute-name', 'meta.property-name'], settings: { foreground: c.key } },
    { scope: ['keyword.operator', 'punctuation'], settings: { foreground: fg } },
  ],
});
export const codeThemes = [
  theme('spelaion-dark', 'dark', '#0e1629', '#f1ece1', { comment: '#8b93a5', keyword: '#c792ea', string: '#e6a19b', literal: '#83c995', bool: '#c4b5fd', key: '#8ab4ff' }),
  theme('spelaion-light', 'light', '#ffffff', '#17233f', { comment: '#626875', keyword: '#770088', string: '#a11111', literal: '#116644', bool: '#7c3aed', key: '#1d4ed8' }),
];
