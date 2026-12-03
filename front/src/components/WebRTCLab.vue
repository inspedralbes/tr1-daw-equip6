<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { socket } from '../services/socket.js';

const props = defineProps({
  sessionName: { type: String, default: '' },
  reuseSession: { type: Boolean, default: false }
});
const emit = defineEmits(['salir']);

const videoElement = ref(null);
const remoteVideoElement = ref(null);
const mediaStream = ref(null);
const remoteStream = ref(null);

// Estado del registro en el lobby y de los jugadores disponibles para llamar.
const userName = ref('');
const pendingName = ref('');
const currentName = ref('');
const registered = ref(false);
const socketConnected = ref(false);

// Estado de dispositivos, mensajes visibles y llamada actual.
const cameraEnabled = ref(false);
const microphoneEnabled = ref(false);
const busy = ref(false);
const errorMessage = ref('');
const callStatus = ref('Sin llamada');
const callActive = ref(false);
const incomingInvitation = ref(null);
const players = ref([]);
const selectedPeerId = ref('');

// Evita iniciar llamadas sin conexion, registro, medio local o destinatario.
const canStartCall = computed(() => {
  const hasMediaStream = Boolean(mediaStream.value);
  const peerId = selectedPeerId.value;
  return Boolean(
    socketConnected.value
    && registered.value
    && hasMediaStream
    && peerId
    && !callActive.value
    && !incomingInvitation.value
  );
});

// Estado WebRTC y candidatos ICE pendientes de aplicar o enviar.
let peerConnection = null;
let activeCallId = null;
let activePeerId = null;
let pendingCandidates = [];
let queuedLocalCandidates = [];
let localCandidatesReady = false;
let turnIceServers = [];
const stunUrl = import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302';

function addPlayer(player) {
  if (!player?.id || player.id === socket.id) return;
  const index = players.value.findIndex((item) => item.id === player.id);
  if (index === -1) players.value.push(player);
  else players.value[index] = player;
  if (!selectedPeerId.value) selectedPeerId.value = player.id;
}

function removePlayer(id) {
  players.value = players.value.filter((player) => player.id !== id);
  if (selectedPeerId.value === id) selectedPeerId.value = '';
  if (activePeerId === id) finishCall(false, 'El jugador se ha desconectado.');
}

// Envia al servidor la senalizacion de esta llamada por Socket.IO.
function sendSignal(event, data) {
  if (socket.connected) socket.emit(event, data);
}

// Crea la conexion P2P, publica las pistas locales y enlaza eventos de medios.
function makePeerConnection(callId) {
  queuedLocalCandidates = [];
  localCandidatesReady = false;
  const connection = new RTCPeerConnection({
    iceServers: [{ urls: stunUrl }, ...turnIceServers]
  });
  mediaStream.value.getTracks().forEach((track) => {
    connection.addTrack(track, mediaStream.value);
  });
  connection.onicecandidate = ({ candidate }) => {
    if (peerConnection !== connection || !candidate) return;
    const data = candidate.toJSON();
    if (localCandidatesReady) {
      sendSignal('webrtc:ice', { llamadaId: callId, candidato: data });
    }
    else queuedLocalCandidates.push(data);
  };
  connection.ontrack = ({ streams }) => {
    remoteStream.value = streams[0] || null;
    if (remoteVideoElement.value) remoteVideoElement.value.srcObject = remoteStream.value;
  };
  connection.onconnectionstatechange = () => {
    if (peerConnection !== connection) return;
    if (connection.connectionState === 'connected') {
      callStatus.value = 'Llamada conectada';
      checkConnectionRoute(connection);
    }
    if (connection.connectionState === 'disconnected') callStatus.value = 'Conexión interrumpida';
    if (connection.connectionState === 'failed') {
      finishCall(true, 'No se pudo establecer la conexión.');
    }
  };
  return connection;
}

