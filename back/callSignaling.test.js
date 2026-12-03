const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCallSignaling } = require('./callSignaling');

function createFixture() {
    const sockets = new Map();
    const io = {
        to: (id) => ({
            emit: (event, data) => sockets.get(id)?.emit(event, data)
        })
    };
    const users = new Map([
        ['a', { nom: 'Ana' }],
        ['b', { nom: 'Biel' }],
        ['c', { nom: 'Cris' }]
    ]);

    function addSocket(id) {
        const handlers = new Map();
        const socket = {
            id,
            received: [],
            on: (event, handler) => handlers.set(event, handler),
            emit(event, data) {
                this.received.push({ event, data });
            },
            receive(event, data) {
                handlers.get(event)?.(data);
            }
        };
        sockets.set(id, socket);
        return socket;
    }

    const signaling = createCallSignaling(io, users);
    const a = addSocket('a');
    const b = addSocket('b');
    const c = addSocket('c');
    [a, b, c].forEach((socket) => signaling.register(socket));
    return { a, b, c, signaling };
}

test('routes invitation, WebRTC signaling, and hangup to call participants', () => {
    const { a, b } = createFixture();
    a.receive('llamada:solicitar', { destinatarioId: 'b' });

    const invitation = b.received.find(({ event }) => event === 'llamada:invitacion').data;
    assert.equal(invitation.nombreRemitente, 'Ana');
    const llamadaId = invitation.llamadaId;

    b.receive('llamada:responder', { llamadaId, aceptada: true });
    a.receive('webrtc:oferta', {
        llamadaId,
        oferta: { type: 'offer', sdp: 'offer-sdp' }
    });
    assert.equal(b.received.find(({ event }) => event === 'webrtc:oferta').data.oferta.sdp, 'offer-sdp');

    b.receive('webrtc:respuesta', {
        llamadaId,
        respuesta: { type: 'answer', sdp: 'answer-sdp' }
    });
    assert.equal(a.received.find(({ event }) => event === 'webrtc:respuesta').data.respuesta.sdp, 'answer-sdp');

    a.receive('webrtc:ice', { llamadaId, candidato: { candidate: 'candidate:1' } });
    assert.equal(b.received.find(({ event }) => event === 'webrtc:ice').data.candidato.candidate, 'candidate:1');

    b.receive('llamada:finalizar', { llamadaId });
    assert.equal(a.received.at(-1).event, 'llamada:finalizar');
    assert.equal(a.received.at(-1).data.motivo, 'finalizada');
});

test('rejects signaling from non-participants and cleans up on disconnect', () => {
    const { a, b, c, signaling } = createFixture();
    a.receive('llamada:solicitar', { destinatarioId: 'b' });
    const llamadaId = b.received.find(({ event }) => event === 'llamada:invitacion').data.llamadaId;

    c.receive('webrtc:oferta', {
        llamadaId,
        oferta: { type: 'offer', sdp: 'forged-sdp' }
    });
    assert.equal(c.received.at(-1).data.code, 'no_participante');

    c.receive('llamada:solicitar', { destinatarioId: 'b' });
    assert.equal(c.received.at(-1).data.code, 'ocupado');

    signaling.disconnect('a');
    assert.equal(b.received.at(-1).event, 'llamada:finalizar');
    assert.equal(b.received.at(-1).data.motivo, 'desconexion');
});

test('notifies the caller when an invitation is rejected', () => {
    const { a, b } = createFixture();
    a.receive('llamada:solicitar', { destinatarioId: 'b' });
    const llamadaId = b.received.find(({ event }) => event === 'llamada:invitacion').data.llamadaId;

    b.receive('llamada:responder', { llamadaId, aceptada: false });
    assert.equal(a.received.at(-1).event, 'llamada:responder');
    assert.equal(a.received.at(-1).data.aceptada, false);
});
