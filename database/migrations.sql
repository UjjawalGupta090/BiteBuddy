-- ============================================================================
-- BiteBuddy Restaurant CRM - Data Migration Scripts
-- Migrate 100,000 customer records from Excel to PostgreSQL Staging & Core Schema
-- ============================================================================

-- Step 1: Standardize Status Values
UPDATE legacy_data_staging
SET old_crm_status = CASE
    WHEN LOWER(old_crm_status) IN ('active', 'active customer') THEN 'Active'
    WHEN LOWER(old_crm_status) = 'inactive' THEN 'Inactive'
    WHEN LOWER(old_crm_status) = 'dormant' THEN 'Dormant'
    WHEN LOWER(old_crm_status) = 'vip' THEN 'VIP'
    WHEN LOWER(old_crm_status) = 'lost' THEN 'Lost'
    WHEN LOWER(old_crm_status) = 'do not contact' THEN 'Do Not Contact'
    ELSE 'Active'
END
WHERE is_processed = false;

-- Step 2: Clean Mobile Numbers
UPDATE legacy_data_staging
SET mobile = REGEXP_REPLACE(mobile::TEXT, '\.0$', '')
WHERE mobile IS NOT NULL AND is_processed = false;

-- Step 3: Trim and Clean Email Addresses
UPDATE legacy_data_staging
SET email = LOWER(TRIM(email))
WHERE email IS NOT NULL AND is_processed = false;

-- Step 4: Standardize City Names
UPDATE legacy_data_staging
SET city = INITCAP(TRIM(city))
WHERE city IS NOT NULL AND is_processed = false;

-- Step 5: Insert Main Restaurant & Branches
INSERT INTO restaurants (name, address, city, phone, email, is_active)
VALUES ('BiteBuddy Restaurant', 'Main Location', 'Mumbai', '+91-1234567890', 'info@bitebuddy.com', true)
ON CONFLICT DO NOTHING;

INSERT INTO branches (restaurant_id, branch_code, name, city, is_active)
SELECT 
    (SELECT id FROM restaurants LIMIT 1),
    UPPER(REGEXP_REPLACE(branch_name, '[^a-zA-Z0-9]', '', 'g')),
    branch_name,
    city,
    true
FROM (
    SELECT DISTINCT branch_name, city
    FROM legacy_data_staging
    WHERE branch_name IS NOT NULL
) AS unique_branches
ON CONFLICT (branch_code) DO NOTHING;

-- Step 6: Calculate Tiers & Lifecycle Stages
UPDATE customers
SET customer_tier = CASE
    WHEN total_spend_amount >= 100000 THEN 'Platinum'
    WHEN total_spend_amount >= 50000 THEN 'Gold'
    WHEN total_spend_amount >= 25000 THEN 'Silver'
    ELSE 'Standard'
END
WHERE customer_tier = 'Standard';

UPDATE customers
SET lifecycle_stage = CASE
    WHEN last_visit_date >= CURRENT_DATE - INTERVAL '30 days' THEN 'Engaged'
    WHEN last_visit_date >= CURRENT_DATE - INTERVAL '90 days' THEN 'Active'
    WHEN last_visit_date >= CURRENT_DATE - INTERVAL '180 days' THEN 'At Risk'
    WHEN last_visit_date >= CURRENT_DATE - INTERVAL '365 days' THEN 'Dormant'
    ELSE 'Churned'
END;
