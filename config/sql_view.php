<?php

/*
 * ดูคำสั่ง SQL ของ API สำหรับเจ้าหน้าที่ IT (ปุ่ม i → "คำสั่ง SQL")
 *   เรียก API เดิมแล้วเติม &_sql=1 → ได้คำสั่งที่รันจริง (แทนค่าพารามิเตอร์แล้ว) แทนตัวเลข · ต้อง login Provider ID
 *   ดักจาก PDO ตอนรัน จึงตรงกับโค้ดเสมอ ไม่ต้องคัดลอก SQL มาเก็บแยก
 *   cache ทุกตัวต้องข้ามเมื่อ bbh_sql_view() ไม่งั้นจะไม่มีคำสั่งให้ดัก
 */

function bbh_sql_view(): bool
{
    static $on = null;
    if ($on !== null) {
        return $on;
    }
    if (($_GET['_sql'] ?? '') !== '1') {
        return $on = false;
    }
    require_once __DIR__ . '/../auth/provider.php';
    if (!provider_is_logged_in()) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => 'กรุณาเข้าสู่ระบบก่อนดูคำสั่ง SQL'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    return $on = true;
}

// เรียกครั้งเดียวจาก config/database.php หลังต่อฐานข้อมูล
function bbh_sql_capture(PDO $conn): void
{
    $conn->setAttribute(PDO::ATTR_STATEMENT_CLASS, [BbhSqlStatement::class]);
    ob_start();
    register_shutdown_function(function () {
        while (ob_get_level()) {
            ob_end_clean();
        }
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['queries' => array_values(BbhSqlStatement::$log)], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    });
}

class BbhSqlStatement extends PDOStatement
{
    public static array $log = [];

    protected function __construct()
    {
        // query() ไม่เรียก execute() ของคลาสนี้ → เก็บคำสั่งที่ไม่มีพารามิเตอร์ตั้งแต่สร้าง
        if (bbh_sql_fill($this->queryString, null) === $this->queryString) {
            self::add($this->queryString);
        }
    }

    public function execute($params = null): bool
    {
        self::add(bbh_sql_fill($this->queryString, $params ?? []));
        return parent::execute($params);
    }

    private static function add(string $sql): void
    {
        // ไฟล์:บรรทัดที่สั่งรัน (เฟรมแรกที่ไม่ใช่ไฟล์นี้) ให้ IT เปิดโค้ดต่อได้
        $at = '';
        foreach (debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS) as $f) {
            if (isset($f['file']) && $f['file'] !== __FILE__) {
                $at = basename(dirname($f['file'])) . '/' . basename($f['file']) . ':' . $f['line'];
                break;
            }
        }
        self::$log[$sql] ??= ['at' => $at, 'sql' => $sql];   // คำสั่งเดิมค่าเดิมแสดงครั้งเดียว
    }
}

// แทน :name / ? ด้วยค่าจริง ข้ามข้อความใน '…' คอมเมนต์ และ ::type · $params = null → แทนด้วยข้อความว่าง (ใช้เช็คว่ามีพารามิเตอร์ไหม)
function bbh_sql_fill(string $sql, ?array $params): string
{
    $i = 0;
    return preg_replace_callback(
        '/\'(?:[^\']|\'\')*\'|--[^\n]*|\/\*.*?\*\/|::|:([A-Za-z_]\w*)|\?/s',
        function ($m) use ($params, &$i) {
            if ($m[0] !== '?' && !isset($m[1])) {
                return $m[0];
            }
            if ($params === null) {
                return '';
            }
            $v = $m[0] === '?' ? ($params[$i++] ?? null) : ($params[$m[1]] ?? $params[':' . $m[1]] ?? null);
            return $v === null ? 'NULL' : (is_int($v) ? (string)$v : "'" . str_replace("'", "''", (string)$v) . "'");
        },
        $sql
    );
}
