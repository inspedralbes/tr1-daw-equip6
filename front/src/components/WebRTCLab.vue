<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const videoElement = ref(null);
const remoteVideoElement = ref(null);
const mediaStream = ref(null);
const remoteStream = ref(null);
const cameraEnabled = ref(false);
const microphoneEnabled = ref(false);
const busy = ref(false);
const errorMessage = ref('');
const callStatus = ref('Sin llamada');
const callActive = ref(false);
const channelReady = ref(false);
const peers = ref([]);
const selectedPeerId = ref('');

const tabId = createId();
const canStartCall = computed(() => {
  const isChannelReady = channelReady.value;
  const hasMediaStream = Boolean(mediaStream.value);
  const peerId = selectedPeerId.value;
  const isCallActive = callActive.value;
  return Boolean(
    isChannelReady
    && hasMediaStream
    && peerId
    && tabId.localeCompare(peerId) < 0
    && !isCallActive
  );
});

let channel = null;
let peerConnection = null;
let activeCallId = null;
let activePeerId = null;
let pendingCandidates = [];
let queuedLocalCandidates = [];
let localCandidatesReady = false;

function createId() {
  return globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sendSignal(type, to, callId, payload = {}) {
  channel?.postMessage({ type, from: tabId, to, callId, payload });
}

function announcePresence() {
  channel?.postMessage({ type: 'hello', from: tabId });
}

function announceDeparture() {
  channel?.postMessage({ type: 'bye', from: tabId });
}

function addPeer(id) {
  if (id === tabId || peers.value.some((peer) => peer.id === id)) return;
  peers.value = [...peers.value, { id, label: `Pestaña ${id.slice(0, 6)}` }];
  if (!selectedPeerId.value) selectedPeerId.value = id;
}

function removePeer(id) {
  peers.value = peers.value.filter((peer) => peer.id !== id);
  if (selectedPeerId.value === id) selectedPeerId.value = '';
  if (activePeerId === id) finishCall(false, 'La otra pestaña se ha cerrado.');
}

function makePeerConnection(peerId, callId) {
  queuedLocalCandidates = [];
  localCandidatesReady = false;
  const connection = new RTCPeerConnection({ iceServers: [] });
  mediaStream.value.getTracks().forEach((track) => {
    connection.addTrack(track, mediaStream.value);
  });
  connection.onicecandidate = ({ candidate }) => {
    if (peerConnection !== connection || !candidate) return;
    const data = candidate.toJSON();
    if (localCandidatesReady) sendSignal('candidate', peerId, callId, { candidate: data });
    else queuedLocalCandidates.push(data);
  };
  connection.ontrack = ({ streams }) => {
    remoteStream.value = streams[0] || null;
    if (remoteVideoElement.value) remoteVideoElement.value.srcObject = remoteStream.value;
  };
  connection.onconnectionstatechange = () => {
    if (peerConnection !== connection) return;
    if (connection.connectionState === 'connected') callStatus.value = 'Llamada conectada';
    if (connection.connectionState === 'disconnected') callStatus.value = 'Conexión interrumpida';
    if (connection.connectionState === 'failed') {
      finishCall(false, 'No se pudo establecer la conexión entre pestañas.');
    }
  };
  return connection;
}

function sendQueuedCandidates(peerId, callId) {
  localCandidatesReady = true;
  queuedLocalCandidates.forEach((candidate) => {
    sendSignal('candidate', peerId, callId, { candidate });
  });
  queuedLocalCandidates = [];
}

async function applyPendingCandidates() {
  for (const candidate of pendingCandidates) {
    await peerConnection.addIceCandidate(candidate);
  }
  pendingCandidates = [];
}

async function handleSignal({ data }) {
  if (!data || data.from === tabId) return;

  if (data.type === 'hello') {
    addPeer(data.from);
    channel.postMessage({ type: 'presence', from: tabId, to: data.from });
    return;
  }
  if (data.type === 'presence' && data.to === tabId) {
    addPeer(data.from);
    return;
  }
  if (data.type === 'bye') {
    removePeer(data.from);
    return;
  }
  if (data.to !== tabId) return;

  if (data.type === 'offer') {
    if (!mediaStream.value) {
      sendSignal('unavailable', data.from, data.callId);
      return;
    }
    if (activeCallId) {
      sendSignal('busy', data.from, data.callId);
      return;
    }

    activeCallId = data.callId;
    activePeerId = data.from;
    callActive.value = true;
    callStatus.value = 'Conectando…';
    peerConnection = makePeerConnection(data.from, data.callId);
    await peerConnection.setRemoteDescription(data.payload.description);
    await applyPendingCandidates();
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    sendSignal('answer', data.from, data.callId, {
      description: {
        type: peerConnection.localDescription.type,
        sdp: peerConnection.localDescription.sdp,
      },
    });
    sendQueuedCandidates(data.from, data.callId);
    return;
  }

  if (data.callId !== activeCallId) return;
  if (data.type === 'answer') {
    await peerConnection.setRemoteDescription(data.payload.description);
    await applyPendingCandidates();
  } else if (data.type === 'candidate') {
    const candidate = new RTCIceCandidate(data.payload.candidate);
    if (peerConnection.remoteDescription) {
      await peerConnection.addIceCandidate(candidate);
    } else {
      pendingCandidates.push(candidate);
    }
  } else if (data.type === 'hangup') {
    finishCall(false, 'La otra pestaña ha finalizado la llamada.');
  } else if (data.type === 'busy') {
    finishCall(false, 'La otra pestaña ya está en una llamada.');
  } else if (data.type === 'unavailable') {
    finishCall(false, 'Activa la cámara y el micrófono en la otra pestaña.');
  }
}

async function startCall() {
  if (!canStartCall.value) return;
  activeCallId = createId();
  activePeerId = selectedPeerId.value;
  callActive.value = true;
  callStatus.value = 'Llamando…';
  errorMessage.value = '';

  try {
    peerConnection = makePeerConnection(activePeerId, activeCallId);
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendSignal('offer', activePeerId, activeCallId, {
      description: {
        type: peerConnection.localDescription.type,
        sdp: peerConnection.localDescription.sdp,
      },
    });
    sendQueuedCandidates(activePeerId, activeCallId);
  } catch (error) {
    finishCall(false, 'No se pudo iniciar la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

function finishCall(notifyPeer = true, status = 'Sin llamada') {
  if (notifyPeer && activeCallId && activePeerId) {
    sendSignal('hangup', activePeerId, activeCallId);
  }
  peerConnection?.close();
  peerConnection = null;
  activeCallId = null;
  activePeerId = null;
  callActive.value = false;
  pendingCandidates = [];
  queuedLocalCandidates = [];
  localCandidatesReady = false;
  remoteStream.value = null;
  if (remoteVideoElement.value) remoteVideoElement.value.srcObject = null;
  callStatus.value = status;
}

async function enableTrack(kind) {
  if (!navigator.mediaDevices?.getUserMedia) {
    errorMessage.value = 'Este navegador no permite acceder a los dispositivos.';
    return;
  }

  busy.value = true;
  errorMessage.value = '';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: kind === 'audio',
      video: kind === 'video',
    });
    const [track] = stream.getTracks();

    if (!mediaStream.value) mediaStream.value = new MediaStream();
    mediaStream.value.addTrack(track);
    videoElement.value.srcObject = mediaStream.value;
    if (kind === 'video') cameraEnabled.value = true;
    if (kind === 'audio') microphoneEnabled.value = true;
  } catch (error) {
    const messages = {
      NotAllowedError: 'Permite el acceso al dispositivo para continuar.',
      NotFoundError: 'No se encontró el dispositivo solicitado.',
      NotReadableError: 'El dispositivo está siendo usado por otra aplicación.',
      OverconstrainedError: 'No se pudo iniciar el dispositivo solicitado.',
    };
    errorMessage.value = messages[error?.name]
      || `No se pudo activar el dispositivo${error?.message ? `: ${error.message}` : '.'}`;
  } finally {
    busy.value = false;
  }
}

async function toggleTrack(kind) {
  const track = mediaStream.value?.getTracks().find((item) => item.kind === kind);
  if (!track) {
    await enableTrack(kind);
    return;
  }

  track.enabled = !track.enabled;
  if (kind === 'video') cameraEnabled.value = track.enabled;
  if (kind === 'audio') microphoneEnabled.value = track.enabled;
}

function stopPreview(notifyPeer = true) {
  finishCall(notifyPeer);
  mediaStream.value?.getTracks().forEach((track) => track.stop());
  mediaStream.value = null;
  if (videoElement.value) videoElement.value.srcObject = null;
  cameraEnabled.value = false;
  microphoneEnabled.value = false;
}

onMounted(() => {
  if (typeof BroadcastChannel === 'undefined') {
    errorMessage.value = 'Este navegador no permite la prueba entre pestañas.';
    return;
  }

  channel = new BroadcastChannel('pixel-plaza-webrtc-lab');
  channelReady.value = true;
  channel.addEventListener('message', (event) => {
    handleSignal(event).catch((error) => {
      finishCall(false, 'Error durante la conexión.');
      errorMessage.value = error instanceof Error ? error.message : String(error);
    });
  });
  announcePresence();
  window.addEventListener('pagehide', announceDeparture);
  window.addEventListener('pageshow', announcePresence);
});

onBeforeUnmount(() => {
  channelReady.value = false;
  window.removeEventListener('pagehide', announceDeparture);
  window.removeEventListener('pageshow', announcePresence);
  announceDeparture();
  stopPreview(false);
  channel?.close();
});
</script>

<template>
  <main class="lab">
    <section class="content" aria-labelledby="page-title">
      <h1 id="page-title">Prueba de videollamada</h1>

      <section class="preview-card" aria-label="Vídeos de la llamada">
        <div class="video-grid">
          <div class="video-frame">
            <video ref="videoElement" autoplay playsinline muted></video>
            <div v-if="!cameraEnabled" class="empty-state">Sin vídeo</div>
            <span v-if="mediaStream && !cameraEnabled" class="camera-off">
              Cámara desactivada
            </span>
            <span class="video-label">Tú</span>
          </div>
          <div class="video-frame">
            <video
              ref="remoteVideoElement"
              autoplay
              playsinline
              v-show="remoteStream"
            ></video>
            <div v-if="!remoteStream" class="empty-state">Sin vídeo</div>
            <span class="video-label">Otra pestaña</span>
          </div>
        </div>

        <p v-if="errorMessage" class="error-message" role="alert">
          {{ errorMessage }}
        </p>

        <div class="controls">
          <button
            class="control-button icon-button"
            :class="{ inactive: !microphoneEnabled }"
            type="button"
            :disabled="busy"
            :aria-pressed="microphoneEnabled"
            :aria-label="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'"
            :title="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'"
            @click="toggleTrack('audio')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2Z" />
              <path v-if="!microphoneEnabled" d="m4 4 16 16" class="icon-slash" />
            </svg>
          </button>
          <button
            class="control-button icon-button"
            :class="{ inactive: !cameraEnabled }"
            type="button"
            :disabled="busy"
            :aria-pressed="cameraEnabled"
            :aria-label="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'"
            :title="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'"
            @click="toggleTrack('video')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="6" width="12" height="12" rx="2" />
              <path d="m15 10 6-3v10l-6-3Z" />
              <path v-if="!cameraEnabled" d="m4 4 16 16" class="icon-slash" />
            </svg>
          </button>
          <button v-if="mediaStream" class="end-button" type="button" @click="stopPreview">
            Finalizar prueba
          </button>
        </div>

        <div class="call-controls">
          <p v-if="!mediaStream">Abre en dos pestañas y activa el micrófono o la cámara.</p>
          <p v-else-if="peers.length === 0">
            Abre la prueba en otra pestaña.
          </p>
          <label v-else>
            Pestaña de prueba
            <select v-model="selectedPeerId" :disabled="callActive">
              <option v-for="peer in peers" :key="peer.id" :value="peer.id">
                {{ peer.label }}
              </option>
            </select>
          </label>
          <p v-if="mediaStream && selectedPeerId && !canStartCall && !callActive" class="hint">
            Inicia desde la otra pestaña.
          </p>
          <button
            v-if="!callActive"
            class="call-button icon-button"
            type="button"
            :disabled="!canStartCall"
            aria-label="Iniciar llamada"
            title="Iniciar llamada"
            @click="startCall"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.56 3.58.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.19 2.46.56 3.58a1 1 0 0 1-.25 1.01l-2.19 2.2Z" />
            </svg>
          </button>
          <button
            v-else
            class="end-call-button icon-button"
            type="button"
            aria-label="Colgar"
            title="Colgar"
            @click="finishCall()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.56 3.58.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.19 2.46.56 3.58a1 1 0 0 1-.25 1.01l-2.19 2.2Z" />
            </svg>
          </button>
          <p class="call-status" aria-live="polite">{{ callStatus }}</p>
        </div>
      </section>
    </section>
  </main>
</template>

<style>
:root {
  font-family: system-ui, sans-serif;
  color: #222;
  background: #f3f4f6;
}

* { box-sizing: border-box; }
body { margin: 0; min-width: 320px; min-height: 100vh; }
button { font: inherit; }
.lab { min-height: 100vh; padding: 40px 20px; }
.content { width: min(100%, 680px); margin: 0 auto; }
h1 { margin: 0 0 8px; font-size: 28px; }
.preview-card { margin-top: 22px; }
.video-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.video-frame { position: relative; display: grid; min-height: 200px; overflow: hidden; place-items: center; background: #161616; aspect-ratio: 16 / 9; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.empty-state { color: #fff; font-size: 14px; }
.video-label { position: absolute; bottom: 8px; left: 8px; padding: 4px 7px; color: #fff; background: #333; font-size: 12px; }
.camera-off { position: absolute; right: 10px; bottom: 10px; padding: 6px 9px; color: #fff; background: #333; font-size: 12px; }
.error-message { margin: 10px 0 0; color: #b42318; font-size: 14px; }
.controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.controls button, .call-controls button { min-height: 40px; padding: 8px 12px; border: 1px solid #bbb; border-radius: 4px; background: #fff; cursor: pointer; }
.controls button:disabled, .call-controls button:disabled { opacity: .5; cursor: not-allowed; }
.icon-button { display: grid; width: 44px; height: 44px; padding: 10px !important; place-items: center; border-radius: 50% !important; }
.icon-button svg { width: 22px; height: 22px; fill: currentColor; }
.icon-button .icon-slash { fill: none; stroke: currentColor; stroke-width: 2; }
.control-button.inactive { color: #555; background: #e5e7eb; }
.call-controls .call-button { border-color: #18864b !important; color: #fff; background: #18864b !important; }
.call-controls .end-call-button { border-color: #c62828 !important; color: #fff; background: #c62828 !important; }
.call-controls .icon-button:focus-visible, .controls .icon-button:focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
.call-controls { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid #ccc; }
.call-controls p { width: 100%; margin: 0; color: #555; font-size: 13px; }
.call-controls label { display: grid; gap: 5px; font-size: 13px; }
.call-controls select { min-height: 38px; min-width: 180px; padding: 6px; }
.call-controls .call-status { width: auto; align-self: center; }
.call-controls .icon-button:disabled { border-color: #999 !important; color: #fff; background: #999 !important; }

@media (max-width: 560px) {
  .lab { padding: 28px 16px; }
  .video-grid { grid-template-columns: 1fr; }
  .video-frame { min-height: 190px; }
}
</style>
