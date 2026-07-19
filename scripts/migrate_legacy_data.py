#!/usr/bin/env python3
"""
BiteBuddy CRM - Legacy Data Migration Script
Migrates 100,000 customer records from Excel to PostgreSQL
"""

import pandas as pd
import psycopg2
from psycopg2.extras import execute_batch
import sys
from datetime import datetime
import json
import os

# Database configuration
DB_CONFIG = {
    'host': os.environ.get('DB_HOST', 'localhost'),
    'database': os.environ.get('DB_NAME', 'bitebuddy_crm'),
    'user': os.environ.get('DB_USER', 'postgres'),
    'password': os.environ.get('DB_PASSWORD', '1234'),
    'port': int(os.environ.get('DB_PORT', 5432))
}

RESTAURANT_ID = '00000000-0000-0000-0000-000000000001'

def connect_db():
    """Establish database connection"""
    try:
        conn = psycopg2.connect(**DB_CONFIG)
        print("✓ Database connection established")
        return conn
    except Exception as e:
        print(f"✗ Database connection failed: {e}")
        sys.exit(1)

def load_excel_data(file_path):
    """Load data from Excel file"""
    try:
        print(f"\n📊 Loading data from {file_path}...")
        df = pd.read_excel(file_path)
        print(f"✓ Loaded {len(df)} records")
        print(f"✓ Columns: {', '.join(df.columns.tolist())}")
        return df
    except Exception as e:
        print(f"✗ Failed to load Excel file: {e}")
        sys.exit(1)

def clean_mobile(mobile):
    """Clean mobile number - remove .0 decimal"""
    if pd.isna(mobile):
        return None
    mobile_str = str(mobile)
    if mobile_str.endswith('.0'):
        mobile_str = mobile_str[:-2]
    return mobile_str

def clean_email(email):
    """Clean and normalize email"""
    if pd.isna(email) or email == '':
        return None
    return str(email).lower().strip()

def standardize_status(status):
    """Standardize status values"""
    if pd.isna(status):
        return 'Active'
    status = str(status).strip()
    status_map = {
        'ACTIVE': 'Active',
        'active customer': 'Active',
        'Inactive': 'Inactive',
        'Dormant': 'Dormant',
        'Lost': 'Lost',
        'VIP': 'VIP',
        'Do Not Contact': 'Do Not Contact'
    }
    return status_map.get(status, 'Active')

def parse_date(date_val):
    """Parse date from various formats"""
    if pd.isna(date_val):
        return None
    
    # If already a datetime object
    if isinstance(date_val, pd.Timestamp):
        return date_val.strftime('%Y-%m-%d')
    
    # Try parsing string dates
    date_str = str(date_val)
    
    # Try DD/MM/YYYY format
    try:
        parsed = pd.to_datetime(date_str, format='%d/%m/%Y')
        return parsed.strftime('%Y-%m-%d')
    except:
        pass
    
    # Try YYYY-MM-DD format
    try:
        parsed = pd.to_datetime(date_str, format='%Y-%m-%d')
        return parsed.strftime('%Y-%m-%d')
    except:
        pass
    
    # Try pandas auto-parse
    try:
        parsed = pd.to_datetime(date_str, dayfirst=True)
        return parsed.strftime('%Y-%m-%d')
    except:
        return None

def import_to_staging(conn, df):
    """Import data to staging table"""
    print("\n📥 Importing data to staging table...")
    
    cursor = conn.cursor()
    
    # Clean the data
    df['Mobile'] = df['Mobile'].apply(clean_mobile)
    df['Email'] = df['Email'].apply(clean_email)
    df['OldCRMStatus'] = df['OldCRMStatus'].apply(standardize_status)
    
    # Parse dates
    df['FirstVisitDate'] = df['FirstVisitDate'].apply(parse_date)
    df['LastVisitDate'] = df['LastVisitDate'].apply(parse_date)
    
    # Replace NaN with None for SQL NULL
    df = df.where(pd.notnull(df), None)
    
    insert_query = """
        INSERT INTO legacy_data_staging (
            legacy_customer_id, customer_name, mobile, email, city,
            branch_name, customer_segment, lead_source, preferred_cuisine,
            first_visit_date, last_visit_date, visit_count,
            average_bill_amount, total_spend, old_crm_status,
            duplicate_group_key, data_quality_issue, migration_action
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """
    
    # Prepare data tuples
    data = []
    for _, row in df.iterrows():
        data.append((
            row['LegacyCustomerID'],
            row['CustomerName'],
            row['Mobile'],
            row['Email'],
            row['City'],
            row['BranchName'],
            row['CustomerSegment'],
            row['LeadSource'],
            row['PreferredCuisine'],
            row['FirstVisitDate'],
            row['LastVisitDate'],
            row['VisitCount'],
            row['AverageBillAmount_INR'],
            row['TotalSpend_INR'],
            row['OldCRMStatus'],
            row['DuplicateGroupKey'],
            row['DataQualityIssue'],
            row['MigrationAction']
        ))
    
    # Batch insert
    execute_batch(cursor, insert_query, data, page_size=1000)
    conn.commit()
    
    print(f"✓ Imported {len(data)} records to staging table")
    cursor.close()

