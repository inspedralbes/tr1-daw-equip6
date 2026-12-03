const { createHmac, randomUUID } = require('crypto');

const INVITATION_TIMEOUT_MS = 30_000;

function createCallSignaling(io, users, options = {}) {
    const turnUrls = options.turnUrls || [];
    const turnSecret = options.turnSecret || '';
    const credentialTtlSeconds = options.credentialTtlSeconds === undefined
        ? 3600
        : options.credentialTtlSeconds;
    const now = options.now || Date.now;

    if (!Array.isArray(turnUrls) || turnUrls.some((url) => (
        typeof url !== 'string' || !/^turns?:/.test(url)
    ))) {
        throw new TypeError('TURN_URLS must contain valid turn: or turns: URLs.');
    }
    if (Boolean(turnUrls.length) !== Boolean(turnSecret)) {
        throw new Error('TURN_URLS and TURN_SHARED_SECRET must be configured together.');
    }
    if (!Number.isInteger(credentialTtlSeconds) || credentialTtlSeconds <= 0) {
        throw new TypeError('TURN_CREDENTIAL_TTL_SECONDS must be a positive integer.');
    }
    if (typeof now !== 'function') {
        throw new TypeError('The TURN credential clock must be a function.');
    }

    const calls = new Map();
    const callBySocket = new Map();

    // Firma credenciales temporales compatibles con la autenticacion REST de Coturn.
    function createTurnIceServers(callId) {
        if (turnUrls.length === 0) return [];

        const username = `${Math.floor(now() / 1000) + credentialTtlSeconds}:${callId}`;
        const credential = createHmac('sha1', turnSecret)
            .update(username)
            .digest('base64');

        return [{ urls: turnUrls, username, credential }];
    }

    function emitError(socket, code, message) {
        socket.emit('llamada:error', { code, message });
    }

    function clearCall(call) {
        clearTimeout(call.timeout);
        calls.delete(call.id);
        callBySocket.delete(call.callerId);
        callBySocket.delete(call.calleeId);
    }

    function finishCall(call, reason, recipients) {
        clearCall(call);
        recipients.forEach((socketId) => {
            io.to(socketId).emit('llamada:finalizar', {
                llamadaId: call.id,
                motivo: reason
            });
        });
    }

    function findCall(socket, data, status = 'active') {
        if (!users.has(socket.id)) {
            emitError(socket, 'no_registrado', 'Regístrate en el lobby antes de llamar.');
            return null;
        }

        if (!data || typeof data.llamadaId !== 'string') {
            emitError(socket, 'datos_invalidos', 'La llamada indicada no es válida.');
            return null;
        }

        const call = calls.get(data.llamadaId);
        if (!call) {
            emitError(socket, 'llamada_no_disponible', 'La llamada ya no está disponible.');
            return null;
        }

        if (socket.id !== call.callerId && socket.id !== call.calleeId) {
            emitError(socket, 'no_participante', 'No formas parte de esta llamada.');
            return null;
        }

        if (call.status !== status) {
            emitError(socket, 'llamada_no_disponible', 'La llamada ya no está disponible.');
            return null;
        }

        return call;
    }

    function register(socket) {
        socket.on('llamada:solicitar', (data) => {
            const destinatarioId = data && data.destinatarioId;
            if (!users.has(socket.id)) {
                emitError(socket, 'no_registrado', 'Regístrate en el lobby antes de llamar.');
                return;
            }
            if (typeof destinatarioId !== 'string' || destinatarioId === socket.id) {
                emitError(socket, 'destinatario_invalido', 'El destinatario no es válido.');
                return;
            }

            const destinatario = users.get(destinatarioId);
            if (!destinatario) {
                emitError(socket, 'destinatario_desconectado', 'Ese jugador ya no está conectado.');
                return;
            }
            if (callBySocket.has(socket.id) || callBySocket.has(destinatarioId)) {
                emitError(socket, 'ocupado', 'Uno de los jugadores ya está en otra llamada.');
                return;
            }

            const call = {
                id: randomUUID(),
                callerId: socket.id,
                calleeId: destinatarioId,
                status: 'pending',
                timeout: null
            };
            calls.set(call.id, call);
            callBySocket.set(call.callerId, call.id);
            callBySocket.set(call.calleeId, call.id);
            call.timeout = setTimeout(() => {
                if (calls.get(call.id) !== call) return;
                finishCall(call, 'sin_respuesta', [call.callerId, call.calleeId]);
            }, INVITATION_TIMEOUT_MS);

            socket.emit('llamada:estado', {
                llamadaId: call.id,
                estado: 'invitando'
            });
            io.to(destinatarioId).emit('llamada:invitacion', {
                llamadaId: call.id,
                remitenteId: socket.id,
                nombreRemitente: users.get(socket.id).nom
            });
        });

        socket.on('llamada:responder', (data) => {
            const call = findCall(socket, data, 'pending');
            if (!call) return;
            if (socket.id !== call.calleeId || typeof data.aceptada !== 'boolean') {
                emitError(socket, 'respuesta_invalida', 'No se puede responder a esta invitación.');
                return;
            }

            if (!data.aceptada) {
                clearCall(call);
                io.to(call.callerId).emit('llamada:responder', {
                    llamadaId: call.id,
                    aceptada: false
                });
                return;
            }

            clearTimeout(call.timeout);
            call.timeout = null;
            call.status = 'active';
            const iceServers = createTurnIceServers(call.id);
            if (iceServers.length > 0) {
                [call.callerId, call.calleeId].forEach((socketId) => {
                    io.to(socketId).emit('webrtc:ice-config', {
                        llamadaId: call.id,
                        iceServers
                    });
                });
            }
            io.to(call.callerId).emit('llamada:responder', {
                llamadaId: call.id,
                aceptada: true
            });
        });

        socket.on('webrtc:oferta', (data) => {
            const call = findCall(socket, data);
            if (!call) return;
            if (socket.id !== call.callerId || !isDescription(data.oferta, 'offer')) {
                emitError(socket, 'oferta_invalida', 'La oferta WebRTC no es válida.');
                return;
            }
            io.to(call.calleeId).emit('webrtc:oferta', {
                llamadaId: call.id,
                oferta: data.oferta
            });
        });

        socket.on('webrtc:respuesta', (data) => {
            const call = findCall(socket, data);
            if (!call) return;
            if (socket.id !== call.calleeId || !isDescription(data.respuesta, 'answer')) {
                emitError(socket, 'respuesta_invalida', 'La respuesta WebRTC no es válida.');
                return;
            }
            io.to(call.callerId).emit('webrtc:respuesta', {
                llamadaId: call.id,
                respuesta: data.respuesta
            });
        });

        socket.on('webrtc:ice', (data) => {
            const call = findCall(socket, data);
            if (!call || !isIceCandidate(data.candidato)) {
                if (call) emitError(socket, 'candidato_invalido', 'El candidato ICE no es válido.');
                return;
            }
            const destinatarioId = socket.id === call.callerId ? call.calleeId : call.callerId;
            io.to(destinatarioId).emit('webrtc:ice', {
                llamadaId: call.id,
                candidato: data.candidato
            });
        });

        socket.on('llamada:finalizar', (data) => {
            const call = findCall(socket, data, calls.get(data?.llamadaId)?.status);
            if (!call) return;
            const destinatarioId = socket.id === call.callerId ? call.calleeId : call.callerId;
            finishCall(call, 'finalizada', [destinatarioId]);
        });
    }

    function disconnect(socketId) {
        const callId = callBySocket.get(socketId);
        const call = calls.get(callId);
        if (!call) return;

        const destinatarioId = socketId === call.callerId ? call.calleeId : call.callerId;
        finishCall(call, 'desconexion', [destinatarioId]);
    }

    return { register, disconnect };
}

function isDescription(description, expectedType) {
    return description
        && description.type === expectedType
        && typeof description.sdp === 'string'
        && description.sdp.length <= 100_000;
}

function isIceCandidate(candidate) {
    return candidate
        && typeof candidate.candidate === 'string'
        && candidate.candidate.length <= 10_000;
}

module.exports = { createCallSignaling };
