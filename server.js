require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const db = require('./database');
const { authenticateToken, requireRole } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Configure Multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'), false);
        }
    }
});

// Routes

// Login Route
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required' });
    }

    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }

        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role
            }
        });
    });
});

// Upload Route (Technicians only)
app.post('/api/upload', authenticateToken, requireRole('Technician'), upload.single('scanImage'), async (req, res) => {
    try {
        const { patientName, patientId, scanType, region } = req.body;

        if (!patientName || !patientId || !scanType || !region || !req.file) {
            return res.status(400).json({ message: 'All fields are required' });
        }

        // Upload to Cloudinary
        const result = await new Promise((resolve, reject) => {
            cloudinary.uploader.upload_stream(
                { resource_type: 'image', folder: 'oralvis-scans' },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            ).end(req.file.buffer);
        });

        // Save to database
        db.run(
            'INSERT INTO scans (patientName, patientId, scanType, region, imageUrl) VALUES (?, ?, ?, ?, ?)',
            [patientName, patientId, scanType, region, result.secure_url],
            function(err) {
                if (err) {
                    return res.status(500).json({ message: 'Database error' });
                }
                res.json({ 
                    message: 'Scan uploaded successfully',
                    scanId: this.lastID
                });
            }
        );
    } catch (error) {
        res.status(500).json({ message: 'Upload failed', error: error.message });
    }
});

// Get Scans Route (Dentists only)
app.get('/api/scans', authenticateToken, requireRole('Dentist'), (req, res) => {
    db.all('SELECT * FROM scans ORDER BY uploadDate DESC', (err, scans) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }
        res.json(scans);
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
