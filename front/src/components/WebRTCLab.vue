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
  if (turnIceServers.length === 0) {
    throw new Error('El servidor TURN no está configurado; no se puede iniciar la llamada.');
  }
  queuedLocalCandidates = [];
  localCandidatesReady = false;
  const connection = new RTCPeerConnection({
    iceServers: turnIceServers,
    iceTransportPolicy: 'relay'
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
        <div class="heading-copy">
          <p class="eyebrow">Pixel Plaza · Comunicación</p>
          <h1 id="page-title">Videollamada</h1>
          <p class="subtitle">Conecta directamente con otro jugador.</p>
        </div>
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
      <p class="connection-status" :class="{ connected: socketConnected }" aria-live="polite">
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
          <div class="control-group">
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
              @click="toggleTrack('video')"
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
/* Sala oscura y centrada que también funciona en la entrada independiente. */
.lab {
  --call-surface: rgba(12, 16, 36, 0.82);
  --call-border: rgba(0, 229, 255, 0.2);
  min-height: 100vh;
  padding: clamp(24px, 5vw, 56px) 20px;
  color: #e6f1ff;
  background:
    radial-gradient(ellipse at 12% 8%, rgba(139, 92, 246, 0.2), transparent 42%),
    radial-gradient(ellipse at 88% 90%, rgba(0, 229, 255, 0.12), transparent 42%),
    #05060f;
  font-family: 'Rajdhani', system-ui, sans-serif;
}
.content { width: min(100%, 1040px); margin: 0 auto; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-bottom: 24px; border-bottom: 1px solid rgba(138, 160, 192, 0.16); }
.eyebrow { margin: 0 0 5px; color: #00e5ff; font-size: 12px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; }
h1 { margin: 0; color: #e6f1ff; font-family: 'Orbitron', system-ui, sans-serif; font-size: clamp(24px, 4vw, 34px); letter-spacing: 0.06em; text-transform: uppercase; }
.subtitle { margin: 7px 0 0; color: #8aa0c0; font-size: 16px; }
.back-button { flex: none; padding: 10px 15px; border: 1px solid rgba(0, 229, 255, 0.3); border-radius: 9px; color: #dceaff; background: rgba(12, 16, 36, 0.75); cursor: pointer; transition: border-color 160ms ease, background 160ms ease; }
.back-button:hover:not(:disabled) { border-color: #00e5ff; background: rgba(0, 229, 255, 0.1); }
.back-button:disabled { opacity: 0.45; cursor: not-allowed; }
.connection-status { display: inline-flex; align-items: center; gap: 8px; margin: 18px 0 0; padding: 6px 11px; border: 1px solid rgba(138, 160, 192, 0.18); border-radius: 999px; color: #a9bad1; background: rgba(12, 16, 36, 0.55); font-size: 13px; }
.connection-status::before { width: 7px; height: 7px; border-radius: 50%; background: #f5ad42; box-shadow: 0 0 10px currentColor; content: ''; }
.connection-status.connected { color: #93e8c1; }
.connection-status.connected::before { background: #37d995; }
.error-message { margin: 14px 0 0; padding: 11px 14px; border: 1px solid rgba(255, 96, 116, 0.35); border-radius: 10px; color: #ffc0c8; background: rgba(111, 21, 43, 0.27); font-size: 14px; }
.login-form { display: grid; max-width: 420px; gap: 10px; margin-top: 28px; padding: 22px; border: 1px solid var(--call-border); border-radius: 14px; background: var(--call-surface); box-shadow: 0 18px 48px rgba(0, 0, 0, 0.24); }
.login-form label { color: #c9d8ec; font-size: 14px; }
.login-form input, .login-form button { min-height: 44px; padding: 10px 13px; border-radius: 8px; font: inherit; }
.login-form input { border: 1px solid rgba(138, 160, 192, 0.3); color: #e6f1ff; background: rgba(5, 6, 15, 0.65); }
.login-form input:focus { border-color: #00e5ff; outline: 2px solid rgba(0, 229, 255, 0.18); }
.login-form button { border: 0; color: #05060f; background: #00e5ff; font-weight: 700; cursor: pointer; }
.login-form button:disabled { opacity: 0.45; cursor: not-allowed; }
.preview-card { display: grid; gap: 18px; margin-top: 22px; padding: clamp(14px, 3vw, 24px); border: 1px solid var(--call-border); border-radius: 18px; background: var(--call-surface); box-shadow: 0 24px 70px rgba(0, 0, 0, 0.3), 0 0 36px rgba(0, 229, 255, 0.05); backdrop-filter: blur(14px); }
.video-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.video-frame { position: relative; display: grid; min-height: 250px; overflow: hidden; place-items: center; border: 1px solid rgba(138, 160, 192, 0.2); border-radius: 13px; background: radial-gradient(circle at center, #151b35, #080a15 70%); aspect-ratio: 16 / 9; }
.video-frame::after { position: absolute; inset: 0; border: 1px solid rgba(0, 229, 255, 0.06); border-radius: inherit; content: ''; pointer-events: none; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.empty-state { display: grid; gap: 11px; place-items: center; color: #8aa0c0; font-size: 14px; }
.empty-state::before { width: 58px; height: 58px; border: 1px solid rgba(0, 229, 255, 0.3); border-radius: 50%; background: radial-gradient(circle, rgba(0, 229, 255, 0.18), rgba(139, 92, 246, 0.1) 65%, transparent 68%); box-shadow: 0 0 30px rgba(0, 229, 255, 0.12); content: ''; }
.video-label { position: absolute; z-index: 1; bottom: 12px; left: 12px; padding: 5px 10px; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 7px; color: #f4f8ff; background: rgba(5, 6, 15, 0.7); font-size: 13px; backdrop-filter: blur(8px); }
.camera-off { position: absolute; z-index: 1; right: 12px; bottom: 12px; padding: 5px 9px; border-radius: 7px; color: #d9e3f2; background: rgba(5, 6, 15, 0.75); font-size: 12px; }
.controls { display: flex; justify-content: center; gap: 20px; }
.control-group { display: grid; justify-items: center; gap: 6px; color: #a7b8d0; font-size: 12px; }
.controls button, .call-controls button { min-height: 42px; padding: 8px 12px; border: 1px solid rgba(138, 160, 192, 0.25); border-radius: 9px; color: #dceaff; background: rgba(5, 6, 15, 0.55); cursor: pointer; transition: transform 160ms ease, border-color 160ms ease, background 160ms ease; }
.controls button:hover:not(:disabled), .call-controls button:hover:not(:disabled) { transform: translateY(-1px); border-color: rgba(0, 229, 255, 0.5); background: rgba(0, 229, 255, 0.08); }
.controls button:disabled, .call-controls button:disabled { opacity: 0.45; cursor: not-allowed; }
.icon-button { display: grid; width: 48px; height: 48px; padding: 12px !important; place-items: center; border-radius: 50% !important; }
.icon-button svg { width: 22px; height: 22px; fill: currentColor; }
.icon-button .icon-slash { fill: none; stroke: currentColor; stroke-width: 2; }
.control-button.inactive { color: #f2c8d0; border-color: rgba(255, 96, 116, 0.28); background: rgba(111, 21, 43, 0.2); }
.call-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 0; padding-top: 18px; border-top: 1px solid rgba(138, 160, 192, 0.16); }
.call-controls p { flex: 1 0 100%; margin: 0; color: #a7b8d0; font-size: 14px; }
.call-controls label { display: grid; flex: 1; max-width: 360px; gap: 6px; color: #a7b8d0; font-size: 13px; }
.call-controls select { width: 100%; min-height: 42px; padding: 8px 11px; border: 1px solid rgba(138, 160, 192, 0.28); border-radius: 8px; color: #e6f1ff; background: #10152a; font: inherit; }
.call-controls .hint { color: #8aa0c0; }
.invitation { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; width: 100%; padding: 14px; border: 1px solid rgba(0, 229, 255, 0.25); border-radius: 11px; background: rgba(0, 229, 255, 0.06); }
.invitation p { flex: 1 0 100%; }
.call-controls .invitation button:first-of-type { border-color: #00c989; color: #04150f; background: #37d995; font-weight: 700; }
.call-controls .call-button { border-color: #00c989 !important; color: #04150f; background: #37d995 !important; }
.call-controls .end-call-button { border-color: #ff6074 !important; color: #fff; background: #c8324a !important; }
.call-controls .call-status { flex: 0 1 auto; align-self: center; width: auto; padding: 7px 11px; border: 1px solid rgba(139, 92, 246, 0.28); border-radius: 999px; color: #c7b6ff; background: rgba(139, 92, 246, 0.1); font-size: 13px; }
.call-controls .icon-button:disabled { border-color: rgba(138, 160, 192, 0.2) !important; color: #8aa0c0; background: #252b3d !important; }
.back-button:focus-visible, .controls button:focus-visible, .call-controls button:focus-visible, .login-form button:focus-visible { outline: 3px solid rgba(0, 229, 255, 0.65); outline-offset: 3px; }

@media (max-width: 560px) {
  .lab { padding: 28px 16px; }
  .video-grid { grid-template-columns: 1fr; }
  .video-frame { min-height: 210px; }
  .page-header { align-items: flex-start; }
  .back-button { padding: 8px 10px; }
  .call-controls .call-status { flex-basis: 100%; }
}
</style>
