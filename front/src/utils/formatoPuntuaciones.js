export function formatearTiempo(milisegundos, incluirMilisegundos = false) {
    const minutos = Math.floor(milisegundos / 60000);
    const segundos = Math.floor(milisegundos / 1000) % 60;
    const tiempo = `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;

    if (!incluirMilisegundos) {
        return tiempo;
    }

    return `${tiempo}.${(milisegundos % 1000).toString().padStart(3, '0')}`;
}
