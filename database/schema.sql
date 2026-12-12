-- =============================================================================
-- Full MySQL / MariaDB Schema for Staff Provision Tech
-- Database: staff
-- Total Tables: 54
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `staff` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `staff`;
CREATE TABLE IF NOT EXISTS `users` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` VARCHAR(50) NOT NULL DEFAULT 'Admin',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_users_email` (`email`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `employees` (
    `id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `mobile_number` VARCHAR(50) NOT NULL,
    `alternate_number` VARCHAR(50) NOT NULL DEFAULT '',
    `email` VARCHAR(191) NOT NULL,
    `designation` VARCHAR(255) NOT NULL,
    `role` VARCHAR(100) NOT NULL DEFAULT 'Employee',
    `access_role` VARCHAR(50) NOT NULL DEFAULT 'Employee',
    `working_type` VARCHAR(100) NOT NULL DEFAULT 'Full Time',
    `working_mode` VARCHAR(100) NOT NULL DEFAULT 'Work From Home',
    `office_location` VARCHAR(255) NOT NULL DEFAULT '',
    `dob` VARCHAR(50) NOT NULL DEFAULT '',
    `marital_status` VARCHAR(50) NOT NULL DEFAULT 'Single',
    `blood_group` VARCHAR(20) NOT NULL DEFAULT '',
    `offered_salary` DOUBLE NOT NULL DEFAULT 0,
    `interview_date` VARCHAR(50) NOT NULL DEFAULT '',
    `joining_date` VARCHAR(50) NOT NULL DEFAULT '',
    `relation_type` VARCHAR(50) NOT NULL DEFAULT 'Father',
    `relative_name` VARCHAR(255) NOT NULL DEFAULT '',
    `address` LONGTEXT NULL,
    `account_details` LONGTEXT NULL,
    `reporting_tl` LONGTEXT NULL,
    `documents` LONGTEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_employees_email` (`email`),
    UNIQUE KEY `uq_employees_mobile_number` (`mobile_number`),
    KEY `idx_employees_access_role` (`access_role`),
    KEY `idx_employees_created_at` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `clients` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `mobile_number` VARCHAR(50) NOT NULL,
    `email` VARCHAR(191) NULL DEFAULT '',
    `address` TEXT NULL,
    `city` VARCHAR(150) NULL DEFAULT '',
    `state` VARCHAR(150) NULL DEFAULT '',
    `domain_details` LONGTEXT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `lead_id` VARCHAR(64) NULL,
    `assigned_staff_id` VARCHAR(64) NULL,
    `assigned_staff_name` VARCHAR(255) NOT NULL DEFAULT '',
    `customer_notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_clients_assigned_staff` (`assigned_staff_id`, `created_at`),
    KEY `idx_clients_status` (`status`, `created_at`),
    KEY `idx_clients_mobile` (`mobile_number`),
    KEY `idx_clients_deleted_at` (`deleted_at`),
    KEY `idx_clients_created_at` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `departments` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `order` INT NOT NULL DEFAULT 0,
    `roles` LONGTEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_departments_order` (`order`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `job_roles` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `order` INT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_job_roles_order` (`order`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_settings` (
    `id` VARCHAR(64) NOT NULL,
    `company_name` VARCHAR(255) NOT NULL DEFAULT '',
    `company_email` VARCHAR(191) NOT NULL DEFAULT '',
    `company_mobile` VARCHAR(50) NOT NULL DEFAULT '',
    `company_website` VARCHAR(255) NOT NULL DEFAULT '',
    `company_address` TEXT NULL,
    `company_logo` LONGTEXT NULL,
    `director_signature` LONGTEXT NULL,
    `senior_hr_signature` LONGTEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_sessions` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL DEFAULT '',
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
    `role` VARCHAR(50) NOT NULL,
    `login_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `logout_at` DATETIME(3) NULL DEFAULT NULL,
    `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `duration_seconds` INT NOT NULL DEFAULT 0,
    `ip_address` VARCHAR(100) NOT NULL DEFAULT '',
    `user_agent` TEXT NULL,
    `active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_login_sessions_user` (`user_id`),
    KEY `idx_login_sessions_role_login` (`role`, `login_at`),
    KEY `idx_login_sessions_active_seen` (`active`, `last_seen_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NULL,
    `target_role` VARCHAR(50) NOT NULL DEFAULT 'Admin',
    `title` VARCHAR(255) NOT NULL,
    `message` TEXT NOT NULL,
    `type` VARCHAR(50) NOT NULL DEFAULT 'general',
    `read` TINYINT(1) NOT NULL DEFAULT 0,
    `link` VARCHAR(500) NOT NULL DEFAULT '',
    `entity_module` VARCHAR(100) NOT NULL DEFAULT '',
    `entity_id` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_notifications_user_read` (`user_id`, `read`, `created_at`),
    KEY `idx_notifications_read_created` (`read`, `created_at`),
    KEY `idx_notifications_type` (`type`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `user_email` VARCHAR(191) NOT NULL DEFAULT '',
    `action` VARCHAR(100) NOT NULL,
    `module` VARCHAR(100) NOT NULL,
    `entity_id` VARCHAR(64) NULL,
    `details` TEXT NOT NULL,
    `metadata` LONGTEXT NULL,
    `ip_address` VARCHAR(100) NOT NULL DEFAULT 'unknown',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_audit_logs_module_entity` (`module`, `entity_id`, `created_at`),
    KEY `idx_audit_logs_user` (`user_id`),
    KEY `idx_audit_logs_created` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `uploads` (
    `id` VARCHAR(64) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(150) NOT NULL,
    `size` BIGINT NOT NULL,
    `data` LONGBLOB NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `saved_pdfs` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `document_kind` VARCHAR(50) NOT NULL DEFAULT 'offer',
    `form` LONGTEXT NOT NULL,
    `offset_x` DOUBLE NOT NULL DEFAULT 0,
    `offset_y` DOUBLE NOT NULL DEFAULT 0,
    `pdf_buffer` LONGBLOB NOT NULL,
    `notify_email` VARCHAR(191) NOT NULL DEFAULT '',
    `last_mail_to` VARCHAR(191) NOT NULL DEFAULT '',
    `mail_sent_at` DATETIME(3) NULL DEFAULT NULL,
    `mail_error` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_saved_pdfs_created` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `saved_experience_letters` (
    `id` VARCHAR(64) NOT NULL,
    `ref_no` VARCHAR(100) NOT NULL DEFAULT '',
    `employee_name` VARCHAR(255) NOT NULL DEFAULT '',
    `company_name` VARCHAR(255) NOT NULL DEFAULT '',
    `role` VARCHAR(255) NOT NULL DEFAULT '',
    `joining_date` VARCHAR(50) NOT NULL DEFAULT '',
    `ending_date` VARCHAR(50) NOT NULL DEFAULT '',
    `performance` TEXT NULL,
    `remarks` TEXT NULL,
    `template` VARCHAR(100) NOT NULL DEFAULT 'professional',
    `logo` LONGTEXT NULL,
    `signature` LONGTEXT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `pdf_buffer` LONGBLOB NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_saved_exp_letters_created` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `saved_other_documents` (
    `id` VARCHAR(64) NOT NULL,
    `ref_no` VARCHAR(100) NOT NULL DEFAULT '',
    `title` VARCHAR(255) NOT NULL DEFAULT '',
    `issued_to_name` VARCHAR(255) NOT NULL DEFAULT '',
    `issued_to_email` VARCHAR(191) NOT NULL DEFAULT '',
    `content` LONGTEXT NULL,
    `letterhead_image` LONGTEXT NULL,
    `pdf_buffer` LONGBLOB NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_saved_other_docs_created` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_franchises` (
    `id` VARCHAR(64) NOT NULL,
    `owner_name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(50) NOT NULL,
    `business_name` VARCHAR(255) NOT NULL,
    `location` VARCHAR(255) NOT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Active',
    `commission_percentage` DOUBLE NOT NULL DEFAULT 10,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_erp_franchises_email` (`email`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_users` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` VARCHAR(50) NOT NULL,
    `franchise_id` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_erp_users_email` (`email`),
    KEY `idx_erp_users_franchise` (`franchise_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_clients` (
    `id` VARCHAR(64) NOT NULL,
    `franchise_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(50) NOT NULL,
    `address` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_erp_clients_franchise` (`franchise_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_projects` (
    `id` VARCHAR(64) NOT NULL,
    `franchise_id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `budget` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `current_progress` DOUBLE NOT NULL DEFAULT 0,
    `admin_approval` TINYINT(1) NOT NULL DEFAULT 0,
    `rejection_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_erp_projects_franchise` (`franchise_id`),
    KEY `idx_erp_projects_client` (`client_id`),
    KEY `idx_erp_projects_status` (`status`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_invoices` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `franchise_id` VARCHAR(64) NOT NULL,
    `invoice_number` VARCHAR(100) NOT NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `tax` DOUBLE NOT NULL DEFAULT 0,
    `total` DOUBLE NOT NULL DEFAULT 0,
    `due_date` DATETIME(3) NOT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Draft',
    `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_erp_invoices_invoice_number` (`invoice_number`),
    KEY `idx_erp_invoices_project` (`project_id`),
    KEY `idx_erp_invoices_client` (`client_id`),
    KEY `idx_erp_invoices_franchise` (`franchise_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_payments` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `franchise_id` VARCHAR(64) NOT NULL,
    `invoice_id` VARCHAR(64) NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `payment_mode` VARCHAR(100) NOT NULL,
    `transaction_id` VARCHAR(191) NOT NULL,
    `proof_url` VARCHAR(500) NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `admin_remarks` TEXT NULL,
    `verified_at` DATETIME(3) NULL DEFAULT NULL,
    `verified_by` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_erp_payments_project` (`project_id`),
    KEY `idx_erp_payments_franchise` (`franchise_id`),
    KEY `idx_erp_payments_invoice` (`invoice_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_notifications` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NULL,
    `role` VARCHAR(50) NULL,
    `title` VARCHAR(255) NOT NULL,
    `message` TEXT NOT NULL,
    `read` TINYINT(1) NOT NULL DEFAULT 0,
    `type` VARCHAR(50) NOT NULL DEFAULT 'info',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_erp_notifications_user` (`user_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `erp_audit_logs` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `action` VARCHAR(100) NOT NULL,
    `module` VARCHAR(100) NOT NULL,
    `details` TEXT NOT NULL,
    `ip_address` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_erp_audit_logs_user` (`user_id`),
    KEY `idx_erp_audit_logs_created` (`created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_assets` (
    `id` VARCHAR(64) NOT NULL,
    `asset_type` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `serial_number` VARCHAR(191) NOT NULL DEFAULT '',
    `purchase_cost` DOUBLE NOT NULL DEFAULT 0,
    `purchase_date` DATETIME(3) NULL DEFAULT NULL,
    `warranty_expiry` DATETIME(3) NULL DEFAULT NULL,
    `assigned_to_id` VARCHAR(64) NULL DEFAULT NULL,
    `assigned_to_name` VARCHAR(255) NOT NULL DEFAULT '',
    `status` VARCHAR(50) NOT NULL DEFAULT 'Available',
    `location` VARCHAR(255) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `purchase_request_id` VARCHAR(64) NULL DEFAULT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_company_assets_type` (`asset_type`),
    KEY `idx_company_assets_serial` (`serial_number`),
    KEY `idx_company_assets_status` (`status`),
    KEY `idx_company_assets_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `asset_histories` (
    `id` VARCHAR(64) NOT NULL,
    `asset_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_asset_histories_asset` (`asset_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_activities` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `module` VARCHAR(100) NOT NULL DEFAULT 'customer',
    `entity_id` VARCHAR(64) NOT NULL DEFAULT '',
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `changed_by_name` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_customer_activities_client` (`client_id`, `created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_notes` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `note` TEXT NOT NULL,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_by_name` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_customer_notes_client` (`client_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `domains` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NULL,
    `project_id` VARCHAR(64) NULL DEFAULT NULL,
    `domain_name` VARCHAR(191) NOT NULL,
    `registrar` VARCHAR(255) NOT NULL DEFAULT '',
    `purchase_date` DATETIME(3) NULL DEFAULT NULL,
    `expiry_date` DATETIME(3) NULL DEFAULT NULL,
    `renewal_reminder_date` DATETIME(3) NULL DEFAULT NULL,
    `auto_notify` TINYINT(1) NOT NULL DEFAULT 1,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Active',
    `hosting_provider` VARCHAR(255) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_domains_client_project` (`client_id`, `project_id`),
    KEY `idx_domains_name` (`domain_name`),
    KEY `idx_domains_expiry` (`expiry_date`),
    KEY `idx_domains_status` (`status`),
    KEY `idx_domains_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `domain_histories` (
    `id` VARCHAR(64) NOT NULL,
    `domain_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_domain_histories_domain` (`domain_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leads` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `phone` VARCHAR(50) NOT NULL,
    `company` VARCHAR(255) NOT NULL DEFAULT '',
    `source` VARCHAR(50) NOT NULL DEFAULT 'Other',
    `status` VARCHAR(50) NOT NULL DEFAULT 'New',
    `assigned_to` VARCHAR(64) NOT NULL DEFAULT '',
    `assigned_to_name` VARCHAR(255) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `expected_value` DOUBLE NOT NULL DEFAULT 0,
    `next_follow_up_date` DATETIME(3) NULL DEFAULT NULL,
    `converted_client_id` VARCHAR(64) NULL DEFAULT NULL,
    `converted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_leads_status_created` (`status`, `created_at`),
    KEY `idx_leads_phone` (`phone`),
    KEY `idx_leads_assigned_to` (`assigned_to`),
    KEY `idx_leads_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lead_follow_ups` (
    `id` VARCHAR(64) NOT NULL,
    `lead_id` VARCHAR(64) NOT NULL,
    `note` TEXT NOT NULL,
    `follow_up_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` VARCHAR(50) NOT NULL DEFAULT 'New',
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_by_name` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_lead_follow_ups_lead` (`lead_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `maintenance_services` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NULL DEFAULT NULL,
    `service_type` VARCHAR(100) NOT NULL DEFAULT 'Maintenance Request',
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `start_date` DATETIME(3) NULL DEFAULT NULL,
    `expiry_date` DATETIME(3) NULL DEFAULT NULL,
    `renewal_date` DATETIME(3) NULL DEFAULT NULL,
    `assigned_staff_id` VARCHAR(64) NULL DEFAULT NULL,
    `assigned_staff_name` VARCHAR(255) NOT NULL DEFAULT '',
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_maintenance_client` (`client_id`),
    KEY `idx_maintenance_status` (`status`),
    KEY `idx_maintenance_expiry` (`expiry_date`),
    KEY `idx_maintenance_renewal` (`renewal_date`),
    KEY `idx_maintenance_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_histories` (
    `id` VARCHAR(64) NOT NULL,
    `service_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_service_histories_service` (`service_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `marketing_payments` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NULL DEFAULT NULL,
    `invoice_number` VARCHAR(100) NOT NULL DEFAULT '',
    `payment_type` VARCHAR(50) NOT NULL DEFAULT 'One Time',
    `total_amount` DOUBLE NOT NULL DEFAULT 0,
    `paid_amount` DOUBLE NOT NULL DEFAULT 0,
    `due_amount` DOUBLE NOT NULL DEFAULT 0,
    `gst_percent` DOUBLE NOT NULL DEFAULT 18,
    `discount` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `due_date` DATETIME(3) NULL DEFAULT NULL,
    `receipt_url` VARCHAR(500) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_marketing_payments_client` (`client_id`),
    KEY `idx_marketing_payments_project` (`project_id`),
    KEY `idx_marketing_payments_invoice` (`invoice_number`),
    KEY `idx_marketing_payments_status` (`status`),
    KEY `idx_marketing_payments_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_histories` (
    `id` VARCHAR(64) NOT NULL,
    `payment_id` VARCHAR(64) NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `payment_mode` VARCHAR(100) NOT NULL DEFAULT 'Bank Transfer',
    `transaction_ref` VARCHAR(191) NOT NULL DEFAULT '',
    `paid_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `receipt_url` VARCHAR(500) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `recorded_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_payment_histories_payment` (`payment_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `office_expenses` (
    `id` VARCHAR(64) NOT NULL,
    `category` VARCHAR(100) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `expense_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `vendor` VARCHAR(255) NOT NULL DEFAULT '',
    `description` TEXT NULL,
    `receipt_url` VARCHAR(500) NOT NULL DEFAULT '',
    `month` INT NULL,
    `year` INT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_office_expenses_ymc` (`year`, `month`, `category`),
    KEY `idx_office_expenses_date` (`expense_date`),
    KEY `idx_office_expenses_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `projects` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `client_id` VARCHAR(64) NOT NULL,
    `lead_id` VARCHAR(64) NULL DEFAULT NULL,
    `budget` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Draft',
    `start_date` DATETIME(3) NULL DEFAULT NULL,
    `end_date` DATETIME(3) NULL DEFAULT NULL,
    `completion_percent` DOUBLE NOT NULL DEFAULT 0,
    `assigned_staff_ids` LONGTEXT NULL,
    `project_manager_id` VARCHAR(64) NOT NULL DEFAULT '',
    `project_manager_name` VARCHAR(255) NOT NULL DEFAULT '',
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_projects_client_status` (`client_id`, `status`),
    KEY `idx_projects_name` (`name`),
    KEY `idx_projects_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `project_milestones` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `deadline` DATETIME(3) NOT NULL,
    `progress` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `completed_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_project_milestones_project` (`project_id`),
    KEY `idx_project_milestones_deadline` (`deadline`),
    KEY `idx_project_milestones_status` (`status`),
    KEY `idx_project_milestones_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `milestone_histories` (
    `id` VARCHAR(64) NOT NULL,
    `milestone_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `progress` DOUBLE NOT NULL DEFAULT 0,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_milestone_histories_milestone` (`milestone_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_requests` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `vendor` VARCHAR(255) NOT NULL,
    `asset_type` VARCHAR(100) NOT NULL DEFAULT 'Other',
    `quantity` INT NOT NULL DEFAULT 1,
    `unit_cost` DOUBLE NOT NULL DEFAULT 0,
    `total_cost` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `invoice_url` VARCHAR(500) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `approved_by` VARCHAR(64) NOT NULL DEFAULT '',
    `approved_at` DATETIME(3) NULL DEFAULT NULL,
    `asset_created` TINYINT(1) NOT NULL DEFAULT 0,
    `asset_id` VARCHAR(64) NULL DEFAULT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_purchase_requests_status` (`status`),
    KEY `idx_purchase_requests_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `renewals` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NULL,
    `domain_id` VARCHAR(64) NULL DEFAULT NULL,
    `service_id` VARCHAR(64) NULL DEFAULT NULL,
    `title` VARCHAR(255) NOT NULL,
    `renewal_date` DATETIME(3) NOT NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `payment_status` VARCHAR(50) NOT NULL DEFAULT 'Upcoming',
    `reminder_sent` TINYINT(1) NOT NULL DEFAULT 0,
    `reminder_date` DATETIME(3) NULL DEFAULT NULL,
    `notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_renewals_client` (`client_id`),
    KEY `idx_renewals_date` (`renewal_date`),
    KEY `idx_renewals_status` (`payment_status`),
    KEY `idx_renewals_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `renewal_histories` (
    `id` VARCHAR(64) NOT NULL,
    `renewal_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_renewal_histories_renewal` (`renewal_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `salary_calculations` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `month_label` VARCHAR(100) NOT NULL,
    `monthly_salary` DOUBLE NOT NULL DEFAULT 0,
    `month_days` DOUBLE NOT NULL DEFAULT 30,
    `unpaid_leaves` DOUBLE NOT NULL DEFAULT 0,
    `bonus_amount` DOUBLE NOT NULL DEFAULT 0,
    `bonus_days` DOUBLE NOT NULL DEFAULT 0,
    `deduction_amount` DOUBLE NOT NULL DEFAULT 0,
    `deduction_days` DOUBLE NOT NULL DEFAULT 0,
    `per_day_salary` DOUBLE NOT NULL DEFAULT 0,
    `payable_days` DOUBLE NOT NULL DEFAULT 0,
    `earned_salary` DOUBLE NOT NULL DEFAULT 0,
    `bonus_from_days` DOUBLE NOT NULL DEFAULT 0,
    `total_bonus` DOUBLE NOT NULL DEFAULT 0,
    `deduction_from_days` DOUBLE NOT NULL DEFAULT 0,
    `total_deductions` DOUBLE NOT NULL DEFAULT 0,
    `net_salary` DOUBLE NOT NULL DEFAULT 0,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_salary_calc_emp_month` (`employee_id`, `month_label`, `created_at`),
    KEY `idx_salary_calc_created` (`created_at`),
    KEY `idx_salary_calc_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `salary_records` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `month` INT NOT NULL,
    `year` INT NOT NULL,
    `base_salary` DOUBLE NOT NULL DEFAULT 0,
    `bonus` DOUBLE NOT NULL DEFAULT 0,
    `incentive` DOUBLE NOT NULL DEFAULT 0,
    `deduction` DOUBLE NOT NULL DEFAULT 0,
    `advance_salary` DOUBLE NOT NULL DEFAULT 0,
    `net_salary` DOUBLE NOT NULL DEFAULT 0,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Draft',
    `payment_date` DATETIME(3) NULL DEFAULT NULL,
    `slip_url` VARCHAR(500) NOT NULL DEFAULT '',
    `notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_salary_records_emp_month_year` (`employee_id`, `month`, `year`),
    KEY `idx_salary_records_status` (`status`),
    KEY `idx_salary_records_year_month` (`year`, `month`),
    KEY `idx_salary_records_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_prizes` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `reward` VARCHAR(255) NOT NULL,
    `metric` VARCHAR(50) NOT NULL,
    `target_value` DOUBLE NOT NULL DEFAULT 0,
    `period` VARCHAR(50) NOT NULL DEFAULT 'all_time',
    `sort_order` INT NOT NULL DEFAULT 0,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_sales_prizes_active_sort` (`is_active`, `sort_order`, `target_value`),
    KEY `idx_sales_prizes_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_charges` (
    `id` VARCHAR(64) NOT NULL,
    `client_id` VARCHAR(64) NULL,
    `project_id` VARCHAR(64) NULL,
    `charge_type` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `gst_percent` DOUBLE NOT NULL DEFAULT 18,
    `discount` DOUBLE NOT NULL DEFAULT 0,
    `total_amount` DOUBLE NOT NULL DEFAULT 0,
    `is_recurring` TINYINT(1) NOT NULL DEFAULT 0,
    `frequency` VARCHAR(50) NOT NULL DEFAULT 'One Time',
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_service_charges_client` (`client_id`),
    KEY `idx_service_charges_project` (`project_id`),
    KEY `idx_service_charges_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_allocations` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `project_name` VARCHAR(255) NOT NULL DEFAULT '',
    `role` VARCHAR(100) NOT NULL DEFAULT 'Member',
    `allocation_percent` DOUBLE NOT NULL DEFAULT 100,
    `start_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `end_date` DATETIME(3) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `notes` TEXT NULL,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_staff_alloc_emp_proj_active` (`employee_id`, `project_id`, `is_active`),
    KEY `idx_staff_alloc_project` (`project_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_allocation_histories` (
    `id` VARCHAR(64) NOT NULL,
    `allocation_id` VARCHAR(64) NULL,
    `employee_id` VARCHAR(64) NULL,
    `project_id` VARCHAR(64) NULL,
    `action` VARCHAR(50) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_staff_alloc_hist_alloc` (`allocation_id`),
    KEY `idx_staff_alloc_hist_emp` (`employee_id`),
    KEY `idx_staff_alloc_hist_proj` (`project_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_expenses` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NOT NULL,
    `employee_name` VARCHAR(255) NOT NULL,
    `category` VARCHAR(100) NOT NULL,
    `amount` DOUBLE NOT NULL DEFAULT 0,
    `expense_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `description` TEXT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `attachment` LONGTEXT NULL,
    `approved_by` VARCHAR(64) NOT NULL DEFAULT '',
    `approved_at` DATETIME(3) NULL DEFAULT NULL,
    `rejection_reason` TEXT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_staff_expenses_employee` (`employee_id`),
    KEY `idx_staff_expenses_date` (`expense_date`),
    KEY `idx_staff_expenses_status` (`status`),
    KEY `idx_staff_expenses_deleted` (`deleted_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tasks` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `priority` VARCHAR(50) NOT NULL DEFAULT 'Medium',
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending',
    `start_date` DATETIME(3) NULL DEFAULT NULL,
    `due_date` DATETIME(3) NULL DEFAULT NULL,
    `progress` DOUBLE NOT NULL DEFAULT 0,
    `employee_remark` TEXT NULL,
    `estimated_time` VARCHAR(100) NOT NULL DEFAULT '',
    `actual_time` VARCHAR(100) NOT NULL DEFAULT '',
    `assigned_staff_ids` LONGTEXT NULL,
    `assigned_staff_names` LONGTEXT NULL,
    `project_id` VARCHAR(64) NULL DEFAULT NULL,
    `attachments` LONGTEXT NULL,
    `completed_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_by` VARCHAR(64) NOT NULL DEFAULT '',
    `updated_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_tasks_status_due` (`status`, `due_date`),
    KEY `idx_tasks_created_by_updated` (`created_by`, `updated_at`),
    KEY `idx_tasks_deleted_due` (`deleted_at`, `due_date`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `task_comments` (
    `id` VARCHAR(64) NOT NULL,
    `task_id` VARCHAR(64) NOT NULL,
    `comment` TEXT NOT NULL,
    `author_id` VARCHAR(64) NOT NULL DEFAULT '',
    `author_name` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_task_comments_task` (`task_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `task_histories` (
    `id` VARCHAR(64) NOT NULL,
    `task_id` VARCHAR(64) NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` TEXT NULL,
    `changed_by` VARCHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_task_histories_task` (`task_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_profiles` (
    `id` VARCHAR(64) NOT NULL,
    `employee_id` VARCHAR(64) NULL,
    `chat_code` VARCHAR(50) NOT NULL,
    `display_name` VARCHAR(255) NOT NULL,
    `department` VARCHAR(150) NOT NULL DEFAULT '',
    `role` VARCHAR(50) NOT NULL DEFAULT 'Employee',
    `mobile_number` VARCHAR(50) NOT NULL DEFAULT '',
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `invite_token` VARCHAR(128) NULL DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `has_joined` TINYINT(1) NOT NULL DEFAULT 0,
    `pwa_installed` TINYINT(1) NOT NULL DEFAULT 0,
    `joined_at` DATETIME(3) NULL DEFAULT NULL,
    `chat_only` TINYINT(1) NOT NULL DEFAULT 0,
    `last_seen_at` DATETIME(3) NULL DEFAULT NULL,
    `avatar_color` VARCHAR(32) NOT NULL DEFAULT '#0891b2',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_chat_profiles_code` (`chat_code`),
    UNIQUE KEY `uq_chat_profiles_token` (`invite_token`),
    KEY `idx_chat_profiles_employee` (`employee_id`),
    KEY `idx_chat_profiles_active` (`is_active`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_conversations` (
    `id` VARCHAR(64) NOT NULL,
    `type` VARCHAR(20) NOT NULL DEFAULT 'direct',
    `title` VARCHAR(255) NOT NULL DEFAULT '',
    `direct_key` VARCHAR(150) NULL DEFAULT NULL,
    `created_by` VARCHAR(64) NOT NULL,
    `last_message_text` TEXT NULL,
    `last_message_at` DATETIME(3) NULL DEFAULT NULL,
    `last_sender_id` VARCHAR(64) NULL DEFAULT NULL,
    `is_archived` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_chat_conversations_direct_key` (`direct_key`),
    KEY `idx_chat_conversations_last_msg` (`last_message_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_participants` (
    `id` VARCHAR(64) NOT NULL,
    `conversation_id` VARCHAR(64) NOT NULL,
    `profile_id` VARCHAR(64) NOT NULL,
    `is_admin` TINYINT(1) NOT NULL DEFAULT 0,
    `last_read_at` DATETIME(3) NULL DEFAULT NULL,
    `joined_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_chat_participants_conv_prof` (`conversation_id`, `profile_id`),
    KEY `idx_chat_participants_profile` (`profile_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_messages` (
    `id` VARCHAR(64) NOT NULL,
    `conversation_id` VARCHAR(64) NOT NULL,
    `sender_id` VARCHAR(64) NOT NULL,
    `sender_name` VARCHAR(255) NOT NULL,
    `sender_code` VARCHAR(50) NOT NULL,
    `body` TEXT NOT NULL,
    `attachment_url` VARCHAR(500) NOT NULL DEFAULT '',
    `attachment_name` VARCHAR(255) NOT NULL DEFAULT '',
    `attachment_mime` VARCHAR(150) NOT NULL DEFAULT '',
    `reply_to_id` VARCHAR(64) NULL DEFAULT NULL,
    `reply_preview` VARCHAR(255) NOT NULL DEFAULT '',
    `deleted_at` DATETIME(3) NULL DEFAULT NULL,
    `deleted_by` VARCHAR(64) NULL DEFAULT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    KEY `idx_chat_messages_conv_created` (`conversation_id`, `created_at`),
    KEY `idx_chat_messages_sender` (`sender_id`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `employee_form_links` (
    `id` VARCHAR(64) NOT NULL,
    `token` VARCHAR(128) NOT NULL,
    `created_by` VARCHAR(64) NOT NULL,
    `created_by_name` VARCHAR(255) NOT NULL DEFAULT '',
    `created_by_email` VARCHAR(191) NOT NULL DEFAULT '',
    `status` VARCHAR(50) NOT NULL DEFAULT 'active',
    `employee_id` VARCHAR(64) NULL DEFAULT NULL,
    `used_at` DATETIME(3) NULL DEFAULT NULL,
    `expires_at` DATETIME(3) NULL DEFAULT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_employee_form_links_token` (`token`),
    KEY `idx_employee_form_links_status` (`status`),
    KEY `idx_employee_form_links_created_by` (`created_by`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
