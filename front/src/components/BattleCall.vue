<script setup>
    import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue';
    import { socket } from '../services/socket.js';

    const props = defineProps({
        opponentId: {
            type: String,
            required: true
        }
    });

    const videoElement = ref(null);
    const remoteVideoElement = ref(null);

    const mediaStream = ref(null);
    const remoteStream = ref(null);

    const cameraEnabled = ref(false);
    const microphoneEnabled = ref(false);

    const incomingInvitation = ref(null);
    const callActive = ref(false);
    const callStatus = ref('Sin llamada');
    const errorMessage = ref('');
    const busy = ref(false);

    let peerConnection = null;
    let activeCallId = null;
    let activePeerId = null;
    let pendingCandidates = [];
    let turnIceServers = [];

    const stunUrl = import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302';

    async function toggleMedia(kind) {
        const track = mediaStream.value?.getTracks().find(item => item.kind === kind);

        if (track) {
            track.enabled = !track.enabled;

            if (kind === 'video') cameraEnabled.value = track.enabled;
            if (kind === 'audio') microphoneEnabled.value = track.enabled;

            return;
        }

        busy.value = true;
        errorMessage.value = '';

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: kind === 'audio',
                video: kind === 'video'
            });

            const [newTrack] = stream.getTracks();

            if (!mediaStream.value) {
                mediaStream.value = new MediaStream();
            }

            mediaStream.value.addTrack(newTrack);

            if (peerConnection) {
                peerConnection.addTrack(newTrack, mediaStream.value);
                await createOffer();
            }

            await nextTick();

            if (videoElement.value) {
                videoElement.value.srcObject = mediaStream.value;
            }

            if (kind === 'video') cameraEnabled.value = true;
            if (kind === 'audio') microphoneEnabled.value = true;

        } catch {
            errorMessage.value = 'No se pudo acceder a la cámara o al micrófono.';
        } finally {
            busy.value = false;
        }
    }

    function sendSignal(evento, datos) {
        socket.emit(evento, {
            llamadaId: activeCallId,
            destinatarioId: activePeerId,
            ...datos
        });
    }

    function makePeerConnection() {
        peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: stunUrl },
                ...turnIceServers
            ]
        });

        // Añadir cámara y micrófono a la conexión.
        if (mediaStream.value) {
            mediaStream.value.getTracks().forEach(track => {
                peerConnection.addTrack(track, mediaStream.value);
            });
        }

        // Enviar candidatos ICE al otro jugador.
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                sendSignal('webrtc:ice', {
                    candidato: event.candidate
                });
            }
        };

        // Recibir el vídeo y audio del oponente.
        peerConnection.ontrack = (event) => {
            remoteStream.value = event.streams[0];

            if (remoteVideoElement.value) {
                remoteVideoElement.value.srcObject = remoteStream.value;
            }
        };
    }

    async function applyPendingCandidates() {
        for (const candidate of pendingCandidates) {
            await peerConnection.addIceCandidate(
                new RTCIceCandidate(candidate)
            );
        }

        pendingCandidates = [];
    }

    async function createOffer() {
        if (!peerConnection) {
            makePeerConnection();
        }

        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        sendSignal('webrtc:oferta', {
            oferta: offer
        });
    }

    async function handleOffer(data) {
        activeCallId = data.llamadaId;
        activePeerId = props.opponentId;

        if (!peerConnection) {
            makePeerConnection();
        }

        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(data.oferta)
        );

        await applyPendingCandidates();

        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        sendSignal('webrtc:respuesta', {
            respuesta: answer
        });
    }

    async function handleAnswer(data) {
        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(data.respuesta)
        );

        await applyPendingCandidates();
    }

    async function handleIceCandidate(data) {
        if (!data.candidato) return;

        if (peerConnection && peerConnection.remoteDescription) {
            await peerConnection.addIceCandidate(
                new RTCIceCandidate(data.candidato)
            );
        } else {
            pendingCandidates.push(data.candidato);
        }
    }
    
    function handleInvitation(data) {
        incomingInvitation.value = data;
    }

    function acceptInvitation() {
        if (!incomingInvitation.value) return;

        activeCallId = incomingInvitation.value.llamadaId;
        activePeerId = incomingInvitation.value.remitenteId;

        socket.emit('llamada:responder', {
            llamadaId: activeCallId,
            aceptada: true
        });

        incomingInvitation.value = null;
        callActive.value = true;
        callStatus.value = 'Conectando...';
    }

    function rejectInvitation() {
        if (!incomingInvitation.value) return;

        socket.emit('llamada:responder', {
            llamadaId: incomingInvitation.value.llamadaId,
            aceptada: false
        });

        incomingInvitation.value = null;
    }

    function handleCallResponse(data) {
        if (data.llamadaId !== activeCallId) return;

        if (data.aceptada) {
            callActive.value = true;
            callStatus.value = 'Conectando...';

            createOffer();
        } else {
            callActive.value = false;
            callStatus.value = 'El oponente ha rechazado la llamada.';
        }
    }

    function handleCallState(data) {
        activeCallId = data.llamadaId;
        activePeerId = props.opponentId;

        callStatus.value = data.estado;
    }

    function handleCallError(error) {
        errorMessage.value = error.message || 'Error en la llamada.';
    }

    function handleIceConfig(data) {
        if (data.llamadaId === activeCallId) {
            turnIceServers = data.iceServers || [];
        }
    }

    function startCall() {
        if (!props.opponentId || busy.value || callActive.value) return;

        errorMessage.value = '';
        busy.value = true;

        socket.emit('llamada:solicitar', {
            destinatarioId: props.opponentId
        });

        callStatus.value = 'Llamando al oponente...';
        busy.value = false;
    }

    function stopPreview() {
        if (mediaStream.value) {
            mediaStream.value.getTracks().forEach(track => track.stop());
            mediaStream.value = null;
        }

        if (remoteStream.value) {
            remoteStream.value.getTracks().forEach(track => track.stop());
            remoteStream.value = null;
        }

        if (videoElement.value) {
            videoElement.value.srcObject = null;
        }

        if (remoteVideoElement.value) {
            remoteVideoElement.value.srcObject = null;
        }

        cameraEnabled.value = false;
        microphoneEnabled.value = false;
    }

    function finishCall() {
        if (activeCallId) {
            socket.emit('llamada:finalizar', {
                llamadaId: activeCallId
            });
        }

        if (peerConnection) {
            peerConnection.close();
            peerConnection = null;
        }

        stopPreview();

        activeCallId = null;
        activePeerId = null;
        pendingCandidates = [];

        callActive.value = false;
        incomingInvitation.value = null;
        callStatus.value = 'Sin llamada';
    }

    function handleCallFinished(data) {
        if (data.llamadaId && data.llamadaId !== activeCallId) return;

        if (peerConnection) {
            peerConnection.close();
            peerConnection = null;
        }

        stopPreview();

        activeCallId = null;
        activePeerId = null;
        pendingCandidates = [];

        callActive.value = false;
        incomingInvitation.value = null;
        callStatus.value = 'El oponente ha finalizado la llamada.';
    }
    onMounted(() => {
        socket.on('llamada:invitacion', handleInvitation);
        socket.on('llamada:estado', handleCallState);
        socket.on('llamada:responder', handleCallResponse);
        socket.on('llamada:finalizar', handleCallFinished);
        socket.on('llamada:error', handleCallError);
        socket.on('webrtc:oferta', handleOffer);
        socket.on('webrtc:respuesta', handleAnswer);
        socket.on('webrtc:ice', handleIceCandidate);
        socket.on('webrtc:ice-config', handleIceConfig);
    });

    onBeforeUnmount(() => {
        socket.off('llamada:invitacion', handleInvitation);
        socket.off('llamada:estado', handleCallState);
        socket.off('llamada:responder', handleCallResponse);
        socket.off('llamada:finalizar', handleCallFinished);
        socket.off('llamada:error', handleCallError);
        socket.off('webrtc:oferta', handleOffer);
        socket.off('webrtc:respuesta', handleAnswer);
        socket.off('webrtc:ice', handleIceCandidate);
        socket.off('webrtc:ice-config', handleIceConfig);

        finishCall();
    });
