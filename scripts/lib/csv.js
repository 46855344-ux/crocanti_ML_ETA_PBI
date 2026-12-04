'use strict';

// Parser CSV mínimo con soporte de comillas dobles y saltos CRLF.
// Se usa para leer los archivos de powerbi/datos/historico/.
function parsearCsv(texto) {
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;
    for (let i = 0; i < texto.length; i += 1) {
        const c = texto[i];
        if (entreComillas) {
            if (c === '"') {
                if (texto[i + 1] === '"') {
                    campo += '"';
                    i += 1;
                } else {
                    entreComillas = false;
                }
            } else {
                campo += c;
            }
        } else if (c === '"') {
            entreComillas = true;
        } else if (c === ',') {
            fila.push(campo);
            campo = '';
        } else if (c === '\n') {
            fila.push(campo);
            filas.push(fila);
            fila = [];
            campo = '';
        } else if (c === '\r') {
            // Se ignora; el salto real es \n.
        } else {
            campo += c;
        }
    }
    if (campo !== '' || fila.length) {
        fila.push(campo);
        filas.push(fila);
    }
    if (!filas.length) return [];
    const encabezados = filas[0].map((h) => h.replace(/^\uFEFF/, ''));
    return filas.slice(1).filter((f) => f.length > 1 || f[0] !== '').map((f) => {
        const objeto = {};
        encabezados.forEach((h, indice) => {
            objeto[h] = f[indice] === undefined ? '' : f[indice];
        });
        return objeto;
    });
}

module.exports = { parsearCsv };
