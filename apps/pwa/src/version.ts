/** La versión de la app que está cargada (fecha del build y commit). En desarrollo y en las pruebas no hay build: se muestra "desarrollo". */
export const VERSION_DE_LA_APP: string = typeof __VERSION_DE_LA_APP__ === 'string' ? __VERSION_DE_LA_APP__ : 'desarrollo';