</script>
<template>
    <section class="battle-call">

        <div class="call-actions">
            <div
                v-if="!callActive && !incomingInvitation"
                class="control-group"
            >
                <button
                    class="control-button icon-button call-button"
                    type="button"
                    :disabled="busy"
                    aria-label="Llamar al oponente"
                    title="Llamar al oponente"
                    @click="startCall"
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M15 10.5V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3.5l6 4v-11l-6 4Z" />
                    </svg>
                </button>
                <span>Llamar</span>
            </div>

            <div v-if="incomingInvitation" class="invitation">
                <p>El oponente quiere hacer una videollamada.</p>

                <button @click="acceptInvitation">Aceptar</button>
                <button @click="rejectInvitation">Rechazar</button>
            </div>

            <div v-if="callActive" class="control-group">
                <button
                    class="control-button icon-button inactive"
                    type="button"
                    @click="finishCall"
                    title="Finalizar llamada"
                    aria-label="Finalizar llamada"
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 9c-2.2 0-4.3.4-6.2 1.2L3 7.4C2.5 6.9 1.7 6.9 1.2 7.4l-1 1c-.5.5-.5 1.3 0 1.8l3.5 3.5c.5.5 1.3.5 1.8 0l1.3-1.3c3.3-1.4 7.1-1.4 10.4 0l1.3 1.3c.5.5 1.3.5 1.8 0l3.5-3.5c.5-.5.5-1.3 0-1.8l-1-1c-.5-.5-1.3-.5-1.8 0l-2.8 2.8C16.3 9.4 14.2 9 12 9Z" />
                    </svg>
                </button>
                <span>Colgar</span>
            </div>
        </div>

        <div
            class="battle-layout"
            :class="{ 'call-active': callActive }"
        >

            <!-- TU CÁMARA Y CONTROLES -->
            <aside v-if="callActive" class="video-panel">
                <h3>Tu cámara</h3>

                <video
                    ref="videoElement"
                    autoplay
                    muted
                    playsinline
                ></video>

                <div class="media-controls">
                    <div class="control-group">
                        <button
                            class="control-button icon-button"
                            :class="{ inactive: !microphoneEnabled }"
                            type="button"
                            :disabled="busy"
                            :aria-pressed="microphoneEnabled"
                            :aria-label="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'"
                            :title="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'"
                            @click="toggleMedia('audio')"
                        >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2Z" />
                                <path v-if="!microphoneEnabled" d="m4 4 16 16" class="icon-slash" />
                            </svg>
                        </button>
                        <span>Micrófono</span>
                    </div>

                    <div class="control-group">
                        <button
                            class="control-button icon-button"
                            :class="{ inactive: !cameraEnabled }"
                            type="button"
                            :disabled="busy"
                            :aria-pressed="cameraEnabled"
                            :aria-label="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'"
                            :title="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'"
                            @click="toggleMedia('video')"
                        >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <rect x="3" y="6" width="12" height="12" rx="2" />
                                <path d="m15 10 6-3v10l-6-3Z" />
                                <path v-if="!cameraEnabled" d="m4 4 16 16" class="icon-slash" />
                            </svg>
                        </button>
                        <span>Cámara</span>
                    </div>
                </div>
            </aside>

            <!-- AQUÍ IRÁN LOS DOS TABLEROS -->
            <div class="board-area">
                <slot></slot>
            </div>

            <!-- CÁMARA DEL RIVAL -->
            <aside v-if="callActive" class="video-panel">
                <h3>Cámara del rival</h3>

                <video
                    ref="remoteVideoElement"
                    autoplay
                    playsinline
                ></video>
            </aside>

        </div>

        <p class="call-status">{{ callStatus }}</p>

        <p v-if="errorMessage" class="call-error">
            {{ errorMessage }}
        </p>

    </section>
