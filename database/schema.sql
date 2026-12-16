-- =============================================================
-- Halal Detector - skema database MySQL 8.x
-- Mengikuti RAT (B.5) dan Kamus Data (B.6) pada SRS.
-- Jalankan: mysql -u root -p < database/schema.sql
-- =============================================================

CREATE DATABASE IF NOT EXISTS halal_detector
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE halal_detector;

-- -------------------------------------------------------------
-- USER: data akun pengguna
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user` (
  id            INT          NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_email (email)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- REFRESH_TOKEN: tabel pendukung autentikasi
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_token (
  id         INT          NOT NULL AUTO_INCREMENT,
  user_id    INT          NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME     NOT NULL,
  revoked    BOOLEAN      NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_token_user (user_id),
  CONSTRAINT fk_refresh_token_user
    FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- SCAN_HISTORY: riwayat scan (termasuk penanda favorit)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_history (
  id             INT          NOT NULL AUTO_INCREMENT,
  user_id        INT          NOT NULL,
  product_name   VARCHAR(150) NULL,
  brand          VARCHAR(100) NULL,
  category       VARCHAR(100) NULL,
  image_path     VARCHAR(255) NOT NULL,
  ocr_text       TEXT         NOT NULL,
  overall_status ENUM('halal', 'haram', 'syubhat') NOT NULL,
  is_favorite    BOOLEAN      NOT NULL DEFAULT FALSE,
  note           TEXT         NULL,
  scanned_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_scan_history_user_time (user_id, scanned_at),
  CONSTRAINT fk_scan_history_user
    FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- SCAN_DETAIL: hasil analisis per bahan pada satu riwayat
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_detail (
  id              INT          NOT NULL AUTO_INCREMENT,
  scan_id         INT          NOT NULL,
  ingredient_name VARCHAR(150) NOT NULL,
  status          ENUM('halal', 'haram', 'syubhat', 'tidak_dikenal') NOT NULL,
  explanation     TEXT         NULL,
  is_avoided      BOOLEAN      NOT NULL DEFAULT FALSE,
  avoid_reason    VARCHAR(255) NULL,
  PRIMARY KEY (id),
  KEY idx_scan_detail_scan (scan_id),
  CONSTRAINT fk_scan_detail_scan
    FOREIGN KEY (scan_id) REFERENCES scan_history (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- AVOIDED_INGREDIENT: daftar bahan dihindari milik pengguna
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS avoided_ingredient (
  id         INT          NOT NULL AUTO_INCREMENT,
  user_id    INT          NOT NULL,
  name       VARCHAR(150) NOT NULL,
  reason     ENUM('alergi', 'pribadi', 'lainnya') NOT NULL,
  note       TEXT         NULL,
  is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_avoided_user_name (user_id, name),
  CONSTRAINT fk_avoided_ingredient_user
    FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
) ENGINE=InnoDB;
