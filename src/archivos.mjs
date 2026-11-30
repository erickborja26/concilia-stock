const lenguajes = new Map(
  Object.entries({
    js: "javascript",
    cjs: "javascript",
    mjs: "javascript",
    jsx: "jsx",
    ts: "typescript",
    cts: "typescript",
    mts: "typescript",
    tsx: "tsx",
    java: "java",
    py: "python",
    json: "json",
  }),
);
export const nombres = {
  javascript: "JavaScript",
  jsx: "JSX",
  typescript: "TypeScript",
  tsx: "TSX",
  java: "Java",
  python: "Python",
  json: "JSON",
};
export const maxBytes = 192 * 1024;
export const maxArchivos = 64;
const excluidos = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  "target",
  "coverage",
]);
export function lenguajeDe(ruta) {
  const extension = /\.([a-z0-9]+)$/i.exec(ruta.split("/").pop());
  return extension && lenguajes.get(extension[1].toLowerCase());
}
export function omitir(ruta) {
  return (
    ruta.split("/").some((p) => excluidos.has(p)) ||
    /(?:\.min\.js|(?:^|\/)package-lock\.json)$/i.test(ruta)
  );
}