</template>
<style scoped>
    .battle-call {
        margin: 15px auto;
        padding: 10px 0;
        max-width: 100%;
        background: transparent;
        border: none;
        border-radius: 12px;
        text-align: center;
        color: white;
    }

    .call-actions {
        display: flex;
        justify-content: center;
        gap: 10px;
        flex-wrap: wrap;
    }

    .control-group {
        display: grid;
        justify-items: center;
        gap: 6px;
        color: #a7b8d0;
        font-size: 12px;
    }

    .media-controls button {
        min-height: 42px;
        padding: 8px 12px;
        border: 1px solid rgba(138, 160, 192, 0.25);
        border-radius: 9px;
        color: #dceaff;
        background: rgba(5, 6, 15, 0.55);
        cursor: pointer;
        transition: transform 160ms ease, border-color 160ms ease, background 160ms ease;
    }

    .media-controls button:hover:not(:disabled) {
        transform: translateY(-1px);
        border-color: rgba(0, 229, 255, 0.5);
        background: rgba(0, 229, 255, 0.08);
    }

    .media-controls button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    .icon-button svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
    }

    .icon-button .icon-slash {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
    }

    .control-button.inactive {
        color: #f2c8d0;
        border-color: rgba(255, 96, 116, 0.28);
        background: rgba(111, 21, 43, 0.2);
    }

    .battle-call button {
        padding: 9px 14px;
        border: none;
        border-radius: 7px;
        cursor: pointer;
        background: #2563eb;
        color: white;
    }

    .battle-call button:hover {
        background: #1d4ed8;
    }

    .battle-call button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .invitation {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        flex-wrap: wrap;
    }

    .call-status {
        font-size: 13px;
        color: #cbd5e1;
    }

    .call-error {
        color: #f87171;
        font-size: 13px;
    }

    .battle-layout {
        display: grid;
        grid-template-columns: 200px auto 200px;
        align-items: center;
        justify-content: center;
        gap: 20px;
    }
    .battle-layout:not(.call-active) {
        display: block;
    }

    .video-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
    }

    .video-panel h3 {
        color: #7dd3fc;
        font-size: 14px;
        margin: 0;
    }

    .video-panel video {
        width: 190px;
        height: 145px;
        object-fit: cover;
        background: #0f172a;
        border: 1px solid #1e4968;
        border-radius: 10px;
    }

    .board-area {
        display: flex;
        justify-content: center;
    }

    .board-area :deep(.tableros) {
        margin: 0;
        gap: 20px;
    }

    .media-controls {
        display: flex;
        justify-content: center;
        gap: 12px;
    }

    @media (max-width: 1100px) {
        .battle-layout {
            grid-template-columns: 1fr;
        }

        .board-area {
            order: 1;
        }

        .video-panel {
            order: 2;
        }
    }
    .battle-call .control-group .icon-button {
        display: grid;
        width: 48px;
        height: 48px;
        min-height: 48px;
        padding: 12px;
        place-items: center;
        border-radius: 50%;
    }

    .battle-call .call-button {
        color: #86efac;
        border: 1px solid rgba(34, 197, 94, 0.45);
        background: rgba(22, 101, 52, 0.2);
    }

    .battle-call .call-button:hover:not(:disabled) {
        border-color: #22c55e;
        background: rgba(22, 163, 74, 0.3);
        transform: translateY(-2px);
    }
</style>