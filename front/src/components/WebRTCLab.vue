<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { socket } from '../services/socket.js';

// Props y evento que conectan esta pantalla con el resto de la aplicación.
const props = defineProps({
  sessionName: { type: String, default: '' },
  reuseSession: { type: Boolean, default: false },
  callId: { type: String, default: '' },
  opponentId: { type: String, default: '' },
  callRole: { type: String, default: '' }
});
const emit = defineEmits(['salir']);

// STUN busca rutas directas; el backend añade TURN cuando entrega credenciales.
const stunUrl = import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302';

// Referencias a los vídeos y sus flujos multimedia.
const videoElement = ref(null);
const remoteVideoElement = ref(null);
const mediaStream = ref(null);
const remoteStream = ref(null);

// Lobby y estado que se muestra en pantalla.
const userName = ref('');
let savedName = '';
const registered = ref(false);
const socketConnected = ref(false);
const cameraEnabled = ref(false);
const microphoneEnabled = ref(false);
const busy = ref(false);
const errorMessage = ref('');
const callStatus = ref('Sin llamada');
const callActive = ref(false);
const incomingInvitation = ref(null);
const players = ref([]);
const selectedPeerId = ref('');
const screenSharing = ref(false);

// Solo se puede llamar si la sesión está lista y no hay otra llamada activa.
const canStartCall = computed(() => {
  return Boolean(
    socketConnected.value
    && registered.value
    && mediaStream.value
    && selectedPeerId.value
    && !callActive.value
    && !incomingInvitation.value
  );
});

// WebRTC: conexión actual y datos ICE pendientes.
let peerConnection = null;
let activeCallId = null;
let activePeerId = null;
let pendingCandidates = [];
let pendingOffer = null;
let turnIceServers = [];

// Añade o actualiza un jugador y lo selecciona si aún no hay destinatario.
function addPlayer(player) {
  if (!player?.id || player.id === socket.id) return;
  const index = players.value.findIndex((item) => item.id === player.id);
  if (index === -1) players.value.push(player);
  else players.value[index] = player;
  if (!selectedPeerId.value) selectedPeerId.value = player.id;
}

// Quita al jugador desconectado y termina la llamada si era el otro participante.
function removePlayer(id) {
  players.value = players.value.filter((player) => player.id !== id);
  if (selectedPeerId.value === id) selectedPeerId.value = '';
  if (activePeerId === id) finishCall(false, 'El jugador se ha desconectado.');
}

// Envía señalización solo mientras el socket siga conectado.
function sendSignal(event, data) {
  if (socket.connected) socket.emit(event, data);
}

// Crea la conexión WebRTC, publica las pistas locales y enlaza sus eventos.
function makePeerConnection(callId) {
  const connection = new RTCPeerConnection({
    iceServers: [{ urls: stunUrl }, ...turnIceServers]
  });
  mediaStream.value.getTracks().forEach((track) => {
    connection.addTrack(track, mediaStream.value);
  });
  connection.onicecandidate = ({ candidate }) => {
    if (peerConnection !== connection || !candidate) return;
    sendSignal('webrtc:ice', {
      llamadaId: callId,
      candidato: candidate.toJSON()
    });
  };
  connection.ontrack = ({ streams }) => {
    remoteStream.value = streams[0] || null;
    if (remoteVideoElement.value) remoteVideoElement.value.srcObject = remoteStream.value;
  };
  connection.onconnectionstatechange = () => {
    if (peerConnection !== connection) return;
    if (connection.connectionState === 'connected') {
      callStatus.value = 'Llamada conectada';
    }
    if (connection.connectionState === 'disconnected') callStatus.value = 'Conexión interrumpida';
    if (connection.connectionState === 'failed') {
      finishCall(true, 'No se pudo establecer la conexión.');
    }
  };
  return connection;
}

// Aplica los candidatos remotos que llegaron antes de la descripción SDP.
async function applyPendingCandidates() {
  for (const candidate of pendingCandidates) {
    await peerConnection.addIceCandidate(candidate);
  }
  pendingCandidates = [];
}

