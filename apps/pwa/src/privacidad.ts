/**
 * Aviso de privacidad (decidido por Isidoro, 18/12/2026). Es solo un aviso: no hay casilla ni forma de rechazarlo.
 * Tiene que dejar claro tres cosas: no se toma ningún dato personal, es solo para mejorar el juego y sirve
 * especialmente para detectar situaciones que el juego no contempla. Coincide con lo que hace la bandeja de casos
 * no cubiertos (docs/decisiones.md, paso 9).
 */
export const TITULO_DE_PRIVACIDAD = 'Privacidad';

export const TEXTO_DE_PRIVACIDAD = [
  'Light Delay no toma ningún dato personal de lo que hacés en el juego para este fin.',
  'Para mejorar el juego, a veces los miembros de tu equipo detectan situaciones que el juego todavía no contempla. Cuando eso pasa, se anota de forma anónima un aviso muy general (por ejemplo, "algo de riesgo, por clima espacial") y cuántas partidas distintas lo encontraron. No se guarda tu nombre, tu cuenta, tus conversaciones, tus montos ni nada que permita saber que fuiste vos.',
  'Sirve solo para ampliar lo que el juego sabe hacer y, sobre todo, para detectar situaciones no contempladas. Es un aviso informativo: no hay nada que activar ni desactivar.',
] as const;