// Detecta si el par ICE seleccionado conecta directamente o usa un relé TURN.
async function checkConnectionRoute(connection) {
  try {
    const stats = await connection.getStats();
    if (peerConnection !== connection || connection.connectionState !== 'connected') return;

    const reports = Array.from(stats.values());
    const transport = reports.find((report) => (
      report.type === 'transport' && report.selectedCandidatePairId
    ));
    const candidatePair = transport
      ? stats.get(transport.selectedCandidatePairId)
      : reports.find((report) => (
        report.type === 'candidate-pair' && report.selected === true
      ));
    if (!candidatePair) return;

    const localCandidate = stats.get(candidatePair.localCandidateId);
    const remoteCandidate = stats.get(candidatePair.remoteCandidateId);
    const usesRelay = localCandidate?.candidateType === 'relay'
      || remoteCandidate?.candidateType === 'relay';
    callStatus.value = usesRelay
      ? 'Llamada conectada mediante TURN'
      : 'Llamada conectada directamente';
  } catch (error) {
    if (peerConnection === connection) {
      errorMessage.value = `No se pudo comprobar la ruta de conexión: ${error.message}`;
    }
  }
}

// Envia candidatos locales una vez publicada la oferta o respuesta.
function sendQueuedCandidates(callId) {
  localCandidatesReady = true;
  queuedLocalCandidates.forEach((candidate) => {
    sendSignal('webrtc:ice', { llamadaId: callId, candidato: candidate });
  });
  queuedLocalCandidates = [];
}

// Aplica candidatos remotos que llegaron antes que la descripcion de sesion.
async function applyPendingCandidates() {
  for (const candidate of pendingCandidates) {
    await peerConnection.addIceCandidate(candidate);
  }
  pendingCandidates = [];
}

