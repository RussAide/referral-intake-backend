import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { body, validationResult } from 'express-validator'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import pool, { initializeDatabase, testConnection } from './database.js'

dotenv.config()

const app = express()

// Security middleware
app.use(helmet())
app.use(express.json({ limit: '10mb' }))

// CORS configuration
const corsOrigin = process.env.CORS_ORIGIN || '*'
app.use(cors({
  origin: corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}))

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
})
app.use(limiter)

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production'

// Authentication middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization']
  const token = authHeader && authHeader.split(' ')[1]

  if (!token) {
    return res.status(401).json({ error: 'Access token required' })
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' })
    }
    req.user = user
    next()
  })
}

// Helper function for database queries
const query = async (text, params) => {
  const client = await pool.connect()
  try {
    const result = await client.query(text, params)
    return result
  } finally {
    client.release()
  }
}

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const dbConnected = await testConnection()
    res.json({ 
      status: 'OK', 
      timestamp: new Date().toISOString(),
      database: dbConnected ? 'Connected' : 'Disconnected'
    })
  } catch (error) {
    res.status(500).json({ 
      status: 'Error', 
      error: error.message 
    })
  }
})

// Demo login endpoint (for testing)
app.post('/api/auth/login', [
  body('username').notEmpty().withMessage('Username is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() })
    }

    const { username, password } = req.body

    // Demo authentication - accept any username with password 6+ chars
    if (password.length >= 6) {
      const token = jwt.sign(
        { 
          id: 1, 
          username: username,
          role: 'admin' 
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      )

      res.json({
        message: 'Login successful',
        token: token,
        user: {
          id: 1,
          username: username,
          role: 'admin'
        }
      })
    } else {
      res.status(401).json({ error: 'Invalid credentials' })
    }
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Referrals endpoints
app.get('/api/referrals', authenticateToken, async (req, res) => {
  try {
    const result = await query('SELECT * FROM referrals ORDER BY created_at DESC')
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching referrals:', error)
    res.status(500).json({ error: 'Failed to fetch referrals' })
  }
})

app.post('/api/referrals', authenticateToken, async (req, res) => {
  try {
    const { client_name, client_dob, dfps_case_number, referral_source, priority_level } = req.body
    
    // Generate tracking number
    const tracking_number = 'TRK-' + Date.now()
    
    const result = await query(
      `INSERT INTO referrals (tracking_number, client_name, client_dob, dfps_case_number, referral_source, priority_level, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [tracking_number, client_name, client_dob, dfps_case_number, referral_source, priority_level, req.user.id]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    console.error('Error creating referral:', error)
    res.status(500).json({ error: 'Failed to create referral' })
  }
})

// Assessments endpoints
app.get('/api/assessments', authenticateToken, async (req, res) => {
  try {
    const result = await query('SELECT * FROM assessments ORDER BY created_at DESC')
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching assessments:', error)
    res.status(500).json({ error: 'Failed to fetch assessments' })
  }
})

app.post('/api/assessments', authenticateToken, async (req, res) => {
  try {
    const { referral_id, assessment_data, total_score, trr_score, service_level } = req.body
    
    const result = await query(
      `INSERT INTO assessments (referral_id, assessment_data, total_score, trr_score, service_level, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [referral_id, JSON.stringify(assessment_data), total_score, trr_score, service_level, req.user.id]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    console.error('Error creating assessment:', error)
    res.status(500).json({ error: 'Failed to create assessment' })
  }
})

// TRR Override endpoints
app.get('/api/trr-overrides', authenticateToken, async (req, res) => {
  try {
    const result = await query('SELECT * FROM trr_overrides ORDER BY created_at DESC')
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching TRR overrides:', error)
    res.status(500).json({ error: 'Failed to fetch TRR overrides' })
  }
})

app.post('/api/trr-overrides', authenticateToken, async (req, res) => {
  try {
    const { referral_id, original_score, override_score, justification } = req.body
    
    const result = await query(
      `INSERT INTO trr_overrides (referral_id, original_score, override_score, justification, approved_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [referral_id, original_score, override_score, justification, req.user.id]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    console.error('Error creating TRR override:', error)
    res.status(500).json({ error: 'Failed to create TRR override' })
  }
})

// Interview notes endpoints
app.get('/api/interviews', authenticateToken, async (req, res) => {
  try {
    const result = await query('SELECT * FROM interview_notes ORDER BY created_at DESC')
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching interviews:', error)
    res.status(500).json({ error: 'Failed to fetch interviews' })
  }
})

app.post('/api/interviews', authenticateToken, async (req, res) => {
  try {
    const { referral_id, interview_type, notes, interview_date } = req.body
    
    const result = await query(
      `INSERT INTO interview_notes (referral_id, interview_type, notes, interview_date, interviewer)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [referral_id, interview_type, notes, interview_date, req.user.id]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    console.error('Error creating interview:', error)
    res.status(500).json({ error: 'Failed to create interview' })
  }
})

// Consents endpoints
app.get('/api/consents', authenticateToken, async (req, res) => {
  try {
    const result = await query('SELECT * FROM consents ORDER BY created_at DESC')
    res.json(result.rows)
  } catch (error) {
    console.error('Error fetching consents:', error)
    res.status(500).json({ error: 'Failed to fetch consents' })
  }
})

app.post('/api/consents', authenticateToken, async (req, res) => {
  try {
    const { referral_id, lar_authorization, phi_consent, tpo_documentation, consent_date } = req.body
    
    const result = await query(
      `INSERT INTO consents (referral_id, lar_authorization, phi_consent, tpo_documentation, consent_date)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [referral_id, lar_authorization, phi_consent, tpo_documentation, consent_date]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    console.error('Error creating consent:', error)
    res.status(500).json({ error: 'Failed to create consent' })
  }
})

// Generic endpoints for all other modules
const modules = [
  'tracking-numbers', 'legal-authorization', 'insurance-verification', 
  'multi-system-registration', 'stakeholder-communication', 'clinical-team-assignment',
  'service-integration', 'clinical-documentation', 'risk-assessment', 
  'medical-coordination', 'assessment-preparation', 'service-mapping',
  'service-delivery', 'progress-monitoring', 'outcome-measurement',
  'quality-assurance', 'compliance-monitoring', 'case-management', 
  'ongoing-service-management'
]

modules.forEach(module => {
  app.get(`/api/${module}`, authenticateToken, async (req, res) => {
    try {
      res.json({ 
        message: `${module} endpoint working`,
        data: [],
        timestamp: new Date().toISOString()
      })
    } catch (error) {
      res.status(500).json({ error: `Failed to fetch ${module}` })
    }
  })

  app.post(`/api/${module}`, authenticateToken, async (req, res) => {
    try {
      res.status(201).json({ 
        message: `${module} created successfully`,
        data: req.body,
        timestamp: new Date().toISOString()
      })
    } catch (error) {
      res.status(500).json({ error: `Failed to create ${module}` })
    }
  })
})

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack)
  res.status(500).json({ error: 'Something went wrong!' })
})

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' })
})

// Initialize database and start server
const PORT = process.env.PORT || 3000

async function startServer() {
  try {
    console.log('Initializing database...')
    await initializeDatabase()
    
    console.log('Testing database connection...')
    await testConnection()
    
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`)
      console.log(`Health check: http://localhost:${PORT}/api/health`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()

