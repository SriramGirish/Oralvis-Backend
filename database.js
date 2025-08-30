const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Create database connection
const dbPath = path.join(__dirname, 'oralvis.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to SQLite database');
    }
});

// Create tables
db.serialize(() => {
    // Users table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('Technician', 'Dentist'))
    )`);

    // Scans table
    db.run(`CREATE TABLE IF NOT EXISTS scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patientName TEXT NOT NULL,
        patientId TEXT NOT NULL,
        scanType TEXT NOT NULL,
        region TEXT NOT NULL,
        imageUrl TEXT NOT NULL,
        uploadDate DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Insert default users for testing
    const bcrypt = require('bcryptjs');
    
    // Check if users already exist
    db.get("SELECT COUNT(*) as count FROM users", (err, row) => {
        if (row.count === 0) {
            const hashedPassword1 = bcrypt.hashSync('password123', 10);
            const hashedPassword2 = bcrypt.hashSync('password123', 10);
            
            db.run("INSERT INTO users (email, password, role) VALUES (?, ?, ?)", 
                ['technician@oralvis.com', hashedPassword1, 'Technician']);
            db.run("INSERT INTO users (email, password, role) VALUES (?, ?, ?)", 
                ['dentist@oralvis.com', hashedPassword2, 'Dentist']);
            
            console.log('Default users created');
        }
    });
});

module.exports = db;
