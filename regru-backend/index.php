<?php
declare(strict_types=1);

const SESSION_LIFETIME = 604800;
const EMAIL_LIFETIME = 43200;
const EMAIL_CODE_LIFETIME = 600;
const DEFAULT_ADMIN_EMAIL = 'iliyapolikarpov@gmail.com';
const DEFAULT_MAIL_FROM = 'no-reply@ilyapolikarpov.ru';
const MAX_JSON_BODY = 1048576;
const MAX_IMAGE_BYTES = 10485760;

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$configFile = __DIR__ . '/config.php';
$config = is_file($configFile) ? require $configFile : [];
$path = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/');
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

function respond(mixed $data, int $status = 200, array $headers = []): never
{
    http_response_code($status);
    foreach ($headers as $name => $value) header($name . ': ' . $value);
    if ($status !== 204) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }
    exit;
}

function fail(string $message, int $status = 400): never
{
    respond(['error' => $message], $status);
}

function database(array $config): PDO
{
    static $pdo;
    $stage = 'connect';
    if ($pdo instanceof PDO) return $pdo;
    foreach (['db_host', 'db_name', 'db_user', 'db_password'] as $key) {
        if (!isset($config[$key]) || $config[$key] === '' || str_starts_with((string) $config[$key], 'YOUR_')) {
            fail('Сначала настройте подключение к MySQL в api/config.php', 503);
        }
    }
    try {
        $pdo = new PDO(
            'mysql:host=' . $config['db_host'] . ';dbname=' . $config['db_name'] . ';charset=utf8mb4',
            $config['db_user'],
            $config['db_password'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false],
        );
        $stage = 'create-cases';
        $pdo->exec("CREATE TABLE IF NOT EXISTS stage_cases (
            id VARCHAR(80) PRIMARY KEY,
            position INT NOT NULL,
            title VARCHAR(160) NOT NULL,
            description TEXT NOT NULL,
            categories TEXT NOT NULL,
            tags TEXT NOT NULL,
            image VARCHAR(2048) NOT NULL,
            href VARCHAR(2048) NOT NULL DEFAULT '',
            detail_json LONGTEXT NULL,
            featured TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX cases_position_idx (position)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $stage = 'create-categories';
        $pdo->exec("CREATE TABLE IF NOT EXISTS stage_case_categories (
            id VARCHAR(80) PRIMARY KEY,
            label VARCHAR(40) NOT NULL,
            position INT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $stage = 'create-migrations';
        $pdo->exec("CREATE TABLE IF NOT EXISTS portfolio_migrations (
            id VARCHAR(80) PRIMARY KEY,
            applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $stage = 'create-login-attempts';
        $pdo->exec("CREATE TABLE IF NOT EXISTS admin_login_attempts (
            ip VARCHAR(45) PRIMARY KEY,
            window_started INT NOT NULL,
            attempt_count INT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $stage = 'create-email-limits';
        $pdo->exec("CREATE TABLE IF NOT EXISTS admin_email_limits (
            bucket VARCHAR(100) PRIMARY KEY,
            window_started INT NOT NULL,
            request_count INT NOT NULL,
            last_requested INT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        // A separate catalogue preserves the previous site's tables for rollback.
        $stage = 'seed-stage-catalog';
        if (!$pdo->query("SELECT id FROM portfolio_migrations WHERE id='stage-catalog-v1'")->fetch()) {
            $pdo->beginTransaction();
            if ($pdo->exec("INSERT IGNORE INTO portfolio_migrations (id) VALUES ('stage-catalog-v1')")) {
                $read = static fn($name) => json_decode(file_get_contents(dirname(__DIR__) . '/content/' . $name), true, 512, JSON_THROW_ON_ERROR);
                $category = $pdo->prepare('INSERT INTO stage_case_categories (id,label,position) VALUES (?,?,?)');
                foreach ($read('catalog-categories.json') as $row) $category->execute([$row['id'],$row['label'],$row['position']]);
                $insert = $pdo->prepare('INSERT INTO stage_cases (id,position,title,description,categories,tags,image,href,detail_json,featured) VALUES (?,?,?,?,?,?,?,?,?,?)');
                foreach ($read('case-preview.json') as $position => $row) {
                    $insert->execute([$row['id'],$position,$row['title'],$row['description'],json_encode($row['categories']),json_encode($row['tags']),$row['image'],$row['href'],json_encode($row['detail']),$row['homePosition']]);
                }
            }
            $pdo->commit();
        }
        if (!$pdo->query("SELECT id FROM portfolio_migrations WHERE id='case-copy-20261203'")->fetch()) {
            $pdo->beginTransaction();
            if ($pdo->exec("INSERT IGNORE INTO portfolio_migrations (id) VALUES ('case-copy-20261203')")) {
                $read = $pdo->prepare('SELECT detail_json FROM stage_cases WHERE id=? FOR UPDATE');
                $write = $pdo->prepare('UPDATE stage_cases SET detail_json=? WHERE id=?');
                foreach ([
                    'case-001' => ['реальнхы', 'реальных'],
                    'case-row-filter' => ['ошибками перестали', 'ошибкам перестали'],
                    'case-005' => ['все нужны для', 'все нужные для'],
                ] as $id => [$old, $new]) {
                    $read->execute([$id]);
                    $json = $read->fetchColumn();
                    if (!$json) continue;
                    $detail = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
                    array_walk_recursive($detail, static function (&$value) use ($old, $new) {
                        if (is_string($value)) $value = str_replace($old, $new, $value);
                    });
                    $updated = json_encode($detail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
                    if ($detail !== json_decode($json, true)) $write->execute([$updated, $id]);
                }
            }
            $pdo->commit();
        }
        $source = dirname(__DIR__) . '/content/ozon-restored.json';
        if (is_file($source) && !$pdo->query("SELECT id FROM portfolio_migrations WHERE id='restore-ozon-v1'")->fetch()) {
            $row = json_decode(file_get_contents($source), true, 512, JSON_THROW_ON_ERROR);
            $pdo->beginTransaction();
            if ($pdo->exec("INSERT IGNORE INTO portfolio_migrations (id) VALUES ('restore-ozon-v1')")) {
                $path = '/cases/' . $row['detail']['slug'] . '/';
                $existing = $pdo->prepare('SELECT id FROM stage_cases WHERE id=? OR href=?');
                $existing->execute([$row['id'], $path]);
                if (!$existing->fetch()) {
                    $position = (int) $pdo->query('SELECT COALESCE(MAX(position),-1)+1 FROM stage_cases')->fetchColumn();
                    $insert = $pdo->prepare('INSERT INTO stage_cases (id,position,title,description,categories,tags,image,href,detail_json,featured) VALUES (?,?,?,?,?,?,?,?,?,0)');
                    $insert->execute([$row['id'],$position,$row['title'],$row['description'],json_encode($row['categories']),json_encode($row['tags']),$row['image'],$path,json_encode($row['detail'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
                }
            }
            $pdo->commit();
        }
        return $pdo;
    } catch (PDOException $error) {
        error_log('Portfolio database error at ' . $stage . ': ' . $error->getMessage());
        fail('Не удалось подключиться к MySQL или подготовить таблицы. Проверьте настройки базы.', 503);
    }
}

function bodyJson(): array
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > MAX_JSON_BODY) fail('Слишком большой запрос', 413);
    $decoded = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($decoded)) fail('Не удалось прочитать данные запроса');
    return $decoded;
}

function sameOrigin(): bool
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    return $origin !== '' && strtolower($origin) === strtolower((isHttps() ? 'https://' : 'http://') . $host);
}

function isHttps(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function requireOrigin(): void
{
    if (!sameOrigin()) fail('Запрос отклонён', 403);
}

function requireAdmin(array $config): void
{
    requireEmailAccess($config);
    if (empty($_SESSION['portfolio_admin']) || (int) ($_SESSION['portfolio_admin_exp'] ?? 0) <= time()) {
        session_write_close();
        fail('Войдите в админку, чтобы продолжить', 401);
    }
    $_SESSION['portfolio_admin_exp'] = time() + SESSION_LIFETIME;
}

function startSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    // Email verification and password entry both happen on this origin.
    session_name('portfolio_secure_admin');
    session_set_cookie_params(['lifetime' => SESSION_LIFETIME, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', (string) SESSION_LIFETIME);
    session_start();
}

function adminEmail(array $config): string
{
    return strtolower(trim((string) ($config['admin_email'] ?? DEFAULT_ADMIN_EMAIL)));
}

function mailFrom(array $config): string
{
    return strtolower(trim((string) ($config['mail_from'] ?? DEFAULT_MAIL_FROM)));
}

function emailConfigured(array $config): bool
{
    return filter_var(adminEmail($config), FILTER_VALIDATE_EMAIL) !== false
        && filter_var(mailFrom($config), FILTER_VALIDATE_EMAIL) !== false
        && preg_match('/^[a-z0-9._%+-]+@[a-z0-9.-]+$/D', mailFrom($config)) === 1
        && function_exists('mail');
}

function emailAccess(array $config): bool
{
    if (!emailConfigured($config)) return false;
    startSession();
    return hash_equals(adminEmail($config), (string) ($_SESSION['email_verified'] ?? ''))
        && (int) ($_SESSION['email_verified_until'] ?? 0) > time();
}

function requireEmailAccess(array $config): void
{
    if (!emailConfigured($config)) fail('Почта для входа не настроена', 503);
    if (!emailAccess($config)) fail('Доступ запрещён', 403);
}

function requireEmailForm(): void
{
    startSession();
    $expected = (string) ($_SESSION['email_csrf'] ?? '');
    $provided = $_POST['csrf'] ?? null;
    if ($expected === '' || !is_string($provided) || !hash_equals($expected, $provided)) fail('Запрос отклонён', 403);
}

function adminUnavailable(array $config, string $notice = ''): never
{
    $ready = emailConfigured($config);
    http_response_code($ready ? 403 : 503);
    header('Content-Type: text/html; charset=utf-8');
    header('X-Robots-Tag: noindex, nofollow');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'");
    $action = '';
    if ($ready) {
        startSession();
        if (empty($_SESSION['email_csrf'])) $_SESSION['email_csrf'] = bin2hex(random_bytes(32));
        $csrf = htmlspecialchars((string) $_SESSION['email_csrf'], ENT_QUOTES, 'UTF-8');
        $pending = !empty($_SESSION['email_code_hash']) && (int) ($_SESSION['email_code_expires'] ?? 0) > time();
        $requestLabel = $pending ? 'Отправить новый код' : 'Получить код на почту';
        if ($pending) {
            $action .= '<p>Код отправлен на почту. Он действует 10 минут.</p><form method="post" action="/api/admin/email/verify"><input type="hidden" name="csrf" value="' . $csrf . '"><label for="code">Код из письма</label><input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" required><button type="submit">Продолжить</button></form>';
        }
        $action .= '<form method="post" action="/api/admin/email/request"><input type="hidden" name="csrf" value="' . $csrf . '"><button type="submit">' . $requestLabel . '</button></form>';
    }
    $message = $notice === '' ? '' : '<p role="status">' . htmlspecialchars($notice, ENT_QUOTES, 'UTF-8') . '</p>';
    echo '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Страница недоступна</title><style>body{font:18px/1.5 system-ui,sans-serif;background:#e2e6e7;color:#152442;min-height:100vh;display:grid;place-items:center;margin:0}main{background:#fff;border-radius:24px;padding:40px;max-width:480px;margin:20px}h1{font-size:32px;margin:0 0 12px}form{margin-top:20px}label{display:block}input,button{font:inherit;padding:12px;border-radius:10px;box-sizing:border-box}input{width:100%;border:1px solid #9ca6b8;margin:8px 0}button{background:#0647f8;border:0;color:#fff;cursor:pointer}</style><main><h1>Страница недоступна</h1><p>Для доступа к админке подтвердите адрес электронной почты.</p>' . $message . $action . '</main></html>';
    exit;
}

function reserveEmailRequest(PDO $db): bool
{
    $now = time();
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $buckets = [['global', 30, 0], ['ip:' . hash('sha256', $ip), 5, 60]];
    $db->beginTransaction();
    try {
        foreach ($buckets as [$bucket, $limit, $cooldown]) {
            $db->prepare('INSERT IGNORE INTO admin_email_limits (bucket,window_started,request_count,last_requested) VALUES (?,?,0,0)')->execute([$bucket, $now]);
            $query = $db->prepare('SELECT window_started,request_count,last_requested FROM admin_email_limits WHERE bucket=? FOR UPDATE');
            $query->execute([$bucket]);
            $row = $query->fetch();
            $count = $now - (int) $row['window_started'] >= 3600 ? 0 : (int) $row['request_count'];
            if ($count >= $limit || $now - (int) $row['last_requested'] < $cooldown) {
                $db->rollBack();
                return false;
            }
            $db->prepare('UPDATE admin_email_limits SET window_started=?,request_count=?,last_requested=? WHERE bucket=?')
                ->execute([$count === 0 ? $now : (int) $row['window_started'], $count + 1, $now, $bucket]);
        }
        $db->commit();
        return true;
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }
}

function sendEmailCode(array $config, string $code): bool
{
    $from = mailFrom($config);
    $headers = "From: Portfolio <{$from}>\r\nContent-Type: text/plain; charset=UTF-8\r\nX-Auto-Response-Suppress: All";
    $body = "Код для входа в админку: {$code}\nДействует 10 минут. Если вы не запрашивали код, просто удалите письмо.\n";
    return mail(adminEmail($config), 'Portfolio admin login code', $body, $headers, '-f' . $from);
}

function serveAdminFile(string $path, array $config): never
{
    if (!emailAccess($config)) adminUnavailable($config);
    $name = trim(substr($path, strlen('admin')), '/');
    if ($name === '') $name = 'index.html';
    $types = ['index.html' => 'text/html', 'admin.css' => 'text/css', 'admin.js' => 'text/javascript', 'stage-editor.js' => 'text/javascript', 'detail-editor.js' => 'text/javascript'];
    if (!isset($types[$name]) || !in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) fail('Маршрут не найден', 404);
    $file = dirname(__DIR__) . '/admin/' . $name;
    if (!is_file($file)) fail('Маршрут не найден', 404);
    header('Content-Type: ' . $types[$name] . '; charset=utf-8');
    header('X-Robots-Tag: noindex, nofollow');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') readfile($file);
    exit;
}

function validLabel(mixed $value): ?string
{
    $label = trim((string) $value);
    return $label !== '' && mb_strlen($label) <= 40 ? $label : null;
}

function validCase(array $value, array $allowed): array
{
    $title = trim((string) ($value['title'] ?? ''));
    $description = trim((string) ($value['description'] ?? ''));
    $image = trim((string) ($value['image'] ?? ''));
    $href = trim((string) ($value['href'] ?? ''));
    $detail = validDetail($value['detail'] ?? null);
    $categories = array_values(array_unique(array_map('strval', is_array($value['categories'] ?? null) ? $value['categories'] : [])));
    $tags = array_values(array_filter(array_map(static fn($tag) => trim((string) $tag), is_array($value['tags'] ?? null) ? $value['tags'] : []), static fn($tag) => $tag !== ''));
    if ($title === '' || mb_strlen($title) > 160) fail('Заголовок обязателен и должен быть короче 160 символов');
    if ($description === '' || mb_strlen($description) > 5000) fail('Описание обязательно и должно быть короче 5000 символов');
    if ($image === '' || mb_strlen($image) > 2048) fail('Добавьте обложку проекта');
    if (array_diff($categories, $allowed)) fail('Выберите допустимые категории');
    if (count($tags) > 5 || array_filter($tags, static fn($tag) => mb_strlen($tag) > 40)) fail('Можно указать не более пяти тегов по 40 символов');
    if ($href !== '' && (!filter_var($href, FILTER_VALIDATE_URL) || !in_array(strtolower((string) parse_url($href, PHP_URL_SCHEME)), ['https', 'http'], true))) fail('Проверьте ссылку на проект');
    $isLocalImage = preg_match('~^/(?:images(?:/[A-Za-z0-9_-]+)*|uploads/cases)/[A-Za-z0-9._-]+$~', $image) === 1;
    if (!$isLocalImage && (!filter_var($image, FILTER_VALIDATE_URL) || parse_url($image, PHP_URL_SCHEME) !== 'https')) fail('Укажите файл сайта или публичную HTTPS-ссылку на обложку');
    return ['title' => $title, 'description' => $description, 'image' => $image, 'href' => $href, 'detail' => $detail, 'categories' => $categories, 'tags' => $tags, 'featured' => ($value['featured'] ?? false) === true];
}

function stageText(mixed $value): mixed
{
    if (is_string($value) && trim($value) !== '' && mb_strlen($value) <= 10000) return $value;
    if (!is_array($value) || !array_is_list($value)) fail('Проверьте текст этапа');
    $result = [];
    foreach ($value as $run) {
        if (!is_string($run['text'] ?? null)) fail('Проверьте текст ссылки');
        $item = ['text' => $run['text']];
        if (!empty($run['href'])) {
            if (!validWebLink($run['href'])) fail('Проверьте ссылку');
            $item['href'] = $run['href'];
        }
        $result[] = $item;
    }
    $text = implode('', array_column($result, 'text'));
    if (trim($text) === '' || mb_strlen($text) > 10000) fail('Проверьте длину текста');
    return $result;
}

function validWebLink(mixed $url): bool
{
    return is_string($url) && filter_var($url, FILTER_VALIDATE_URL) && in_array(parse_url($url, PHP_URL_SCHEME), ['http','https'], true);
}

function validDetail(mixed $detail): ?array
{
    if ($detail === null) return null;
    if (!is_array($detail)) fail('Проверьте данные страницы кейса');
    $slug = trim((string) ($detail['slug'] ?? ''));
    $title = trim((string) ($detail['title'] ?? ''));
    $isStages = ($detail['layout'] ?? '') === 'stages';
    $description = $isStages ? stageText($detail['description'] ?? null) : trim((string) ($detail['description'] ?? ''));
    $multipleTasks = ($detail['multipleTasks'] ?? false) === true;
    $tasks = $detail['tasks'] ?? null;
    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) || strlen($slug) > 80 || $slug === 'detail') fail('Адрес страницы: латиница, цифры и дефисы, до 80 символов');
    if ($title === '' || mb_strlen($title) > 200 || $description === '' || (is_string($description) && mb_strlen($description) > 10000)) fail('Проверьте заголовок и описание страницы');
    if (!is_array($tasks) || !array_is_list($tasks) || !$tasks || (!$multipleTasks && count($tasks) !== 1)) fail('Добавьте задачи страницы');
    $cleanTasks = [];
    foreach ($tasks as $task) {
        if (!is_array($task)) fail('Проверьте задачу');
        $taskTitle = trim((string) ($task['title'] ?? ''));
        if (($multipleTasks && $taskTitle === '') || mb_strlen($taskTitle) > 200) fail('Проверьте название задачи');
        $copy = [];
        foreach (['problem', 'task', 'process', 'result'] as $field) {
            if (($detail['layout'] ?? '') === 'stages') {
                $copy[$field] = stageText($task[$field] ?? null);
                continue;
            }
            $copy[$field] = trim((string) ($task[$field] ?? ''));
            if ($copy[$field] === '' || mb_strlen($copy[$field]) > 10000) fail('Заполните все поля задачи (до 10000 символов каждое)');
        }
        $sections = $task['sections'] ?? [];
        if (!is_array($sections) || !array_is_list($sections)) fail('Проверьте подзадачи');
        $cleanSections = [];
        foreach ($sections as $section) {
            if (!is_array($section)) fail('Проверьте подзадачу');
            $sectionTitle = trim((string) ($section['title'] ?? ''));
            $columns = (int) ($section['columns'] ?? 3);
            if (mb_strlen($sectionTitle) > 200 || !in_array($columns, [3, 4], true)) fail('Проверьте название и число колонок подзадачи');
            $images = $section['images'] ?? [];
            $buttons = $section['buttons'] ?? [];
            if (!is_array($images) || !array_is_list($images) || !is_array($buttons) || !array_is_list($buttons)) fail('Проверьте изображения и кнопки');
            $cleanImages = [];
            foreach ($images as $image) {
                $src = trim((string) ($image['src'] ?? ''));
                $alt = trim((string) ($image['alt'] ?? ''));
                if (!preg_match('~^/(?:images(?:/[A-Za-z0-9._-]+)+|uploads/cases/[A-Za-z0-9._-]+)(?:\?v=[A-Za-z0-9._-]+)?$~', $src) || str_contains($src, '..') || mb_strlen($alt) > 300) fail('Проверьте файл изображения');
                $cleanImages[] = ['src' => $src, 'alt' => $alt];
            }
            $cleanButtons = [];
            foreach ($buttons as $button) {
                $label = trim((string) ($button['label'] ?? ''));
                $buttonHref = trim((string) ($button['href'] ?? ''));
                if ($label === '' || mb_strlen($label) > 120 || !filter_var($buttonHref, FILTER_VALIDATE_URL) || parse_url($buttonHref, PHP_URL_SCHEME) !== 'https') fail('Проверьте название и HTTPS-ссылку кнопки');
                $cleanButtons[] = ['label' => $label, 'href' => $buttonHref];
            }
            $extra = [];
            if (($detail['layout'] ?? '') === 'stages') {
                if ($sectionTitle === '') fail('Укажите заголовок этапа');
                $extra['result'] = stageText($section['result'] ?? null);
            } elseif (!$cleanImages && !$cleanButtons) {
                fail('Добавьте изображение или кнопку в подзадачу');
            }
            $cleanSections[] = [...$extra, 'title' => $sectionTitle, 'columns' => $columns, 'images' => $cleanImages, 'buttons' => $cleanButtons];
        }
        $cleanTasks[] = ['title' => $multipleTasks ? $taskTitle : '', ...$copy, 'sections' => $cleanSections];
    }
    $extra = [];
    if (($detail['layout'] ?? '') === 'stages') {
        $cta = $detail['cta'] ?? [];
        $label = trim((string) ($cta['label'] ?? ''));
        $href = $cta['href'] ?? '';
        if (($label !== '' || $href !== '') && (!$label || !validWebLink($href))) fail('Проверьте кнопку страницы');
        $extra = ['layout' => 'stages', 'cta' => ['label' => $label, 'href' => $href]];
    }
    return [...$extra, 'slug' => $slug, 'title' => $title, 'description' => $description, 'multipleTasks' => $multipleTasks, 'tasks' => $cleanTasks];
}

// Keep the editorial catalogue independent of the existing designer tables.
function editorDatabase(PDO $db): PDO
{
    if ($db->query("SELECT id FROM portfolio_migrations WHERE id='editor-catalog-v1'")->fetch()) return $db;
    $db->exec('CREATE TABLE IF NOT EXISTS editor_cases LIKE stage_cases');
    $db->exec('CREATE TABLE IF NOT EXISTS editor_case_categories LIKE stage_case_categories');
    $data = json_decode(file_get_contents(dirname(__DIR__) . '/content/editor-catalog.json'), true, 512, JSON_THROW_ON_ERROR);
    $db->beginTransaction();
    try {
        if ($db->exec("INSERT IGNORE INTO portfolio_migrations (id) VALUES ('editor-catalog-v1')")) {
            $category = $db->prepare('INSERT INTO editor_case_categories (id,label,position) VALUES (?,?,?)');
            foreach ($data['categories'] as $row) $category->execute([$row['id'],$row['label'],$row['position']]);
            $insert = $db->prepare('INSERT INTO editor_cases (id,position,title,description,categories,tags,image,href,detail_json,featured) VALUES (?,?,?,?,?,?,?,?,?,?)');
            foreach ($data['cases'] as $position => $row) {
                $detail = $row['detail'] === null ? null : json_encode($row['detail'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                $insert->execute([$row['id'],$position,$row['title'],$row['description'],json_encode($row['categories']),json_encode($row['tags']),$row['image'],$row['href'],$detail,$row['homePosition']]);
            }
        }
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
    return $db;
}

function rowsToCases(PDO $db, string $table = "stage_cases"): array
{
    $rows = $db->query("SELECT id,title,description,categories,tags,image,href,detail_json,featured FROM {$table} ORDER BY position ASC,created_at ASC")->fetchAll();
    foreach ($rows as &$row) {
        $row['categories'] = json_decode((string) $row['categories'], true) ?: [];
        $row['tags'] = json_decode((string) $row['tags'], true) ?: [];
        $row['homePosition'] = (int) $row['featured'];
        $row['featured'] = (bool) $row['featured'];
        $row['detail'] = $row['detail_json'] ? json_decode((string) $row['detail_json'], true) : null;
        unset($row['detail_json']);
    }
    return $rows;
}

$editorPortfolio = ($_GET['portfolio'] ?? '') === 'editor';
$caseTable = $editorPortfolio ? 'editor_cases' : 'stage_cases';
$categoryTable = $editorPortfolio ? 'editor_case_categories' : 'stage_case_categories';

try {
    if ($path === 'admin' || str_starts_with($path, 'admin/') || str_starts_with($path, 'api/admin/')) {
        if (!isHttps()) {
            if ($method === 'GET' && ($path === 'admin' || str_starts_with($path, 'admin/'))) {
                header('Location: https://ilyapolikarpov.ru/' . $path, true, 302);
                exit;
            }
            fail('Для входа нужен HTTPS', 403);
        }
    }
    if ($path === 'admin' || str_starts_with($path, 'admin/')) serveAdminFile($path, $config);

    if ($path === 'api/admin/email/request' && $method === 'POST') {
        if (!emailConfigured($config)) adminUnavailable($config);
        requireEmailForm();
        if (!emailAccess($config)) {
            if (!reserveEmailRequest(database($config))) adminUnavailable($config, 'Повторите запрос позже.');
            $code = str_pad((string) random_int(0, 99999999), 8, '0', STR_PAD_LEFT);
            if (!sendEmailCode($config, $code)) adminUnavailable($config, 'Письмо не удалось отправить. Попробуйте позже.');
            $_SESSION['email_code_hash'] = password_hash($code, PASSWORD_DEFAULT);
            $_SESSION['email_code_expires'] = time() + EMAIL_CODE_LIFETIME;
            $_SESSION['email_code_attempts'] = 0;
        }
        header('Location: /admin/', true, 303);
        exit;
    }
    if ($path === 'api/admin/email/verify' && $method === 'POST') {
        if (!emailConfigured($config)) adminUnavailable($config);
        requireEmailForm();
        $code = $_POST['code'] ?? null;
        $hash = (string) ($_SESSION['email_code_hash'] ?? '');
        if (!is_string($code) || !preg_match('/^[0-9]{8}$/D', $code) || $hash === '' || (int) ($_SESSION['email_code_expires'] ?? 0) <= time()) adminUnavailable($config, 'Код неверный или срок его действия истёк.');
        $_SESSION['email_code_attempts'] = (int) ($_SESSION['email_code_attempts'] ?? 0) + 1;
        if ($_SESSION['email_code_attempts'] > 5) {
            unset($_SESSION['email_code_hash'], $_SESSION['email_code_expires']);
            adminUnavailable($config, 'Попытки закончились. Запросите новый код.');
        }
        if (!password_verify($code, $hash)) adminUnavailable($config, 'Неверный код.');
        session_regenerate_id(true);
        $_SESSION['email_verified'] = adminEmail($config);
        $_SESSION['email_verified_until'] = time() + EMAIL_LIFETIME;
        unset($_SESSION['email_code_hash'], $_SESSION['email_code_expires'], $_SESSION['email_code_attempts'], $_SESSION['portfolio_admin'], $_SESSION['portfolio_admin_exp']);
        session_write_close();
        header('Location: /admin/', true, 303);
        exit;
    }

    if ($path === 'api/cases' && $method === 'GET') {
        $db = database($config);
        if ($editorPortfolio) editorDatabase($db);
        respond(rowsToCases($db, $caseTable));
    }
    if ($path === 'api/categories' && $method === 'GET') {
        $db = database($config);
        if ($editorPortfolio) editorDatabase($db);
        $rows = $db->query("SELECT id,label,position FROM {$categoryTable} ORDER BY position,id")->fetchAll();
        respond($rows);
    }

    if ($path === 'api/admin/session' && $method === 'GET') {
        requireEmailAccess($config);
        if (empty($config['admin_password_hash']) || $config['admin_password_hash'] === 'REPLACE_WITH_PASSWORD_HASH') {
            respond(['authenticated' => false, 'configured' => false], 503);
        }
        startSession();
        $ok = !empty($_SESSION['portfolio_admin']) && (int) ($_SESSION['portfolio_admin_exp'] ?? 0) > time();
        respond(['authenticated' => $ok], $ok ? 200 : 401);
    }
    if ($path === 'api/admin/session' && $method === 'DELETE') {
        requireOrigin();
        startSession();
        $_SESSION = [];
        session_destroy();
        setcookie('portfolio_secure_admin', '', ['expires' => time() - 3600, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
        respond(null, 204);
    }
    if ($path === 'api/admin/login' && $method === 'POST') {
        requireOrigin();
        requireEmailAccess($config);
        if (empty($config['admin_password_hash']) || $config['admin_password_hash'] === 'REPLACE_WITH_PASSWORD_HASH') fail('Сначала задайте пароль админки в api/config.php', 503);
        $body = bodyJson();
        $password = (string) ($body['password'] ?? '');
        if ($password === '' || strlen($password) > 512) fail('Неверный пароль', 401);
        $db = database($config);
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
        $db->beginTransaction();
        $query = $db->prepare('SELECT window_started,attempt_count FROM admin_login_attempts WHERE ip=? FOR UPDATE');
        $query->execute([$ip]);
        $attempt = $query->fetch();
        $now = time();
        if ($attempt && $now - (int) $attempt['window_started'] < 900 && (int) $attempt['attempt_count'] >= 10) {
            $db->commit(); fail('Слишком много попыток. Попробуйте через 15 минут', 429);
        }
        if (!$attempt || $now - (int) $attempt['window_started'] >= 900) {
            $upsert = $db->prepare('INSERT INTO admin_login_attempts (ip,window_started,attempt_count) VALUES (?,?,1) ON DUPLICATE KEY UPDATE window_started=VALUES(window_started),attempt_count=1');
            $upsert->execute([$ip, $now]);
        } else {
            $db->prepare('UPDATE admin_login_attempts SET attempt_count=attempt_count+1 WHERE ip=?')->execute([$ip]);
        }
        $db->commit();
        if (!password_verify($password, $config['admin_password_hash'])) fail('Неверный пароль', 401);
        $db->prepare('DELETE FROM admin_login_attempts WHERE ip=?')->execute([$ip]);
        startSession();
        session_regenerate_id(true);
        $_SESSION['portfolio_admin'] = true;
        $_SESSION['portfolio_admin_exp'] = time() + SESSION_LIFETIME;
        respond(['authenticated' => true]);
    }

    if (str_starts_with($path, 'api/admin/')) {
        requireAdmin($config);
        requireOrigin();
        $db = database($config);
        if ($editorPortfolio) editorDatabase($db);
        if ($path === 'api/admin/upload' && $method === 'POST') {
            if (empty($_FILES['image']) || !is_uploaded_file($_FILES['image']['tmp_name'])) fail('Не удалось получить файл');
            $file = $_FILES['image'];
            if ((int) $file['size'] > MAX_IMAGE_BYTES) fail('Максимальный размер файла — 10 МБ', 413);
            $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
            $extension = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
            if (!$extension) fail('Поддерживаются JPG, PNG и WebP');
            $directory = dirname(__DIR__) . '/uploads/cases';
            if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) fail('Не удалось создать папку для изображений', 500);
            $filename = 'cases_' . bin2hex(random_bytes(16)) . '.' . $extension;
            if (!move_uploaded_file($file['tmp_name'], $directory . '/' . $filename)) fail('Не удалось сохранить изображение', 500);
            respond(['image' => '/uploads/cases/' . $filename], 201);
        }

        if ($path === 'api/admin/home-cases' && $method === 'PUT') {
            $ids = bodyJson()['ids'] ?? null;
            if (!is_array($ids) || !array_is_list($ids) || ($editorPortfolio ? count($ids) > 2 : count($ids) !== 3) || count(array_filter($ids, 'is_string')) !== count($ids) || count(array_unique($ids)) !== count($ids)) fail($editorPortfolio ? 'Выберите до двух разных кейсов' : 'Выберите три разных кейса');
            $db->beginTransaction();
            $rows = $db->query("SELECT id,detail_json FROM {$caseTable} FOR UPDATE")->fetchAll();
            $eligible = [];
            foreach ($rows as $row) if ($editorPortfolio || (json_decode($row['detail_json'] ?? '', true)['layout'] ?? '') === 'stages') $eligible[] = $row['id'];
            if (array_diff($ids, $eligible)) fail('Один из кейсов недоступен', 409);
            $db->exec("UPDATE {$caseTable} SET featured=0 WHERE featured<>0");
            $update = $db->prepare("UPDATE {$caseTable} SET featured=? WHERE id=?");
            foreach ($ids as $i => $id) $update->execute([$i+1, $id]);
            $db->commit();
            respond(['ids' => $ids]);
        }

        if ($path === 'api/admin/cases/order' && $method === 'PUT') {
            $ids = bodyJson()['ids'] ?? null;
            if (!is_array($ids) || array_values($ids) !== $ids) fail('Некорректный порядок кейсов');
            foreach ($ids as $id) if (!is_string($id) || !preg_match('/^[a-zA-Z0-9-]{1,80}$/D', $id)) fail('Некорректный ID кейса');
            if (count($ids) !== count(array_unique($ids))) fail('Некорректный порядок кейсов');
            $db->beginTransaction();
            $current = $db->query("SELECT id FROM {$caseTable} FOR UPDATE")->fetchAll(PDO::FETCH_COLUMN);
            $currentSorted = $current;
            $idsSorted = $ids;
            sort($currentSorted);
            sort($idsSorted);
            if ($currentSorted !== $idsSorted) {
                $db->rollBack();
                fail('Список кейсов изменился. Обновите страницу и повторите попытку', 409);
            }
            $update = $db->prepare("UPDATE {$caseTable} SET position=? WHERE id=?");
            foreach ($ids as $index => $id) $update->execute([$index, $id]);
            $db->commit();
            respond(['ok' => true]);
        }

        if ($path === 'api/admin/cases' && in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
            $body = bodyJson();
            $rank = 0;
            $db->beginTransaction();
            if ($method !== 'POST') {
                $lookup = $db->prepare("SELECT featured FROM {$caseTable} WHERE id=? FOR UPDATE");
                $lookup->execute([$body['id'] ?? '']);
                $rank = (int) $lookup->fetchColumn();
                if (!$editorPortfolio && $rank && ($method === 'DELETE' || ($body['detail']['layout'] ?? '') !== 'stages')) fail('Сначала замените кейс во вкладке «На главной»', 409);
            }
            if ($method === 'DELETE') {
                $id = (string) ($body['id'] ?? '');
                if (!preg_match('/^[a-zA-Z0-9-]{1,80}$/', $id)) fail('Некорректный ID кейса');
                $statement = $db->prepare("DELETE FROM {$caseTable} WHERE id=?"); $statement->execute([$id]);
                if (!$statement->rowCount()) fail('Кейс не найден', 404);
                $db->commit();
                respond(['id' => $id]);
            }
            $categoryIds = $db->query("SELECT id FROM {$categoryTable} WHERE id <> 'all'")->fetchAll(PDO::FETCH_COLUMN);
            $item = validCase($body, $categoryIds);
            if ($item['detail']) {
                $slugPath = ($editorPortfolio ? '/editor/cases/' : '/cases/') . $item['detail']['slug'] . '/';
                $existing = $db->query("SELECT id,detail_json FROM {$caseTable} WHERE detail_json IS NOT NULL")->fetchAll();
                foreach ($existing as $row) {
                    $other = json_decode((string) $row['detail_json'], true);
                    if (($other['slug'] ?? '') === $item['detail']['slug'] && ($method !== 'PUT' || $row['id'] !== (string) ($body['id'] ?? ''))) fail('Такой адрес страницы уже занят', 409);
                }
                $item['href'] = $slugPath;
            }
            if ($method === 'POST') {
                $id = 'case-' . bin2hex(random_bytes(12));
                $position = (int) $db->query("SELECT COALESCE(MAX(position),-1)+1 FROM {$caseTable}")->fetchColumn();
                $query = $db->prepare("INSERT INTO {$caseTable} (id,position,title,description,categories,tags,image,href,detail_json,featured) VALUES (?,?,?,?,?,?,?,?,?,?)");
                $query->execute([$id,$position,$item['title'],$item['description'],json_encode($item['categories'],JSON_UNESCAPED_UNICODE),json_encode($item['tags'],JSON_UNESCAPED_UNICODE),$item['image'],$item['href'], $item['detail'] ? json_encode($item['detail'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) : null,$rank]);
            } else {
                $id = (string) ($body['id'] ?? '');
                if (!preg_match('/^[a-zA-Z0-9-]{1,80}$/', $id)) fail('Некорректный ID кейса');
                $query = $db->prepare("UPDATE {$caseTable} SET title=?,description=?,categories=?,tags=?,image=?,href=?,detail_json=?,featured=? WHERE id=?");
                $query->execute([$item['title'],$item['description'],json_encode($item['categories'],JSON_UNESCAPED_UNICODE),json_encode($item['tags'],JSON_UNESCAPED_UNICODE),$item['image'],$item['href'],$item['detail'] ? json_encode($item['detail'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) : null,$rank,$id]);
                if (!$query->rowCount() && !$db->query("SELECT 1 FROM {$caseTable} WHERE id=" . $db->quote($id))->fetchColumn()) fail('Кейс не найден', 404);
            }
            $db->commit();
            respond(['id' => $id, 'homePosition' => $rank, 'featured' => (bool) $rank], $method === 'POST' ? 201 : 200);
        }

        if ($path === 'api/admin/categories' && in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
            $body = bodyJson();
            if ($method === 'POST') {
                $label = validLabel($body['label'] ?? '');
                if (!$label) fail('Название обязательно и должно быть короче 40 символов');
                $rows = $db->query("SELECT id,label FROM {$categoryTable}")->fetchAll();
                if (count($rows) >= 21) fail('Можно создать не больше двадцати вкладок');
                foreach ($rows as $row) if (mb_strtolower($row['label'], 'UTF-8') === mb_strtolower($label, 'UTF-8')) fail('Вкладка с таким названием уже существует');
                $id = 'category-' . bin2hex(random_bytes(12));
                $position = (int) $db->query("SELECT COALESCE(MAX(position),0)+1 FROM {$categoryTable}")->fetchColumn();
                $query = $db->prepare("INSERT INTO {$categoryTable} (id,label,position) VALUES (?,?,?)"); $query->execute([$id,$label,$position]);
                respond(['id' => $id], 201);
            }
            if ($method === 'PUT') {
                $items = is_array($body['categories'] ?? null) ? $body['categories'] : [];
                $current = $db->query("SELECT id FROM {$categoryTable}")->fetchAll(PDO::FETCH_COLUMN);
                $ids = array_map(static fn($item) => (string) ($item['id'] ?? ''), $items);
                $positions = array_map(static fn($item) => (int) ($item['position'] ?? 0), $items);
                $labels = array_map(static fn($item) => validLabel($item['label'] ?? ''), $items);
                if (!$items || count(array_unique($ids)) !== count($ids) || array_diff($current, $ids) || array_diff($ids, $current) || in_array(null, $labels, true)) fail('Проверьте названия и состав вкладок');
                if (count(array_unique(array_map(static fn($value) => mb_strtolower((string) $value, 'UTF-8'), $labels))) !== count($labels)) fail('Названия вкладок должны отличаться друг от друга');
                if (count(array_unique($positions)) !== count($positions) || min($positions) < 1) fail('Порядок должен быть задан уникальными числами от 1');
                $allIndex = array_search('all', $ids, true);
                if ($allIndex === false || $positions[$allIndex] !== 1) fail('Вкладка «Все» должна оставаться первой');
                $db->beginTransaction();
                $update = $db->prepare("UPDATE {$categoryTable} SET label=?,position=? WHERE id=?");
                foreach ($items as $index => $item) $update->execute([$labels[$index],$positions[$index],$ids[$index]]);
                $db->commit();
                respond(['ok' => true]);
            }
            $id = (string) ($body['id'] ?? '');
            if ($id === 'all') fail('Вкладку «Все» нельзя удалить');
            if (!preg_match('/^[a-zA-Z0-9-]{1,80}$/', $id)) fail('Некорректный ID вкладки');
            $query = $db->prepare("SELECT id FROM {$categoryTable} WHERE id=?"); $query->execute([$id]);
            if (!$query->fetch()) fail('Вкладка не найдена', 404);
            $db->beginTransaction();
            foreach ($db->query("SELECT id,categories FROM {$caseTable}")->fetchAll() as $case) {
                $categories = json_decode($case['categories'], true) ?: [];
                $next = array_values(array_filter($categories, static fn($categoryId) => $categoryId !== $id));
                if ($next !== $categories) { $update = $db->prepare("UPDATE {$caseTable} SET categories=? WHERE id=?"); $update->execute([json_encode($next,JSON_UNESCAPED_UNICODE),$case['id']]); }
            }
            $delete = $db->prepare("DELETE FROM {$categoryTable} WHERE id=?"); $delete->execute([$id]);
            $db->commit();
            respond(['id' => $id]);
        }
    }
    fail('Маршрут не найден', 404);
} catch (Throwable $error) {
    error_log('Portfolio API error: ' . $error->getMessage());
    fail('Внутренняя ошибка сервера', 500);
}
