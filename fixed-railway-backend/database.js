import pkg from 'pg';
const { Pool } = pkg;

// Database connection configuration
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Initialize database tables
export async function initializeDatabase() {
  try {
    console.log('Initializing database tables...');

    // Users table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'user',
        first_name VARCHAR(255),
        last_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Referrals table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id SERIAL PRIMARY KEY,
        tracking_number VARCHAR(50) UNIQUE NOT NULL,
        client_name VARCHAR(255) NOT NULL,
        client_dob DATE,
        dfps_case_number VARCHAR(100),
        referral_source VARCHAR(255),
        priority_level VARCHAR(50) DEFAULT 'standard',
        placement_location VARCHAR(255),
        funding_source VARCHAR(255),
        status VARCHAR(50) DEFAULT 'pending',
        step_1_completed_at TIMESTAMP,
        step_2_completed_at TIMESTAMP,
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Consents table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS consents (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        lar_authorization BOOLEAN DEFAULT FALSE,
        phi_consent BOOLEAN DEFAULT FALSE,
        tpo_documentation BOOLEAN DEFAULT FALSE,
        consent_date DATE,
        expiration_date DATE,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Assessments table (CANS 3.0)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS assessments (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        assessment_type VARCHAR(100) DEFAULT 'CANS 3.0',
        total_score INTEGER,
        trr_score INTEGER,
        service_level VARCHAR(100),
        assessment_data JSONB,
        completed_at TIMESTAMP,
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Service plans table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS service_plans (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        assessment_id INTEGER REFERENCES assessments(id),
        service_type VARCHAR(100),
        billing_code VARCHAR(20),
        units_authorized INTEGER,
        rate_per_unit DECIMAL(10,2),
        total_amount DECIMAL(10,2),
        start_date DATE,
        end_date DATE,
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // TRR overrides table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS trr_overrides (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        original_score INTEGER,
        override_score INTEGER,
        justification TEXT,
        approved_by INTEGER REFERENCES users(id),
        approval_date TIMESTAMP,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Interview notes table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS interview_notes (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        interview_type VARCHAR(100),
        notes TEXT,
        interviewer INTEGER REFERENCES users(id),
        interview_date TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Workflow steps table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS workflow_steps (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        step_number INTEGER,
        step_name VARCHAR(255),
        status VARCHAR(50) DEFAULT 'pending',
        completed_at TIMESTAMP,
        completed_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Billing activities table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS billing_activities (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        service_code VARCHAR(20),
        units INTEGER,
        rate DECIMAL(10,2),
        total_amount DECIMAL(10,2),
        service_date DATE,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Compliance tracking table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS compliance_tracking (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        compliance_type VARCHAR(100),
        status VARCHAR(50),
        due_date DATE,
        completed_date DATE,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Stakeholder communications table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS stakeholder_communications (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        stakeholder_type VARCHAR(100),
        communication_type VARCHAR(100),
        message TEXT,
        sent_at TIMESTAMP,
        status VARCHAR(50) DEFAULT 'sent',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Audit trail table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_trail (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        user_id INTEGER REFERENCES users(id),
        action VARCHAR(255),
        table_name VARCHAR(100),
        record_id INTEGER,
        old_values JSONB,
        new_values JSONB,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // System integrations table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_integrations (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        system_name VARCHAR(100),
        integration_type VARCHAR(100),
        status VARCHAR(50),
        last_sync TIMESTAMP,
        sync_data JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Legal authorizations table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS legal_authorizations (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        authorization_type VARCHAR(100),
        status VARCHAR(50) DEFAULT 'pending',
        authorized_by VARCHAR(255),
        authorization_date DATE,
        expiration_date DATE,
        documents JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Service authorizations table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS service_authorizations (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        service_type VARCHAR(100),
        authorization_number VARCHAR(100),
        units_authorized INTEGER,
        authorization_period VARCHAR(100),
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // QA reviews table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS qa_reviews (
        id SERIAL PRIMARY KEY,
        referral_id INTEGER REFERENCES referrals(id),
        review_type VARCHAR(100),
        reviewer INTEGER REFERENCES users(id),
        review_date DATE,
        findings TEXT,
        recommendations TEXT,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Database tables initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}

// Test database connection
export async function testConnection() {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    console.log('Database connected successfully at:', result.rows[0].now);
    return true;
  } catch (error) {
    console.error('Database connection failed:', error);
    return false;
  }
}

// Close database connection
export async function closeDatabase() {
  await pool.end();
}

export default pool;

