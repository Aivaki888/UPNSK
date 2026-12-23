<?php

declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    // Keep real hosting credentials in config/database.local.php (never commit it).
    $localConfigFile = __DIR__ . '/database.local.php';
    $localConfig = is_file($localConfigFile) ? require $localConfigFile : [];
    if (!is_array($localConfig)) {
        $localConfig = [];
    }

    $value = static function (string $key, string $default = '') use ($localConfig): string {
        $environmentValue = getenv($key);
        if ($environmentValue !== false && $environmentValue !== '') {
            return (string) $environmentValue;
        }
        return isset($localConfig[$key]) ? (string) $localConfig[$key] : $default;
    };

    $host = $value('DB_HOST', '127.0.0.1');
    $name = $value('DB_NAME');
    $user = $value('DB_USER');
    $pass = $value('DB_PASS');
    $port = $value('DB_PORT', '3306');
    $socket = $value('DB_SOCKET');

    if ($name === '' || $user === '') {
        http_response_code(500);
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Настройка базы данных</title>';
        echo '<body style="font:16px/1.5 Arial,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1rem">';
        echo '<h1>Нужно настроить подключение к MySQL</h1>';
        echo '<p>Создайте файл <code>config/database.local.php</code> по образцу ';
        echo '<code>config/database.local.php.example</code> и укажите данные базы из панели хостинга.</p>';
        echo '</body></html>';
        exit;
    }

    $dsn = $socket !== ''
        ? sprintf('mysql:unix_socket=%s;dbname=%s;charset=utf8mb4', $socket, $name)
        : sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name);

    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $e) {
        error_log('PlayGift database connection failed: ' . $e->getMessage());
        http_response_code(500);
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="ru"><meta charset="utf-8"><title>База данных недоступна</title>';
        echo '<body style="font:16px/1.5 Arial,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1rem">';
        echo '<h1>Не удалось подключиться к MySQL</h1>';
        echo '<p>Проверьте адрес сервера, имя базы, пользователя и пароль в настройках сайта.</p>';
        echo '</body></html>';
        exit;
    }

    return $pdo;
}
