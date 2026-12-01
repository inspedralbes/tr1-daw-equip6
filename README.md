# Despliegue de la aplicación con Docker

## 1. Descripción del proyecto

La aplicación está formada por dos servicios principales:

- **Backend:** Node.js con Express y Socket.IO.
- **Frontend:** Vue.js compilado para producción y servido mediante Nginx.
- **Nginx:** sirve el frontend, gestiona HTTPS y redirige las conexiones Socket.IO al backend.
- **Docker Compose:** construye y ejecuta los contenedores.

### Puertos utilizados

| Servicio | Puerto |
|---|---:|
| HTTP | 8080 |
| HTTPS | 8443 |
| Backend Node.js | 3000 |

Acceso a la aplicación:

- **HTTP:** `http://spacebar.daw.inspedralbes.cat:8080`
- **HTTPS:** `https://spacebar.daw.inspedralbes.cat:8443`

## 2. Estructura del proyecto

```text
tr1-daw-equip6/
├── back/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── .env
│   ├── package.json
│   ├── package-lock.json
│   └── ...
├── front/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── nginx.conf
│   ├── package.json
│   ├── package-lock.json
│   └── ...
├── docker-compose.yml
└── .gitignore
```

Los certificados HTTPS se guardan fuera del repositorio:

```text
/home/dockeruser/certificados/spacebar/
├── accounts/
├── archive/
├── live/
└── renewal/
```

**Nota:** Es importante conservar la estructura completa porque los archivos de `live/` son enlaces simbólicos a los certificados almacenados en `archive/`.

## 3. Archivos importantes

### Dockerfile del backend

Instala las dependencias de Node.js y ejecuta el servidor:

```dockerfile
FROM node:22.16.0-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
```

Es necesario que `package-lock.json` esté disponible para utilizar `npm ci`.

### Dockerfile del frontend

Utiliza dos etapas: una primera etapa para compilar Vue y una segunda para servir los archivos generados mediante Nginx.

```dockerfile
FROM node:22.16.0-alpine AS build

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28.0-alpine

COPY --from=build /app/dist /usr/share/nginx/html

COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080 8443
```

### Configuración de Nginx

El archivo `front/nginx.conf` configura HTTP, HTTPS, el frontend Vue y la conexión Socket.IO con el backend:

```nginx
server {
    listen 8080;
    server_name spacebar.daw.inspedralbes.cat;

    server_tokens off;

    return 301 https://$host:8443$request_uri;
}

server {
    listen 8443 ssl;
    server_name spacebar.daw.inspedralbes.cat;

    server_tokens off;

    ssl_certificate /etc/nginx/certs/live/spacebar.daw.inspedralbes.cat/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/live/spacebar.daw.inspedralbes.cat/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    root /usr/share/nginx/html;
    index index.html;

    location /socket.io/ {
        proxy_pass http://back:3000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_read_timeout 86400;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 4. Docker Compose

El archivo `docker-compose.yml` define los servicios, sus puertos y el volumen de certificados.

Ejemplo de configuración:

```yaml
services:
  back:
    build: ./back
    container_name: node
    env_file:
      - ./back/.env
    ports:
      - "${BACK_PORT:-3000}:3000"
    restart: unless-stopped

  front:
    build: ./front
    container_name: vue
    ports:
      - "8080:8080"
      - "8443:8443"
    volumes:
      - /home/dockeruser/certificados/spacebar:/etc/nginx/certs:ro
    depends_on:
      - back
    restart: unless-stopped
```

Si el archivo Compose definitivo incluye un `healthcheck` para Nginx, debe conservarse.

El volumen de certificados se monta en modo solo lectura (`ro`), de modo que Nginx puede utilizarlos sin modificarlos.

## 5. Preparación del servidor

El servidor utiliza Ubuntu 24.04 y Docker Rootless. Los contenedores se ejecutan con el usuario específico `dockeruser`, sin utilizar el daemon tradicional de Docker como root.

**Acceder al usuario:**

```bash
su - dockeruser
```

**Comprobar que Docker funciona:**

```bash
docker ps
```

**Comprobar el servicio de Docker Rootless:**

```bash
systemctl --user status docker
```

El servicio está configurado para iniciarse automáticamente mediante `loginctl enable-linger`.

## 6. Variables de entorno

El archivo `back/.env` contiene las variables de configuración del backend.

Ejemplo orientativo:

```env
NODE_ENV=production
PORT=3000

DB_HOST=
DB_PORT=
DB_NAME=
DB_USER=
DB_PASSWORD=
```

Hay que completar las variables que realmente utilice la aplicación.

**Importante:** No se deben subir los archivos `.env` a GitHub, ya que pueden contener contraseñas y otros datos privados. Cuando se actualice el proyecto mediante Git, el archivo debe seguir estando disponible en el servidor.

## 7. Generación de certificados HTTPS

Los certificados se generan utilizando Certbot mediante Docker y el desafío DNS.

Comando utilizado inicialmente:

```bash
docker run --rm -it \
  -v "$PWD/front/certs:/etc/letsencrypt" \
  -v "$PWD/front/certbot-work:/var/lib/letsencrypt" \
  certbot/certbot certonly \
  --manual \
  --preferred-challenges dns \
  --config-dir /etc/letsencrypt \
  --work-dir /var/lib/letsencrypt \
  --logs-dir /var/lib/letsencrypt/logs \
  -d spacebar.daw.inspedralbes.cat
```

Certbot solicita crear un registro TXT en el DNS para verificar que se controla el dominio.

Una vez generado el certificado, se copia fuera del proyecto:

```bash
mkdir -p /home/dockeruser/certificados/spacebar

cp -a front/certs/. /home/dockeruser/certificados/spacebar/
```

Se debe copiar toda la carpeta, no solamente `live/`, porque los enlaces simbólicos de `live/` apuntan a los archivos de `archive/`.

**Renovación:** Al utilizar el modo manual con desafío DNS, la renovación requiere volver a realizar la
