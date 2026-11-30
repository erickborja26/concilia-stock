import { analizar } from "./motor/analizador.mjs";
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ resultado: await analizar(data.ruta, data.codigo) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
