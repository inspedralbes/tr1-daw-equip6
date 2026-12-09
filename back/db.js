require('dotenv').config();
const mysql = require('mysql2/promise');

// Un "pool" es un grupo de conexiones listas para reutilizar.
// Los datos salen de las variables de entorno (DB_HOST=db dentro de Docker).
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10
});

// Busca al usuario por nombre. Si existe, actualiza su color.
// Si no existe, lo crea. En los dos casos devuelve su id de la base de datos.
async function obtenirOCrearUsuari(nom, color) {

    const [files] = await pool.query(
        'SELECT id FROM users WHERE username = ?',
        [nom]
    );

    if (files.length > 0) {
        const id = files[0].id;
        await pool.query('UPDATE users SET color_hex = ? WHERE id = ?', [color, id]);
        return id;
    }

    const [resultat] = await pool.query(
        'INSERT INTO users (username, color_hex) VALUES (?, ?)',
        [nom, color]
    );
    return resultat.insertId;
}

async function guardarMejorPuntuacion(userId, gameSlug, scoreValue) {
    const [games] = await pool.query(
        'SELECT id FROM games WHERE slug = ?',
        [gameSlug]
    );

    if (games.length === 0) {
        throw new Error(`Juego no encontrado: ${gameSlug}`);
    }

    await pool.query(
        `INSERT INTO scores (user_id, game_id, score_value)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
            score_value = IF(VALUES(score_value) > score_value, VALUES(score_value), score_value),
            played_at = IF(VALUES(score_value) > score_value, CURRENT_TIMESTAMP, played_at)`,
        [userId, games[0].id, scoreValue]
    );
}

async function obtenirClasificacion(gameSlug) {
    const [filas] = await pool.query(
        `SELECT users.username, scores.score_value
         FROM scores
         JOIN users ON users.id = scores.user_id
         JOIN games ON games.id = scores.game_id
         WHERE games.slug = ?
         ORDER BY scores.score_value DESC, scores.played_at ASC
         LIMIT 10`,
        [gameSlug]
    );

    return filas;
}

module.exports = {
    pool,
    obtenirOCrearUsuari,
    guardarMejorPuntuacion,
    obtenirClasificacion
};