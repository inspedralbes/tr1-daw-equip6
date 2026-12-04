# Configuración HTTPS en desarrollo

Para el entorno de desarrollo utilizamos certificados SSL autofirmados generados con OpenSSL. Esto permite trabajar con HTTPS en local sin depender de un dominio público ni de Let's Encrypt.

## 1. Crear los directorios

Desde la raíz del proyecto ejecutamos:

```bash
mkdir -p front/certs
```

## 2. Generar los certificados

Ejecutamos el siguiente comando para generar un certificado autofirmado válido durante 365 días:

```bash
openssl req -x509 -nodes -days 365 \
  -newkey rsa:2048 \
  -keyout front/certs/privkey.pem \
  -out front/certs/fullchain.pem \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Se generarán dos archivos:

- `privkey.pem`: clave privada del certificado.
- `fullchain.pem`: certificado SSL.

## 3. Configuración de Docker Compose

En `docker-compose.yml` compartimos los certificados con el contenedor de Nginx:

```yaml
services:
  front:
    build: ./front
    container_name: vue
    ports:
      - "8080:8080"
      - "8443:8443"
    volumes:
      - ./front/certs:/etc/nginx/certs:ro
    restart: unless-stopped
```

El volumen permite que Nginx acceda a los certificados desde el contenedor.

## 4. Configuración de Nginx

En `front/nginx/default.conf` configuramos HTTP y HTTPS:

```nginx
server {
    listen 8080;
    server_name localhost;

    return 301 https://$host:8443$request_uri;
}

server {
    listen 8443 ssl;
    server_name localhost;

    ssl_certificate /etc/nginx/certs/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/privkey.pem;

    location / {
        root /usr/share/nginx/html;
        index index.html;
        try_files $uri $uri/ /index.html;
    }
}
```

## 5. Arrancar los contenedores

Desde la raíz del proyecto ejecutamos:

```bash
docker compose up -d --build
```

Para comprobar que los contenedores están funcionando:

```bash
docker compose ps
```

Para consultar los registros de Nginx:

```bash
docker compose logs -f front
```

## 6. Acceder a la aplicación

Podemos acceder mediante las siguientes direcciones:

- HTTP: http://localhost:8080
- HTTPS: https://localhost:8443

**Nota:** Como utilizamos un certificado autofirmado, el navegador mostrará una advertencia de seguridad. Es normal en desarrollo, ya que el certificado no está firmado por una autoridad certificadora de confianza.

## 7. Seguridad

Los certificados autofirmados deben utilizarse únicamente en desarrollo.

No debemos subir la clave privada (`privkey.pem`) a GitHub. Se recomienda añadir los certificados al `.gitignore`:

```gitignore
front/certs/
```

En producción utilizaremos certificados emitidos por Let's Encrypt.

## Coturn para videollamadas

En pruebas locales, WebRTC puede usar STUN y no necesita Coturn si la conexión directa funciona. Coturn sirve como relay TURN alternativo cuando la red impide esa conexión. Configura las credenciales del backend en `back/.env` y las del servicio en `back/.env.coturn`, usando el mismo `TURN_SHARED_SECRET` en ambos. Consulta [la documentación de comunicaciones](./doc/README.md) para el perfil Docker, los puertos y los requisitos de red.