def migrate_clean_records(conn):
    """Migrate clean records from staging to customers table"""
    print("\n🔄 Migrating clean records to customers table...")
    
    cursor = conn.cursor()
    
    migration_query = """
        INSERT INTO customers (
            restaurant_id,
            legacy_customer_id,
            full_name,
            email,
            mobile,
            city,
            customer_segment,
            lead_source,
            preferred_cuisine,
            first_visit_date,
            last_visit_date,
            visit_count,
            total_spend_amount,
            average_bill_amount,
            status,
            data_quality_issues,
            duplicate_group_key,
            migration_action,
            is_duplicate
        )
        SELECT 
            %s::uuid,
            legacy_customer_id,
            customer_name,
            email,
            mobile,
            city,
            customer_segment,
            lead_source,
            preferred_cuisine,
            first_visit_date::date,
            last_visit_date::date,
            visit_count,
            total_spend,
            average_bill_amount,
            old_crm_status,
            CASE 
                WHEN data_quality_issue != 'Clean' THEN ARRAY[data_quality_issue]
                ELSE NULL
            END,
            duplicate_group_key,
            migration_action,
            CASE 
                WHEN migration_action = 'Review Duplicate' THEN true
                ELSE false
            END
        FROM legacy_data_staging
        WHERE migration_action = 'Ready to Migrate'
        AND is_processed = false
        RETURNING id, legacy_customer_id;
    """
    
    cursor.execute(migration_query, (RESTAURANT_ID,))
    migrated = cursor.fetchall()
    
    # Update staging table
    cursor.execute("""
        UPDATE legacy_data_staging
        SET is_processed = true,
            processing_status = 'migrated',
            processed_at = CURRENT_TIMESTAMP
        WHERE migration_action = 'Ready to Migrate'
        AND is_processed = false
    """)
    
    conn.commit()
    print(f"✓ Migrated {len(migrated)} clean records")
    cursor.close()
    
    return len(migrated)

def handle_duplicates(conn):
    """Handle duplicate records"""
    print("\n🔍 Processing duplicate records...")
    
    cursor = conn.cursor()
    
    # Get duplicate groups
    cursor.execute("""
        SELECT duplicate_group_key, COUNT(*) as count
        FROM legacy_data_staging
        WHERE duplicate_group_key IS NOT NULL
        AND migration_action = 'Review Duplicate'
        AND is_processed = false
        GROUP BY duplicate_group_key
        ORDER BY count DESC
    """)
    
    duplicate_groups = cursor.fetchall()
    print(f"✓ Found {len(duplicate_groups)} duplicate groups")
    
    merged_count = 0
    
    for group_key, count in duplicate_groups:
        # Get all records in this duplicate group
        cursor.execute("""
            SELECT 
                legacy_customer_id, customer_name, mobile, email,
                total_spend, last_visit_date, visit_count
            FROM legacy_data_staging
            WHERE duplicate_group_key = %s
            ORDER BY total_spend DESC, last_visit_date DESC
            LIMIT 1
        """, (group_key,))
        
        master_record = cursor.fetchone()
        
        if master_record:
            # Insert master customer
            cursor.execute("""
                INSERT INTO customers (
                    restaurant_id, legacy_customer_id, full_name,
                    mobile, email, total_spend_amount, last_visit_date,
                    visit_count, status, duplicate_group_key, is_duplicate
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Active', %s, false)
                RETURNING id
            """, (
                RESTAURANT_ID,
                master_record[0],  # legacy_customer_id
                master_record[1],  # customer_name
                master_record[2],  # mobile
                master_record[3],  # email
                master_record[4],  # total_spend
                master_record[5],  # last_visit_date
                master_record[6],  # visit_count
                group_key
            ))
            
            master_id = cursor.fetchone()[0]
            
            # Mark staging records as processed
            cursor.execute("""
                UPDATE legacy_data_staging
                SET is_processed = true,
                    processing_status = 'merged',
                    migrated_customer_id = %s,
                    processed_at = CURRENT_TIMESTAMP
                WHERE duplicate_group_key = %s
            """, (master_id, group_key))
            
            merged_count += 1
    
    conn.commit()
    print(f"✓ Processed {merged_count} duplicate groups")
    cursor.close()
    
    return merged_count