// Crea y envía la oferta del jugador que inició la llamada.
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
  } catch (error) {
    finishCall(false, 'No se pudo iniciar la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

// Procesa la oferta recibida y devuelve una respuesta WebRTC.
async function handleOffer(data) {
  if (data.llamadaId !== activeCallId || !callActive.value || peerConnection) return;
  if (!mediaStream.value) {
    pendingOffer = data;
    return;
  }
  try {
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
  } catch (error) {
    finishCall(true, 'Error durante la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

// Guarda la respuesta del otro participante en la conexión local.
async function handleAnswer(data) {
  if (data.llamadaId !== activeCallId || !peerConnection) return;
  try {
    await peerConnection.setRemoteDescription(data.respuesta);
    await applyPendingCandidates();
  } catch (error) {
    finishCall(true, 'Error durante la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

// Añade el candidato remoto o lo guarda hasta que llegue la descripción SDP.
async function handleIceCandidate(data) {
  if (data.llamadaId !== activeCallId) return;
  try {
    const candidate = new RTCIceCandidate(data.candidato);
    if (peerConnection?.remoteDescription) {
      await peerConnection.addIceCandidate(candidate);
    } else {
      pendingCandidates.push(candidate);
    }
  } catch (error) {
    finishCall(true, 'Error durante la llamada.');
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

// Llamadas
// Guarda una invitación hasta que el usuario la acepte o la rechace.
function handleInvitation(invitation) {
  if (callActive.value) return;
  incomingInvitation.value = invitation;
  callStatus.value = 'Llamada entrante';
}

// Acepta la invitación y espera la oferta WebRTC del otro jugador.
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

// Rechaza la invitación sin crear una conexión WebRTC.
function rejectInvitation() {
  if (!incomingInvitation.value) return;
  sendSignal('llamada:responder', {
    llamadaId: incomingInvitation.value.llamadaId,
    aceptada: false
  });
  incomingInvitation.value = null;
  callStatus.value = 'Sin llamada';
}

// Inicia la negociación si el servidor confirma la invitación.
function handleCallResponse(response) {
  if (response.llamadaId !== activeCallId) return;
  if (!response.aceptada) {
    finishCall(false, 'Invitación rechazada.');
    return;
  }

  callStatus.value = 'Conectando…';

  // Si la llamada viene del mapa, esperamos al botón Conectar.
  if (props.callRole === 'caller') return;

  createOffer();
}

// Limpia la llamada cuando termina, caduca o se desconecta un participante.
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

// Muestra errores de señalización y libera la llamada si ya estaba activa.
function handleCallError(error) {
  errorMessage.value = error.message || 'No se pudo gestionar la llamada.';
  if (callActive.value) finishCall(false, 'Error de llamada.');
}

// Registra de nuevo al usuario o recupera la lista tras una conexión.
function handleSocketConnect() {
  socketConnected.value = true;
  if (props.reuseSession) {
    socket.emit('jugadores:solicitar');
  } else if (savedName) {
    socket.emit('User', { nom: savedName, color: '#00e5ff' });
  } else if (registered.value) {
    socket.emit('jugadores:solicitar');
  }
}

// Restablece el estado local al perder el socket.
function handleSocketDisconnect() {
  socketConnected.value = false;
  if (registered.value) savedName = userName.value;
  registered.value = false;
  players.value = [];
  incomingInvitation.value = null;
  finishCall(false, 'Conexión perdida.');
}

// Actualiza el nombre aceptado y pide la lista de jugadores.
function handleUserResponse(response) {
  if (!response.correcte) {
    savedName = '';
    errorMessage.value = response.missatge;
    return;
  }
  userName.value = savedName;
  registered.value = true;
  errorMessage.value = '';
  socket.emit('jugadores:solicitar');
}

// Solicita una llamada al jugador seleccionado.
function startCall() {
  if (!canStartCall.value) return;
  activePeerId = selectedPeerId.value;
  callActive.value = true;
  callStatus.value = 'Llamando…';
  errorMessage.value = '';
  sendSignal('llamada:solicitar', { destinatarioId: activePeerId });
}

// Inicia la conexión de una llamada que viene del mapa.
async function conectarLlamada() {
  if (!mediaStream.value || !callActive.value || peerConnection) return;

  if (props.callRole === 'caller') {
    await createOffer();
  }
}

// Cierra la conexión y borra los datos temporales de la llamada.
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
  remoteStream.value = null;
  if (remoteVideoElement.value) remoteVideoElement.value.srcObject = null;
  callStatus.value = status;
}


// Comparte la pantalla cuando no se dispone de cámara.
async function startScreenShare() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    errorMessage.value = 'Tu navegador no permite compartir pantalla.';
    return;
  }

  busy.value = true;
  errorMessage.value = '';

  try {
    const screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false
    });

    const screenTrack = screenStream.getVideoTracks()[0];

    if (!mediaStream.value) {
      mediaStream.value = new MediaStream();
    }

    mediaStream.value.addTrack(screenTrack);
    videoElement.value.srcObject = mediaStream.value;

    screenSharing.value = true;

    // Si el usuario detiene la compartición desde el navegador.
    screenTrack.onended = () => {
      mediaStream.value?.removeTrack(screenTrack);
      screenSharing.value = false;

      if (mediaStream.value?.getTracks().length === 0) {
        mediaStream.value = null;
        videoElement.value.srcObject = null;
      } else {
        videoElement.value.srcObject = mediaStream.value;
      }
    };

  } catch (error) {
    errorMessage.value = 'No se pudo compartir la pantalla.';
  } finally {
    busy.value = false;
  }
}


// Dispositivos
// Alterna una pista existente o solicita permiso para activar el dispositivo.
async function toggleMedia(kind) {
  const track = mediaStream.value?.getTracks().find((item) => item.kind === kind);
  if (track) {
    track.enabled = !track.enabled;
    if (kind === 'video') cameraEnabled.value = track.enabled;
    if (kind === 'audio') microphoneEnabled.value = track.enabled;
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
    const [newTrack] = stream.getTracks();

    if (!mediaStream.value) mediaStream.value = new MediaStream();
    mediaStream.value.addTrack(newTrack);
    videoElement.value.srcObject = mediaStream.value;
    if (kind === 'video') cameraEnabled.value = true;
    if (kind === 'audio') microphoneEnabled.value = true;
    if (pendingOffer && props.callRole === 'callee') {
      const offer = pendingOffer;
      pendingOffer = null;
      await handleOffer(offer);
    }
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

// Cierra la llamada y detiene cámara y micrófono al salir.
function stopPreview(notifyPeer = true) {
  finishCall(notifyPeer);
  mediaStream.value?.getTracks().forEach((track) => track.stop());
  mediaStream.value = null;
  if (videoElement.value) videoElement.value.srcObject = null;
  cameraEnabled.value = false;
  microphoneEnabled.value = false;
  screenSharing.value = false;
}

// Sustituye la lista de jugadores por la recibida del servidor.
function handleCurrentPlayers(data) {
  players.value = (data.jugadores || []).filter((player) => player.id !== socket.id);
  if (!players.value.some((player) => player.id === selectedPeerId.value)) {
    selectedPeerId.value = players.value[0]?.id || '';
  }
}

// Adapta los eventos de entrada y salida a las funciones de la lista.
function handleNewPlayer(player) {
  addPlayer(player);
}

function handlePlayerLeft({ id }) {
  removePlayer(id);
}

// Guarda los servidores TURN temporales asignados a esta llamada.
function handleIceConfig(data) {
  if (data.llamadaId !== activeCallId || !Array.isArray(data.iceServers)) return;
  turnIceServers = data.iceServers;
}

// Recibe del servidor el identificador de llamada recién creada.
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

// Relaciona cada evento entrante con la función que lo procesa.
const socketHandlers = {
  connect: handleSocketConnect,
  disconnect: handleSocketDisconnect,
  connect_error: handleSocketConnectError,
  UserResposta: handleUserResponse,
  'jugadores:actuals': handleCurrentPlayers,
  'usuario:entrar': handleNewPlayer,
  'usuario:salir': handlePlayerLeft,
  'llamada:estado': handleCallState,
  'llamada:invitacion': handleInvitation,
  'llamada:responder': handleCallResponse,
  'llamada:finalizar': handleCallFinished,
  'llamada:error': handleCallError,
  'webrtc:oferta': handleOffer,
  'webrtc:respuesta': handleAnswer,
  'webrtc:ice': handleIceCandidate,
  'webrtc:ice-config': handleIceConfig
};

onMounted(() => {
  // Registra los eventos y recupera la sesión si se abrió desde el juego.
  Object.entries(socketHandlers).forEach(([event, handler]) => socket.on(event, handler));
  if (props.reuseSession) {
    savedName = props.sessionName;
    userName.value = props.sessionName;
    registered.value = Boolean(props.sessionName);
  }
    // Recuperar una llamada iniciada desde el mapa.
  if (props.callId && props.opponentId) {
    activeCallId = props.callId;
    activePeerId = props.opponentId;
    selectedPeerId.value = props.opponentId;
    callActive.value = true;
    callStatus.value = 'Preparando videollamada…';
  }
  socketConnected.value = socket.connected;
  if (socket.connected) handleSocketConnect();
  else socket.connect();
});

onBeforeUnmount(() => {
  // Libera los medios y listeners, sin cerrar el socket compartido con el juego.
  if (incomingInvitation.value) rejectInvitation();
  stopPreview();
  Object.entries(socketHandlers).forEach(([event, handler]) => socket.off(event, handler));
  if (!props.reuseSession) socket.disconnect();
});
</script>

<template>
  <!-- Interfaz del lobby y de la videollamada para el usuario ya conectado. -->
  <main class="lab">
    <section class="content" aria-labelledby="page-title">
      <header class="page-header">
        <div class="heading-copy">
          <p class="eyebrow">Pixel Plaza · Comunicación</p>
          <h1 id="page-title">Videollamada</h1>
          <p class="subtitle">TURN se usará si falla la conexión directa.</p>
        </div>
        <button v-if="props.reuseSession" class="back-button" type="button"
          :disabled="callActive || Boolean(incomingInvitation)" @click="emit('salir')">
          Volver al lobby
        </button>
      </header>
      <p class="connection-status" :class="{ connected: socketConnected }" aria-live="polite">
        {{ socketConnected ? 'Conectado al servidor' : 'Conectando al servidor…' }}
      </p>

      <p v-if="errorMessage" class="error-message" role="alert">
        {{ errorMessage }}
      </p>

      <!-- Vista previa local y vídeo recibido del otro participante. -->
      <section class="preview-card" aria-label="Videollamada">
        <div class="video-grid">
          <div class="video-frame">
            <video ref="videoElement" autoplay playsinline muted></video>
            <div v-if="!cameraEnabled && !screenSharing" class="empty-state">
              Sin vídeo
            </div>

            <span v-if="screenSharing" class="camera-off">
              Compartiendo pantalla
            </span>

            <span class="video-label">Tú</span>
          </div>
          <div class="video-frame">
            <video ref="remoteVideoElement" autoplay playsinline v-show="remoteStream"></video>
            <div v-if="!remoteStream" class="empty-state">Sin vídeo</div>
            <span class="video-label">Jugador</span>
          </div>
        </div>

        <!-- Botones para activar o silenciar el micrófono y la cámara. -->
        <div class="controls">
          <div class="control-group">
            <button class="control-button icon-button" :class="{ inactive: !microphoneEnabled }" type="button"
              :disabled="busy" :aria-pressed="microphoneEnabled"
              :aria-label="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'"
              :title="microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'" @click="toggleMedia('audio')">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2Z" />
                <path v-if="!microphoneEnabled" d="m4 4 16 16" class="icon-slash" />
              </svg>
            </button>
            <span>Micrófono</span>
          </div>
          <div class="control-group">
            <button class="control-button icon-button" :class="{ inactive: !cameraEnabled }" type="button"
              :disabled="busy" :aria-pressed="cameraEnabled"
              :aria-label="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'"
              :title="cameraEnabled ? 'Apagar cámara' : 'Activar cámara'" @click="toggleMedia('video')">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="6" width="12" height="12" rx="2" />
                <path d="m15 10 6-3v10l-6-3Z" />
                <path v-if="!cameraEnabled" d="m4 4 16 16" class="icon-slash" />
              </svg>
            </button>
            <span>Cámara</span>
          </div>

          <div class="control-group" v-if="!cameraEnabled && !screenSharing">
            <button class="control-button" type="button" :disabled="busy" @click="startScreenShare">
              Compartir pantalla
            </button>
            <span>Alternativa a la cámara</span>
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
            v-if="props.callId && props.callRole === 'caller' && callActive"
            class="call-button"
            type="button"
            :disabled="!mediaStream"
            @click="conectarLlamada"
          >
            Conectar videollamada
          </button>
          <button v-if="!callActive && !incomingInvitation" class="call-button icon-button" type="button"
            :disabled="!canStartCall" aria-label="Iniciar llamada" title="Iniciar llamada" @click="startCall">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.56 3.58.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.19 2.46.56 3.58a1 1 0 0 1-.25 1.01l-2.19 2.2Z" />
            </svg>
          </button>
          <button v-else-if="callActive" class="end-call-button icon-button" type="button" aria-label="Colgar"
            title="Colgar" @click="finishCall()">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.56 3.58.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.19 2.46.56 3.58a1 1 0 0 1-.25 1.01l-2.19 2.2Z" />
            </svg>
          </button>
          <p class="call-status" aria-live="polite">{{ callStatus }}</p>
        </div>
      </section>
    </section>
  </main>
</template>

<style scoped>
/* Fondo, contenido y cabecera */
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

/* Cabecera y botón para volver al juego */
.content {
  width: min(100%, 1040px);
  margin: 0 auto;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 24px;
  border-bottom: 1px solid rgba(138, 160, 192, 0.16);
}

.eyebrow {
  margin: 0 0 5px;
  color: #00e5ff;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  color: #e6f1ff;
  font-family: 'Orbitron', system-ui, sans-serif;
  font-size: clamp(24px, 4vw, 34px);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.subtitle {
  margin: 7px 0 0;
  color: #8aa0c0;
  font-size: 16px;
}

.back-button {
  flex: none;
  padding: 10px 15px;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 9px;
  color: #dceaff;
  background: rgba(12, 16, 36, 0.75);
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease;
}

.back-button:hover:not(:disabled) {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.1);
}

.back-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Estado de conexión y mensajes */
.connection-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 18px 0 0;
  padding: 6px 11px;
  border: 1px solid rgba(138, 160, 192, 0.18);
  border-radius: 999px;
  color: #a9bad1;
  background: rgba(12, 16, 36, 0.55);
  font-size: 13px;
}

.connection-status::before {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f5ad42;
  box-shadow: 0 0 10px currentColor;
  content: '';
}

.connection-status.connected {
  color: #93e8c1;
}

.connection-status.connected::before {
  background: #37d995;
}

.error-message {
  margin: 14px 0 0;
  padding: 11px 14px;
  border: 1px solid rgba(255, 96, 116, 0.35);
  border-radius: 10px;
  color: #ffc0c8;
  background: rgba(111, 21, 43, 0.27);
  font-size: 14px;
}

/* Tarjeta principal y espacios de vídeo */
.preview-card {
  display: grid;
  gap: 18px;
  margin-top: 22px;
  padding: clamp(14px, 3vw, 24px);
  border: 1px solid var(--call-border);
  border-radius: 18px;
  background: var(--call-surface);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.3), 0 0 36px rgba(0, 229, 255, 0.05);
  backdrop-filter: blur(14px);
}

.video-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  min-width: 0;
}

.video-frame {
  position: relative;
  display: grid;
  min-height: 250px;
  min-width: 0;
  overflow: hidden;
  place-items: center;
  border: 1px solid rgba(138, 160, 192, 0.2);
  border-radius: 13px;
  background: radial-gradient(circle at center, #151b35, #080a15 70%);
  aspect-ratio: 16 / 9;
}

.video-frame::after {
  position: absolute;
  inset: 0;
  border: 1px solid rgba(0, 229, 255, 0.06);
  border-radius: inherit;
  content: '';
  pointer-events: none;
}

video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
}

.empty-state {
  display: grid;
  gap: 11px;
  place-items: center;
  color: #8aa0c0;
  font-size: 14px;
}

.empty-state::before {
  width: 58px;
  height: 58px;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(0, 229, 255, 0.18), rgba(139, 92, 246, 0.1) 65%, transparent 68%);
  box-shadow: 0 0 30px rgba(0, 229, 255, 0.12);
  content: '';
}

.video-label {
  position: absolute;
  z-index: 1;
  bottom: 12px;
  left: 12px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 7px;
  color: #f4f8ff;
  background: rgba(5, 6, 15, 0.7);
  font-size: 13px;
  backdrop-filter: blur(8px);
}

.camera-off {
  position: absolute;
  z-index: 1;
  right: 12px;
  bottom: 12px;
  padding: 5px 9px;
  border-radius: 7px;
  color: #d9e3f2;
  background: rgba(5, 6, 15, 0.75);
  font-size: 12px;
}

/* Botones de cámara, micrófono y llamada */
.controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 20px;
  width: 100%;
}

.control-group {
  display: grid;
  justify-items: center;
  gap: 6px;
  color: #a7b8d0;
  font-size: 12px;
}

.controls button,
.call-controls button {
  min-height: 42px;
  padding: 8px 12px;
  border: 1px solid rgba(138, 160, 192, 0.25);
  border-radius: 9px;
  color: #dceaff;
  background: rgba(5, 6, 15, 0.55);
  cursor: pointer;
  transition: transform 160ms ease, border-color 160ms ease, background 160ms ease;
}

.controls button:hover:not(:disabled),
.call-controls button:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(0, 229, 255, 0.5);
  background: rgba(0, 229, 255, 0.08);
}

.controls button:disabled,
.call-controls button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.controls .icon-button,
.call-controls .icon-button {
  display: grid;
  width: 48px;
  height: 48px;
  padding: 12px;
  place-items: center;
  border-radius: 50%;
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

/* Selector de jugador, invitación y estado de llamada */
.call-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 0;
  padding-top: 18px;
  border-top: 1px solid rgba(138, 160, 192, 0.16);
}

.call-controls p {
  flex: 1 0 100%;
  margin: 0;
  color: #a7b8d0;
  font-size: 14px;
}

.call-controls label {
  display: grid;
  flex: 1;
  max-width: 360px;
  gap: 6px;
  color: #a7b8d0;
  font-size: 13px;
}

.call-controls select {
  width: 100%;
  min-height: 42px;
  padding: 8px 11px;
  border: 1px solid rgba(138, 160, 192, 0.28);
  border-radius: 8px;
  color: #e6f1ff;
  background: #10152a;
  font: inherit;
}

.call-controls .hint {
  color: #8aa0c0;
}

.invitation {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 14px;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 11px;
  background: rgba(0, 229, 255, 0.06);
}

.invitation p {
  flex: 1 0 100%;
}

.call-controls .invitation button:first-of-type {
  border-color: #00c989;
  color: #04150f;
  background: #37d995;
  font-weight: 700;
}

.call-controls .call-button {
  border-color: #00c989;
  color: #04150f;
  background: #37d995;
}

.call-controls .call-button:hover:not(:disabled) {
  border-color: #00c989;
  background: #37d995;
}

.call-controls .end-call-button {
  border-color: #ff6074;
  color: #fff;
  background: #c8324a;
}

.call-controls .end-call-button:hover:not(:disabled) {
  border-color: #ff6074;
  background: #c8324a;
}

.call-controls .call-status {
  flex: 0 1 auto;
  align-self: center;
  width: auto;
  padding: 7px 11px;
  border: 1px solid rgba(139, 92, 246, 0.28);
  border-radius: 999px;
  color: #c7b6ff;
  background: rgba(139, 92, 246, 0.1);
  font-size: 13px;
}

.call-controls .icon-button:disabled {
  border-color: rgba(138, 160, 192, 0.2);
  color: #8aa0c0;
  background: #252b3d;
}

/* Indicadores de foco para teclado */
.back-button:focus-visible,
.controls button:focus-visible,
.call-controls button:focus-visible {
  outline: 3px solid rgba(0, 229, 255, 0.65);
  outline-offset: 3px;
}

/* Ajustes para pantallas pequeñas */
@media (max-width: 960px) {
  .lab {
    padding: 28px 16px;
  }

  .video-grid {
    grid-template-columns: 1fr;
  }

  .video-frame {
    min-height: 210px;
  }

  .page-header {
    align-items: flex-start;
  }

  .back-button {
    padding: 8px 10px;
  }

  .call-controls .call-status {
    flex-basis: 100%;
  }
}
</style>
