export function operationError(error: unknown, action: string): string {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code).split('/').pop() : '';
    if (code === 'permission-denied') return 'Firebase no permite ' + action + ' con esta cuenta.';
    if (code === 'unavailable' || code === 'deadline-exceeded' || code === 'network-request-failed')
        return 'No hay conexión con Firebase. Vuelve a intentarlo.';
    return 'No se pudo ' + action + '. Vuelve a intentarlo.';
}