def calculate_customer_tiers(conn):
    """Calculate customer tiers based on spend"""
    print("\n💎 Calculating customer tiers...")
    
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE customers
        SET customer_tier = CASE
            WHEN total_spend_amount >= 100000 THEN 'Platinum'
            WHEN total_spend_amount >= 50000 THEN 'Gold'
            WHEN total_spend_amount >= 25000 THEN 'Silver'
            ELSE 'Standard'
        END
        WHERE legacy_customer_id IS NOT NULL
    """)
    
    conn.commit()
    print(f"✓ Updated customer tiers for {cursor.rowcount} customers")
    cursor.close()

def calculate_lifecycle_stages(conn):
    """Calculate customer lifecycle stages"""
    print("\n📊 Calculating lifecycle stages...")
    
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE customers
        SET lifecycle_stage = CASE
            WHEN last_visit_date >= CURRENT_DATE - INTERVAL '30 days' THEN 'Engaged'
            WHEN last_visit_date >= CURRENT_DATE - INTERVAL '90 days' THEN 'Active'
            WHEN last_visit_date >= CURRENT_DATE - INTERVAL '180 days' THEN 'At Risk'
            WHEN last_visit_date >= CURRENT_DATE - INTERVAL '365 days' THEN 'Dormant'
            ELSE 'Churned'
        END
        WHERE legacy_customer_id IS NOT NULL
        AND last_visit_date IS NOT NULL
    """)
    
    conn.commit()
    print(f"✓ Updated lifecycle stages for {cursor.rowcount} customers")
    cursor.close()

def generate_migration_report(conn):
    """Generate migration summary report"""
    print("\n📋 Generating migration report...")
    
    cursor = conn.cursor()
    
    # Total records
    cursor.execute("SELECT COUNT(*) FROM legacy_data_staging")
    total_staging = cursor.fetchone()[0]
    
    # Migrated records
    cursor.execute("SELECT COUNT(*) FROM customers WHERE legacy_customer_id IS NOT NULL")
    total_migrated = cursor.fetchone()[0]
    
    # By status
    cursor.execute("""
        SELECT processing_status, COUNT(*)
        FROM legacy_data_staging
        WHERE is_processed = true
        GROUP BY processing_status
    """)
    status_breakdown = cursor.fetchall()
    
    # Customer tiers
    cursor.execute("""
        SELECT customer_tier, COUNT(*)
        FROM customers
        WHERE legacy_customer_id IS NOT NULL
        GROUP BY customer_tier
        ORDER BY COUNT(*) DESC
    """)
    tier_breakdown = cursor.fetchall()
    
    # Lifecycle stages
    cursor.execute("""
        SELECT lifecycle_stage, COUNT(*)
        FROM customers
        WHERE legacy_customer_id IS NOT NULL
        GROUP BY lifecycle_stage
        ORDER BY COUNT(*) DESC
    """)
    lifecycle_breakdown = cursor.fetchall()
    
    cursor.close()
    
    # Print report
    print("\n" + "="*60)
    print("MIGRATION SUMMARY REPORT")
    print("="*60)
    print(f"\n📊 Total Records in Staging: {total_staging:,}")
    print(f"✓ Total Migrated to Customers: {total_migrated:,}")
    print(f"📈 Migration Rate: {(total_migrated/total_staging*100):.2f}%")
    
    print("\n📋 Processing Status Breakdown:")
    for status, count in status_breakdown:
        print(f"  • {status}: {count:,}")
    
    print("\n💎 Customer Tier Distribution:")
    for tier, count in tier_breakdown:
        print(f"  • {tier}: {count:,}")
    
    print("\n📊 Lifecycle Stage Distribution:")
    for stage, count in lifecycle_breakdown:
        print(f"  • {stage}: {count:,}")
    
    print("\n" + "="*60)

def main():
    """Main migration process"""
    print("\n" + "="*60)
    print("BiteBuddy CRM - Legacy Data Migration")
    print("="*60)
    
    # Connect to database
    conn = connect_db()
    
    try:
        # Load Excel data
        df = load_excel_data('Restaurant_CRM_Migration_Dataset_100000.xlsx')
        
        # Import to staging
        import_to_staging(conn, df)
        
        # Migrate clean records
        clean_count = migrate_clean_records(conn)
        
        # Handle duplicates
        duplicate_count = handle_duplicates(conn)
        
        # Calculate tiers and stages
        calculate_customer_tiers(conn)
        calculate_lifecycle_stages(conn)
        
        # Generate report
        generate_migration_report(conn)
        
        print("\n✅ Migration completed successfully!")
        
    except Exception as e:
        print(f"\n❌ Migration failed: {e}")
        conn.rollback()
        sys.exit(1)
    finally:
        conn.close()
        print("\n✓ Database connection closed")

if __name__ == "__main__":
    main()

# Made with Bob