// Convierte errores de handlers asincronos en estado visible y cierra la llamada.
function reportAsyncError(promise) {
  promise.catch((error) => {
    finishCall(true, 'Error durante la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  });
}

// El jugador que invita crea y envia la oferta WebRTC al aceptar el destinatario.
async function createOffer() {
  try {
    peerConnection = makePeerConnection(activeCallId);
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendSignal('webrtc:oferta', {
      llamadaId: activeCallId,
      oferta: {
        type: peerConnection.localDescription.type,
        sdp: peerConnection.localDescription.sdp,
      }
    });
    sendQueuedCandidates(activeCallId);
  } catch (error) {
    finishCall(false, 'No se pudo iniciar la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

// El invitado recibe la oferta, crea la respuesta y la devuelve al servidor.
async function handleOffer(data) {
  if (data.llamadaId !== activeCallId || !callActive.value || peerConnection) return;
  peerConnection = makePeerConnection(activeCallId);
  await peerConnection.setRemoteDescription(data.oferta);
  await applyPendingCandidates();
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  sendSignal('webrtc:respuesta', {
    llamadaId: activeCallId,
    respuesta: {
      type: peerConnection.localDescription.type,
      sdp: peerConnection.localDescription.sdp,
    }
  });
  sendQueuedCandidates(activeCallId);
}

// El iniciador establece la respuesta recibida como descripcion remota.
async function handleAnswer(data) {
  if (data.llamadaId !== activeCallId || !peerConnection) return;
  await peerConnection.setRemoteDescription(data.respuesta);
  await applyPendingCandidates();
}

// Incorpora cada candidato ICE remoto cuando la conexion esta lista.
async function handleIceCandidate(data) {
  if (data.llamadaId !== activeCallId || !peerConnection) return;
  const candidate = new RTCIceCandidate(data.candidato);
  if (peerConnection.remoteDescription) await peerConnection.addIceCandidate(candidate);
  else pendingCandidates.push(candidate);
}

// Guarda invitaciones entrantes hasta que el jugador las acepte o rechace.
function handleInvitation(invitation) {
  if (callActive.value) return;
  incomingInvitation.value = invitation;
  callStatus.value = 'Llamada entrante';
}

// Aceptar prepara el estado local para recibir la oferta WebRTC.
function acceptInvitation() {
  if (!incomingInvitation.value || !mediaStream.value) {
    errorMessage.value = 'Activa la cámara o el micrófono para aceptar.';
    return;
  }
  activeCallId = incomingInvitation.value.llamadaId;
  activePeerId = incomingInvitation.value.remitenteId;
  incomingInvitation.value = null;
  callActive.value = true;
  callStatus.value = 'Conectando…';
  sendSignal('llamada:responder', { llamadaId: activeCallId, aceptada: true });
}

// Rechazar libera la invitacion en el servidor sin abrir una conexion WebRTC.
function rejectInvitation() {
  if (!incomingInvitation.value) return;
  sendSignal('llamada:responder', {
    llamadaId: incomingInvitation.value.llamadaId,
    aceptada: false
  });
  incomingInvitation.value = null;
  callStatus.value = 'Sin llamada';
}

// El servidor avisa al iniciador si aceptaron o rechazaron su invitacion.
function handleCallResponse(response) {
  if (response.llamadaId !== activeCallId) return;
  if (!response.aceptada) {
    finishCall(false, 'Invitación rechazada.');
    return;
  }
  callStatus.value = 'Conectando…';
  reportAsyncError(createOffer());
}

// Limpia invitaciones caducadas y llamadas finalizadas o desconectadas.
function handleCallFinished(data) {
  if (incomingInvitation.value?.llamadaId === data.llamadaId) {
    incomingInvitation.value = null;
    callStatus.value = 'Sin respuesta';
    return;
  }
  if (data.llamadaId !== activeCallId) return;
  const status = data.motivo === 'sin_respuesta'
    ? 'Invitación sin respuesta.'
    : data.motivo === 'desconexion'
      ? 'El jugador se ha desconectado.'
      : 'Llamada finalizada.';
  finishCall(false, status);
}

// Muestra errores de senalizacion y libera cualquier llamada en curso.
function handleCallError(error) {
  errorMessage.value = error.message || 'No se pudo gestionar la llamada.';
  if (callActive.value) finishCall(false, 'Error de llamada.');
}

// Al reconectar, vuelve a registrar el nombre para recuperar presencia en el lobby.
function handleSocketConnect() {
  socketConnected.value = true;
  if (pendingName.value) {
    socket.emit('User', { nom: pendingName.value, color: '#00e5ff' });
  } else if (registered.value) {
    socket.emit('jugadores:solicitar');
  }
}

// Limpia el estado local cuando se pierde la conexion con el servidor.
function handleSocketDisconnect() {
  socketConnected.value = false;
  if (registered.value) pendingName.value = currentName.value;
  registered.value = false;
  players.value = [];
  incomingInvitation.value = null;
  finishCall(false, 'Conexión perdida.');
}

// Guarda el usuario aceptado y solicita la lista actual de jugadores.
function handleUserResponse(response) {
  if (!response.correcte) {
    pendingName.value = '';
    errorMessage.value = response.missatge;
    return;
  }
  currentName.value = pendingName.value;
  userName.value = currentName.value;
  pendingName.value = '';
  registered.value = true;
  errorMessage.value = '';
  socket.emit('jugadores:solicitar');
}

// Inicia la conexion Socket.IO y registra el nombre introducido en el formulario.
function joinLobby() {
  const name = userName.value.trim();
  if (!name) {
    errorMessage.value = 'Escribe tu nombre para entrar.';
    return;
  }
  errorMessage.value = '';
  pendingName.value = name;
  if (socket.connected) handleSocketConnect();
  else socket.connect();
}

// Solicita una llamada; la oferta solo se crea cuando el invitado acepta.
function startCall() {
  if (!canStartCall.value) return;
  activePeerId = selectedPeerId.value;
  callActive.value = true;
  callStatus.value = 'Llamando…';
  errorMessage.value = '';
  sendSignal('llamada:solicitar', { destinatarioId: activePeerId });
}

// Finaliza WebRTC, notifica al otro jugador y restablece los datos de llamada.
function finishCall(notifyPeer = true, status = 'Sin llamada') {
  if (notifyPeer && activeCallId && activePeerId) {
    sendSignal('llamada:finalizar', { llamadaId: activeCallId });
  }
  peerConnection?.close();
  peerConnection = null;
  activeCallId = null;
  activePeerId = null;
  callActive.value = false;
  turnIceServers = [];
  pendingCandidates = [];
  queuedLocalCandidates = [];
  localCandidatesReady = false;
  remoteStream.value = null;
  if (remoteVideoElement.value) remoteVideoElement.value.srcObject = null;
  callStatus.value = status;
}

// Solicita permiso para un dispositivo y agrega su pista al medio local.
async function enableTrack(kind) {
  if (callActive.value && !mediaStream.value?.getTracks().some((track) => track.kind === kind)) {
    errorMessage.value = 'Activa este dispositivo antes de iniciar la llamada.';
    return;
  }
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

// Activa o desactiva la pista existente, o pide permiso si aun no existe.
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

// Detiene todos los dispositivos locales al cerrar la pantalla.
function stopPreview(notifyPeer = true) {
  finishCall(notifyPeer);
  mediaStream.value?.getTracks().forEach((track) => track.stop());
  mediaStream.value = null;
  if (videoElement.value) videoElement.value.srcObject = null;
  cameraEnabled.value = false;
  microphoneEnabled.value = false;
}

// Mantiene el selector actualizado con la lista online enviada por el servidor.
function handleCurrentPlayers(data) {
  players.value = (data.jugadores || []).filter((player) => player.id !== socket.id);
  if (!players.value.some((player) => player.id === selectedPeerId.value)) {
    selectedPeerId.value = players.value[0]?.id || '';
  }
}

// Adaptadores de eventos Socket.IO para actualizar la lista y la llamada.
function handleNewPlayer(player) {
  addPlayer(player);
}

function handlePlayerLeft({ id }) {
  removePlayer(id);
}

function handleOfferSignal(data) {
  reportAsyncError(handleOffer(data));
}

function handleAnswerSignal(data) {
  reportAsyncError(handleAnswer(data));
}

function handleIceSignal(data) {
  reportAsyncError(handleIceCandidate(data));
}

// Guarda la configuracion TURN temporal que el servidor asigna a esta llamada.
function handleIceConfig(data) {
  if (data.llamadaId !== activeCallId || !Array.isArray(data.iceServers)) return;
  turnIceServers = data.iceServers;
}

// Conserva el ID de llamada del servidor para poder aceptar, cancelar o colgar.
function handleCallState(data) {
  activeCallId = data.llamadaId;
  if (!callActive.value) {
    sendSignal('llamada:finalizar', { llamadaId: activeCallId });
    activeCallId = null;
    return;
  }
  callStatus.value = 'Invitación enviada…';
}

function handleSocketConnectError(error) {
  errorMessage.value = `No se pudo conectar al servidor${error?.message ? `: ${error.message}` : '.'}`;
}

onMounted(() => {
  // Registra los listeners y reutiliza la sesión si se abrió desde el juego.
  socket.on('connect', handleSocketConnect);
  socket.on('disconnect', handleSocketDisconnect);
  socket.on('connect_error', handleSocketConnectError);
  socket.on('UserResposta', handleUserResponse);
  socket.on('jugadores:actuals', handleCurrentPlayers);
  socket.on('usuario:entrar', handleNewPlayer);
  socket.on('usuario:salir', handlePlayerLeft);
  socket.on('llamada:estado', handleCallState);
  socket.on('llamada:invitacion', handleInvitation);
  socket.on('llamada:responder', handleCallResponse);
  socket.on('llamada:finalizar', handleCallFinished);
  socket.on('llamada:error', handleCallError);
  socket.on('webrtc:oferta', handleOfferSignal);
  socket.on('webrtc:respuesta', handleAnswerSignal);
  socket.on('webrtc:ice', handleIceSignal);
  socket.on('webrtc:ice-config', handleIceConfig);
  if (props.reuseSession) {
    currentName.value = props.sessionName;
    userName.value = props.sessionName;
    registered.value = Boolean(props.sessionName);
  }
  socketConnected.value = socket.connected;
  if (socket.connected) handleSocketConnect();
  else socket.connect();
});

onBeforeUnmount(() => {
  // Libera los medios y listeners, sin cerrar el socket compartido con el juego.
  if (incomingInvitation.value) rejectInvitation();
  stopPreview();
  socket.off('connect', handleSocketConnect);
  socket.off('disconnect', handleSocketDisconnect);
  socket.off('connect_error', handleSocketConnectError);
  socket.off('UserResposta', handleUserResponse);
  socket.off('jugadores:actuals', handleCurrentPlayers);
  socket.off('usuario:entrar', handleNewPlayer);
  socket.off('usuario:salir', handlePlayerLeft);
  socket.off('llamada:estado', handleCallState);
  socket.off('llamada:invitacion', handleInvitation);
  socket.off('llamada:responder', handleCallResponse);
  socket.off('llamada:finalizar', handleCallFinished);
  socket.off('llamada:error', handleCallError);
  socket.off('webrtc:oferta', handleOfferSignal);
  socket.off('webrtc:respuesta', handleAnswerSignal);
  socket.off('webrtc:ice', handleIceSignal);
  socket.off('webrtc:ice-config', handleIceConfig);
  if (!props.reuseSession) socket.disconnect();
});
</script>

<template>
  <main class="lab">
    <section class="content" aria-labelledby="page-title">
      <header class="page-header">
        <h1 id="page-title">Videollamada</h1>
        <button
          v-if="props.reuseSession"
          class="back-button"
          type="button"
          :disabled="callActive || Boolean(incomingInvitation)"
          @click="emit('salir')"
        >
          Volver al lobby
        </button>
      </header>
      <p class="connection-status" aria-live="polite">
        {{ socketConnected ? 'Conectado al servidor' : 'Conectando al servidor…' }}
      </p>

      <p v-if="errorMessage" class="error-message" role="alert">
        {{ errorMessage }}
      </p>

      <!-- Registro independiente para que esta pantalla obtenga identidad Socket.IO. -->
      <form v-if="!registered" class="login-form" @submit.prevent="joinLobby">
        <label for="player-name">Tu nombre</label>
        <input
          id="player-name"
          v-model="userName"
          maxlength="20"
          autocomplete="nickname"
          required
        />
        <button type="submit" :disabled="!socketConnected || !userName.trim()">
          Entrar al lobby
        </button>
      </form>

      <!-- Video local/remoto, controles de medios y acciones de llamada. -->
      <section v-else class="preview-card" aria-label="Videollamada">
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
            <span class="video-label">Jugador</span>
          </div>
        </div>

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
        </div>

        <!-- Selector de destinatario, invitaciones entrantes e inicio/final de llamada. -->
        <div class="call-controls">
          <p v-if="players.length === 0">
            No hay otros jugadores conectados.
          </p>
          <label v-else>
            Jugador
            <select v-model="selectedPeerId" :disabled="callActive">
              <option v-for="player in players" :key="player.id" :value="player.id">
                {{ player.nom }}
              </option>
            </select>
          </label>
          <p v-if="!mediaStream && players.length" class="hint">
            Activa el micrófono o la cámara para llamar.
          </p>
          <section v-if="incomingInvitation" class="invitation">
            <p>{{ incomingInvitation.nombreRemitente }} te está llamando.</p>
            <button type="button" :disabled="!mediaStream" @click="acceptInvitation">
              Aceptar
            </button>
            <button type="button" @click="rejectInvitation">Rechazar</button>
          </section>
          <button
            v-if="!callActive && !incomingInvitation"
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
            v-else-if="callActive"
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

<style scoped>
/* Base de la pantalla y formulario de acceso al lobby. */
.lab { min-height: 100vh; padding: 40px 20px; color: #222; background: #f3f4f6; }
.content { width: min(100%, 680px); margin: 0 auto; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h1 { margin: 0 0 8px; font-size: 28px; }
.back-button { padding: 8px 12px; border: 1px solid #bbb; border-radius: 4px; background: #fff; cursor: pointer; }
.connection-status { margin: 0; color: #555; font-size: 13px; }
.login-form { display: grid; max-width: 360px; gap: 8px; margin-top: 20px; }
.login-form input, .login-form button { min-height: 40px; padding: 8px 12px; font: inherit; }
.login-form input { border: 1px solid #bbb; border-radius: 4px; }
.login-form button { border: 1px solid #333; border-radius: 4px; color: #fff; background: #333; cursor: pointer; }
.login-form button:disabled { opacity: .5; cursor: not-allowed; }
.preview-card { margin-top: 22px; }
/* Distribucion de vistas local y remota. */
.video-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.video-frame { position: relative; display: grid; min-height: 200px; overflow: hidden; place-items: center; background: #161616; aspect-ratio: 16 / 9; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.empty-state { color: #fff; font-size: 14px; }
.video-label { position: absolute; bottom: 8px; left: 8px; padding: 4px 7px; color: #fff; background: #333; font-size: 12px; }
.camera-off { position: absolute; right: 10px; bottom: 10px; padding: 6px 9px; color: #fff; background: #333; font-size: 12px; }
.error-message { margin: 10px 0 0; color: #b42318; font-size: 14px; }
.controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
/* Controles de medios y acciones de llamada. */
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
.call-controls .hint { color: #555; }
.invitation { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; }
.invitation p { flex: 1 0 100%; }
.call-controls .call-status { width: auto; align-self: center; }
.call-controls .icon-button:disabled { border-color: #999 !important; color: #fff; background: #999 !important; }

@media (max-width: 560px) {
  .lab { padding: 28px 16px; }
  .video-grid { grid-template-columns: 1fr; }
  .video-frame { min-height: 190px; }
}
</style>
