<?php

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/sql_view.php';
require_once __DIR__ . '/api.php';

$dotenv = Dotenv\Dotenv::createImmutable(__DIR__ . '/../');
$dotenv->load();

$host = $_ENV['DB_HOST'];
$port = $_ENV['DB_PORT'];
$dbname = $_ENV['DB_NAME'];
$user = $_ENV['DB_USER'];
$password = $_ENV['DB_PASS'];

try {

    $conn = new PDO(
        "pgsql:host=$host;port=$port;dbname=$dbname",
        $user,
        $password
    );

    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $conn->exec("SET NAMES 'UTF8'");

    if (bbh_sql_view()) {
        bbh_sql_capture($conn);
    }

} catch (PDOException $e) {

    error_log('database: ' . $e->getMessage());   // รายละเอียดไว้ใน log ของเซิร์ฟเวอร์ ไม่แสดงหน้าเว็บ
    http_response_code(500);
    die('ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง');

}