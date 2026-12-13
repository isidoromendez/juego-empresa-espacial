/** Notas del dueño sobre una persona (legajo). Las reglas de Firestore validan lo mismo: 1 a 500 caracteres. */
export const MAXIMO_DE_NOTA = 500;

/** Texto listo para guardar, o `null` si no sirve (vacío o demasiado largo). */
export function textoDeNota(crudo: string): string | null {
  const t = crudo.trim();
  return t.length >= 1 && t.length <= MAXIMO_DE_NOTA ? t : null;
}
