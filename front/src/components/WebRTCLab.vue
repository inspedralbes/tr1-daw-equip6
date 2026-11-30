<script setup>
import { onBeforeUnmount, ref } from 'vue';

const videoElement = ref(null);
const mediaStream = ref(null);
const cameraEnabled = ref(false);
const microphoneEnabled = ref(false);
const busy = ref(false);
const errorMessage = ref('');

async function startPreview() {
  if (!navigator.mediaDevices?.getUserMedia) {
    errorMessage.value = 'Este navegador no permite acceder a la cámara y al micrófono.';
    return;
  }

  busy.value = true;
  errorMessage.value = '';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: true,
    });

    mediaStream.value = stream;
    cameraEnabled.value = stream.getVideoTracks().some((track) => track.enabled);
    microphoneEnabled.value = stream.getAudioTracks().some((track) => track.enabled);
    videoElement.value.srcObject = stream;
  } catch (error) {
    const messages = {
      NotAllowedError: 'Permite el acceso a la cámara y al micrófono para continuar.',
      NotFoundError: 'No se encontró una cámara o un micrófono disponible.',
      NotReadableError: 'La cámara o el micrófono están siendo usados por otra aplicación.',
      OverconstrainedError: 'No se pudo iniciar un dispositivo con la configuración solicitada.',
    };
    errorMessage.value = messages[error?.name]
      || `No se pudo iniciar la vista previa${error?.message ? `: ${error.message}` : '.'}`;
  } finally {
    busy.value = false;
  }
}

function toggleTrack(kind) {
  const track = mediaStream.value?.getTracks().find((item) => item.kind === kind);
  if (!track) return;

  track.enabled = !track.enabled;
  if (kind === 'video') cameraEnabled.value = track.enabled;
  if (kind === 'audio') microphoneEnabled.value = track.enabled;
}

function stopPreview() {
  mediaStream.value?.getTracks().forEach((track) => track.stop());
  mediaStream.value = null;
  if (videoElement.value) videoElement.value.srcObject = null;
  cameraEnabled.value = false;
  microphoneEnabled.value = false;
}

onBeforeUnmount(stopPreview);
</script>

<template>
  <main class="lab">
    <section class="content" aria-labelledby="page-title">
      <h1 id="page-title">Prueba de videollamada</h1>
      <p class="description">
        Comprueba la cámara y el micrófono. Esta pantalla todavía no conecta con otras personas.
      </p>

      <section class="preview-card" aria-label="Vista previa local">
        <div class="video-frame">
          <video ref="videoElement" autoplay playsinline muted></video>
          <div v-if="!mediaStream" class="empty-state">
            <span>La vista previa aparecerá aquí</span>
          </div>
          <span v-if="mediaStream && !cameraEnabled" class="camera-off">
            Cámara desactivada
          </span>
        </div>

        <p v-if="errorMessage" class="error-message" role="alert">
          {{ errorMessage }}
        </p>

        <div class="controls">
          <button
            class="control-button"
            :class="{ inactive: !microphoneEnabled }"
            type="button"
            :disabled="!mediaStream"
            :aria-pressed="microphoneEnabled"
            @click="toggleTrack('audio')"
          >
            {{ microphoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono' }}
          </button>
          <button
            class="control-button"
            :class="{ inactive: !cameraEnabled }"
            type="button"
            :disabled="!mediaStream"
            :aria-pressed="cameraEnabled"
            @click="toggleTrack('video')"
          >
            {{ cameraEnabled ? 'Apagar cámara' : 'Activar cámara' }}
          </button>
          <button
            v-if="!mediaStream"
            class="start-button"
            type="button"
            :disabled="busy"
            @click="startPreview"
          >
            {{ busy ? 'Conectando dispositivos…' : 'Probar cámara y micrófono' }}
          </button>
          <button v-else class="end-button" type="button" @click="stopPreview">
            Finalizar prueba
          </button>
        </div>
      </section>

      <p class="privacy-note">
        El audio y el vídeo de esta prueba no se envían a ningún servidor.
      </p>
      <a class="back-link" href="/">← Volver a Pixel Plaza</a>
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
button, a { font: inherit; }
.lab { min-height: 100vh; padding: 40px 20px; }
.content { width: min(100%, 680px); margin: 0 auto; }
h1 { margin: 0 0 8px; font-size: 28px; }
.description { margin: 0; color: #555; line-height: 1.5; }
.preview-card { margin-top: 22px; }
.video-frame { position: relative; display: grid; min-height: 240px; overflow: hidden; place-items: center; background: #161616; aspect-ratio: 16 / 9; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.empty-state { color: #fff; font-size: 14px; }
.camera-off { position: absolute; right: 10px; bottom: 10px; padding: 6px 9px; color: #fff; background: #333; font-size: 12px; }
.error-message { margin: 10px 0 0; color: #b42318; font-size: 14px; }
.controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.controls button { min-height: 40px; padding: 8px 12px; border: 1px solid #bbb; border-radius: 4px; background: #fff; cursor: pointer; }
.controls button:disabled { opacity: .5; cursor: not-allowed; }
.start-button { border-color: #333 !important; color: #fff; background: #333 !important; }
.privacy-note { margin: 14px 0 0; color: #555; font-size: 12px; }
.back-link { display: inline-block; margin-top: 18px; color: #333; font-size: 13px; }

@media (max-width: 560px) {
  .lab { padding: 28px 16px; }
  .video-frame { min-height: 190px; }
}
</style>
